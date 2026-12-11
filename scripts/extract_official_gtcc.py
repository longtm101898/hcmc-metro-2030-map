import argparse
import datetime
import json
import math
import os
import re
import time

import requests
import socketio

def get_token():
    sio=socketio.Client()
    got=[]
    @sio.on('token')
    def token(data): got.append(data)
    sio.connect('https://api-gisxaydung.tphcm.gov.vn',socketio_path='socket.io',transports=['websocket'],headers={'Origin':'https://gisxaydung.tphcm.gov.vn','Referer':'https://gisxaydung.tphcm.gov.vn/tracuuttqh','User-Agent':'Mozilla/5.0'},wait_timeout=10)
    sio.emit('token')
    for _ in range(40):
        if got: break
        time.sleep(.25)
    sio.disconnect()
    if not got: raise RuntimeError('Could not obtain temporary public GIS token')
    return got[0]['accessToken']

def round_coords(x):
    if isinstance(x,(int,float)): return round(x,6)
    return [round_coords(y) for y in x]

def clean_project_name(name):
    return re.sub(r'^\[[^\]]+\]-','',name).strip()

def parse_code(name):
    m=re.match(r'^\[([^\]]+)\]',name)
    return m.group(1) if m else None

def iter_lines(coords):
    # yield individual line parts from LineString or MultiLineString coordinates
    if not coords: return
    if isinstance(coords[0][0],(int,float)):
        yield coords
    else:
        for part in coords: yield part

def haversine_m(a,b):
    lon1,lat1=a[:2]; lon2,lat2=b[:2]
    R=6371000
    p1=math.radians(lat1); p2=math.radians(lat2)
    dp=math.radians(lat2-lat1); dl=math.radians(lon2-lon1)
    x=math.sin(dp/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*R*math.asin(math.sqrt(x))

def geom_length_km(geom):
    total=0
    for part in iter_lines(geom.get('coordinates')):
        for a,b in zip(part,part[1:]): total+=haversine_m(a,b)
    return total/1000

parser=argparse.ArgumentParser(description='Extract HCMC HCM/GTCC rail planning layers to GeoJSON')
parser.add_argument('--output-dir',default='data',help='Output directory for GeoJSON and validation files')
args=parser.parse_args()
outdir=args.output_dir
generated_at=datetime.date.today().isoformat()
os.makedirs(outdir,exist_ok=True)
token=get_token()
h={'Authorization':'Bearer '+token,'User-Agent':'Mozilla/5.0','Referer':'https://gisxaydung.tphcm.gov.vn/tracuuttqh'}
service='https://api-gisxaydung.tphcm.gov.vn/arcgis/rest/services/HCM/GTCC'
meta=requests.get(service+'/MapServer/',params={'f':'json'},headers=h,timeout=30).json()
layers=meta['layers']; byid={x['id']:x for x in layers}
stage_names={0:'2030',18:'2035',41:'2045'}
colors={
'H.1a':'#0079b8','H.2a':'#43a047','H.6a':'#f9a825','H.12':'#1565c0','TT.LT':'#ef6c00','B.1':'#d81b60',
'H.1b':'#4fc3f7','H.2b':'#66bb6a','H.3':'#00897b','H.4':'#8e24aa','H.6b':'#fbc02d','H.7a':'#c0ca33','B.2':'#ad1457','V.3':'#5e35b1',
'H.5':'#fb8c00','H.7b':'#9e9d24','H.8':'#3949ab','H.9':'#6d4c41','H.10':'#00838f'
}
line_features=[]; station_features=[]; projects=[]; errors=[]
for top_id,stage in stage_names.items():
    top=byid[top_id]
    for gid in top.get('subLayerIds') or []:
        group=byid[gid]
        code=parse_code(group['name']) or str(gid)
        project_name=clean_project_name(group['name'])
        project={'code':code,'name':project_name,'stage':stage,'group_layer_id':gid,'color':colors.get(code,'#607d8b'),'line_layer_ids':[],'station_layer_ids':[]}
        for lid in group.get('subLayerIds') or []:
            lyr=byid[lid]
            if lyr.get('type')!='Feature Layer': continue
            kind='line' if lyr.get('geometryType')=='esriGeometryPolyline' else 'station' if lyr.get('geometryType')=='esriGeometryPoint' else None
            if not kind: continue
            project['line_layer_ids' if kind=='line' else 'station_layer_ids'].append(lid)
            url=f'{service}/FeatureServer/{lid}/query'
            params={'where':'1=1','outFields':'*','returnGeometry':'true','f':'geojson','outSR':4326}
            r=requests.get(url,params=params,headers=h,timeout=90)
            if r.status_code!=200:
                errors.append({'layer':lid,'status':r.status_code,'body':r.text[:200]}); continue
            data=r.json()
            if 'error' in data:
                errors.append({'layer':lid,'error':data['error']}); continue
            for f in data.get('features',[]):
                geom=f.get('geometry')
                if not geom: continue
                geom['coordinates']=round_coords(geom['coordinates'])
                props=f.get('properties') or {}
                base={
                    'project_code':code,'project_name':project_name,'stage':stage,'color':colors.get(code,'#607d8b'),
                    'source_layer_id':lid,'source_layer_name':lyr['name'],'source_objectid':props.get('OBJECTID'),
                    'approval_decision':props.get('QDPDuyet'),'source':'HCMC Department of Planning and Architecture GIS - HCM/GTCC'
                }
                if kind=='line':
                    length=geom_length_km(geom)
                    base.update({
                        'feature_type':'line','line_code':props.get('KyHieu'),'line_name':props.get('TenTuyen'),
                        'project_description':props.get('TenDuAn'),'length_km_source':props.get('ChieuDaiKm'),
                        'length_km_geometry_rounded':round(length,2),'schedule':props.get('TienDoHT'),
                        'english_name':props.get('Ten_Eng'),'area':props.get('KhuVuc'),'status':props.get('TinhTrang')
                    })
                    line_features.append({'type':'Feature','geometry':geom,'properties':base})
                else:
                    base.update({
                        'feature_type':'station','station_name':None,'station_name_status':'not provided by source layer',
                        'station_category':props.get('PhanLoai'),'station_structure':props.get('NgamNoi'),
                        'line_code':props.get('TenTuyen')
                    })
                    station_features.append({'type':'Feature','geometry':geom,'properties':base})
        projects.append(project)
# national rail/depot reference data
for gid in [57]:
    group=byid[gid]; code='DSQG'; project_name=group['name']
    for lid in group.get('subLayerIds') or []:
        lyr=byid[lid]
        kind='line' if lyr.get('geometryType')=='esriGeometryPolyline' else 'station' if lyr.get('geometryType')=='esriGeometryPoint' else None
        if not kind: continue
        r=requests.get(f'{service}/FeatureServer/{lid}/query',params={'where':'1=1','outFields':'*','returnGeometry':'true','f':'geojson','outSR':4326},headers=h,timeout=90)
        data=r.json()
        for f in data.get('features',[]):
            geom=f.get('geometry')
            if not geom: continue
            geom['coordinates']=round_coords(geom['coordinates'])
            props=f.get('properties') or {}
            base={'project_code':code,'project_name':'Đường sắt quốc gia/depot','stage':'reference','color':'#616161','source_layer_id':lid,'source_layer_name':lyr['name'],'source_objectid':props.get('OBJECTID'),'approval_decision':props.get('QDPDuyet'),'source':'HCMC Department of Planning and Architecture GIS - HCM/GTCC'}
            if kind=='line':
                base.update({'feature_type':'line','line_name':props.get('TenTuyen') or lyr['name'],'status':props.get('TinhTrang') or 'Tham khảo'})
                line_features.append({'type':'Feature','geometry':geom,'properties':base})
            else:
                base.update({'feature_type':'station','station_name':None,'station_name_status':'not provided by source layer','station_category':props.get('PhanLoai'),'station_structure':props.get('NgamNoi')})
                station_features.append({'type':'Feature','geometry':geom,'properties':base})
metadata={
    'generated_at':generated_at,
    'source_service':'https://api-gisxaydung.tphcm.gov.vn/arcgis/rest/services/HCM/GTCC',
    'source_name':'Sở Quy hoạch - Kiến trúc TP.HCM, lớp HCM/GTCC',
    'coordinate_system':'WGS84 / EPSG:4326',
    'note':'Extracted from the public GIS service for reference. Planning geometry can change; verify against the official GIS before operational or legal use.',
    'projects':projects,
    'errors':errors,
}
lines={'type':'FeatureCollection','name':'HCMC urban rail lines - official GIS reference','metadata':metadata,'features':line_features}
stations={'type':'FeatureCollection','name':'HCMC urban rail station points - official GIS reference','metadata':metadata,'features':station_features}
for obj,fn in [(lines,'metro-lines-official-gis.geojson'),(stations,'metro-stations-official-gis.geojson')]:
    with open(os.path.join(outdir,fn),'w',encoding='utf8') as f: json.dump(obj,f,ensure_ascii=False,separators=(',',':'))
# validation report
report=[]
for p in projects:
    lf=[f for f in line_features if f['properties'].get('project_code')==p['code']]
    sf=[f for f in station_features if f['properties'].get('project_code')==p['code']]
    source_len=sum((f['properties'].get('length_km_source') or 0) for f in lf)
    geom_len=sum((f['properties'].get('length_km_geometry_rounded') or 0) for f in lf)
    report.append({'code':p['code'],'name':p['name'],'stage':p['stage'],'line_features':len(lf),'station_features':len(sf),'source_length_km':round(source_len,2),'geometry_length_km_including_all_parts':round(geom_len,2)})
with open(os.path.join(outdir,'validation-report.json'),'w',encoding='utf8') as f: json.dump({'projects':report,'errors':errors},f,ensure_ascii=False,indent=2)
print('lines',len(line_features),'stations',len(station_features),'projects',len(projects),'errors',len(errors))
for x in report: print(x)
