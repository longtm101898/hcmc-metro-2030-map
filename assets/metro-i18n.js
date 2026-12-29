/* Offline UI translation. Preserve canonical Vietnamese data, DOM identity and input values. */
(() => {
  "use strict";
  const dictionary = new Map(Object.entries({
    "Bản đồ metro TP.HCM": "Ho Chi Minh City metro map",
    "Chỉ tuyến đang chạy": "Operating routes only",
    "Chỉ tuyến đang chạy · bật": "Operating routes only · on",
    "Toàn mạng đang xem": "Fit visible network",
    "Không có tuyến đang hiển thị.": "No routes are displayed.",
    "Bật lại lớp mặc định": "Restore default layers",
    "Tìm ga gần điểm đến": "Find metro near a place",
    "Đi Metro 1": "Ride Metro 1",
    "Bản đồ nền:": "Basemap:",
    "Nền:": "Map:",
    "Xám": "Gray",
    "Chọn bản đồ nền": "Choose basemap",
    "Đường phố": "Streets",
    "Vệ tinh": "Satellite",
    "Không nền": "No basemap",
    "Lớp minh họa": "Illustration layer",
    "Hình địa danh": "Landmark illustrations",
    "Hình địa danh có thể hiện từ mức zoom 15. Bật lớp rồi chọn Xem thử để đi tới một địa danh.": "Illustrations can appear from zoom level 15. Enable them, then choose the example to see one.",
    "Xem thử tại Landmark 81": "Try it at Landmark 81",
    "Tải lại nền": "Reload basemap",
    "Dùng nền xám": "Use gray basemap",
    "Chạm hoặc bấm một điểm trên bản đồ để ghim.": "Tap or click the map to drop a pin.",
    "Hủy ghim": "Cancel pin",
    "Đóng": "Close",
    "Hướng đi": "Direction",
    "Về Ga Suối Tiên": "Toward Suối Tiên",
    "Về Bến Thành": "Toward Bến Thành",
    "Tra chặng Metro số 1": "Metro Line 1 trip lookup",
    "Tra chặng & giá vé": "Trip & fares",
    "Ga đi": "From",
    "Chọn ga đi": "Choose origin",
    "Ga đến": "To",
    "Chọn ga đến": "Choose destination",
    "Đổi chiều": "Swap stops",
    "Ga trung gian": "Intermediate stops",
    "Vé lượt": "Single-trip fares",
    "Để biết giá chặng này, chọn hai ga trong ứng dụng HCMC Metro hoặc VNeID, hay hỏi tại ga.": "For the exact fare, choose both stations in HCMC Metro or VNeID, or ask at the station.",
    "Thời gian trên tàu": "Time on train",
    "Xem trên bản đồ": "Show on map",
    "Không có đủ dữ liệu để hiện đúng thứ tự ga.": "Not enough data to show the stops in the correct order.",
    "Xem thông tin tại HURC": "Check HURC",
    "Sơ đồ tuyến · 14 ga": "Line diagram · 14 stops",
    "Tìm kiếm": "Search",
    "Bộ lọc bản đồ": "Map filters",
    "Ga gần đây": "Nearby stations",
    "Điểm đến & địa chỉ": "Places & addresses",
    "Điểm đến": "Places",
    "Đóng bảng điều khiển": "Close map panel",
    "Mở bảng điều khiển: Tìm ga, tuyến hoặc điểm đến": "Open map panel: find a station, route or place",
    "Công cụ đi metro": "Rider tools",
    "Bộ lọc nâng cao": "Advanced filters",
    "Tiện ích bản đồ": "Map utilities",
    "Tìm ga, tuyến, điểm đến có sẵn…": "Find stations, routes or known places…",
    "Tìm ga, tuyến hoặc điểm đến có sẵn": "Find a station, route or known place",
    "Xóa tìm kiếm": "Clear search",
    "Không tìm thấy kết quả. Chọn mốc quy hoạch (2030, 2035 hoặc 2045) để tìm tuyến chưa vận hành, hoặc mở Điểm đến để tìm ga gần nơi bạn muốn đến.": "No results. Choose a planning year (2030, 2035 or 2045) to search future routes, or open Places to find metro near where you’re going.",
    "Kết quả tìm kiếm": "Search results",
    "Đóng thẻ điểm đến": "Close place information",
    "Xem ga": "Show station",
    "Tìm điểm đến tại TP.HCM": "Find places in Ho Chi Minh City",
    "Đóng tìm địa chỉ": "Close address search",
    "Xem ga gần Landmark 81": "Find stations near Landmark 81",
    "Địa chỉ hoặc tên địa điểm": "Address or place name",
    "Khi bạn bấm Tìm địa điểm, truy vấn không khớp địa điểm có sẵn mới được gửi tới": "When you choose Find place, only a query with no local match goes to",
    ". Không gửi vị trí thiết bị. Đừng nhập thông tin riêng tư.": ". Your device location is not sent. Do not enter private information.",
    "Ví dụ: Landmark 81": "Example: Landmark 81",
    "Tìm địa điểm": "Find place",
    "Điểm đến gợi ý": "Suggested places",
    "Kết quả địa chỉ": "Address results",
    "Ghim trên bản đồ": "Drop a pin on the map",
    "Điểm ghim dùng để tìm ga gần đó, không chỉ lối đi bộ.": "A pin finds nearby stations; it does not give walking directions.",
    "Dữ liệu:": "Data:",
    "Đổi điểm": "Change place",
    "Đóng Ga gần đây": "Close nearby stations",
    "Ghim ở giữa khung bản đồ": "Pin map center",
    "Vị trí của tôi": "My location",
    "Xóa ghim": "Remove pin",
    "Chỉ lấy vị trí khi bạn bấm. Điểm ghim không được lưu, gửi đi hoặc thêm vào liên kết chia sẻ.": "Your location is requested only on tap. Pins are not stored, sent or added to shared links.",
    "Bán kính": "Radius",
    "Địa chỉ đầy đủ:": "Full address:",
    "Điểm ghim chỉ để tham chiếu, không phải lối vào hay đường đi bộ.": "This pin is a reference point, not an entrance or walking route.",
    "Vị trí · OpenStreetMap": "Location · OpenStreetMap",
    "Thông tin địa điểm": "Place information",
    "Khoảng cách đường chim bay đến điểm ga trên bản đồ, không phải khoảng cách đi bộ hay đến lối vào. Vị trí ga quy hoạch chỉ để tham khảo.": "Distances are straight-line distances to station points, not walking distances or distances to entrances. Planned station locations are indicative.",
    "Tối đa 3 ga mỗi nhóm, theo các tuyến và lớp đang bật.": "Up to three stations per group, based on enabled routes and layers.",
    "Đang vận hành": "Operating",
    "Không có ga đang vận hành trong bán kính đã chọn.": "No operating stations within the selected radius.",
    "Quy hoạch / chưa vận hành": "Planned / not operating",
    "Không có ga quy hoạch hoặc chưa vận hành trong bán kính đã chọn.": "No planned or non-operating stations within the selected radius.",
    "TP.HCM · tham khảo quy hoạch": "Ho Chi Minh City · planning reference",
    "Metro đến 2030": "Metro to 2030",
    "Dữ liệu kết hợp GIS": "The map combines",
    "của Sở Quy hoạch - Kiến trúc TP.HCM, hồ sơ FEED/ĐTM công bố 2026 và dữ liệu OpenStreetMap. Dữ liệu nền ngày 11/12/2026. Phạm vi hiển thị Metro 6 được điều chỉnh ngày 27/12/2026.": "GIS data from the city planning department, published 2026 FEED and environmental assessment records, and OpenStreetMap data. The map uses the 11 December 2026 dataset with revised Metro 6 display coverage as of 27 December 2026.",
    "Lưu ý dữ liệu": "Data notes",
    "Tiến độ đối chiếu 27/12/2026:": "Progress reviewed December 27, 2026:",
    "Trong lớp 2030, chỉ Metro số 1 đoạn Bến Thành–Suối Tiên đang chở khách. Tám tuyến/đoạn còn lại là dự án ưu tiên; 2030 là mốc quy hoạch, không phải ngày mở cửa. Hướng tuyến và vị trí ga trên bản đồ chỉ để tham khảo.": "In the 2030 layer, only Metro Line 1 between Bến Thành and Suối Tiên is carrying passengers. The eight other routes or sections are priority projects. 2030 is a planning milestone, not an opening date. Alignments and station positions are indicative.",
    "Chế độ bản đồ": "Map mode",
    "Quy hoạch": "Planning",
    "Đang chạy": "In service",
    "Mốc quy hoạch, không phải ngày mở cửa": "Planning milestones, not opening dates",
    "Chọn lớp quy hoạch": "Choose planning layers",
    "Chỉ hiển thị tuyến đang chở khách.": "Only routes carrying passengers are shown.",
    "Hiển thị": "Map display",
    "Điểm ga/stop": "Station markers",
    "Tự động zoom theo lựa chọn": "Fit selection automatically",
    "Trung chuyển dự kiến · chưa thể đổi tàu": "Proposed interchange · not available now",
    "Tuyến": "Routes",
    "Chia sẻ": "Share",
    "Đặt lại": "Reset",
    "Tuyến thuộc lớp đang tắt": "Routes in disabled layers",
    "Nguồn & giới hạn": "Sources & limits",
    "Nguồn dữ liệu hình học chính: Sở QHKT TP.HCM (": "Primary geometry source: Ho Chi Minh City planning department (",
    "Thủ Thiêm–Long Thành (TT.LT) dùng hồ sơ FEED tháng 4/2026 của Đồng Nai (47,7 km). Lớp Tham khảo hiển thị S04 Vành đai 2 theo Hình 1.51 của ĐTM Metro 6 và S05 Phú Hữu theo cự ly từ S04 trên trục CAD cũ. Nét đứt nâu sau S20 là nhánh depot.": "The Thủ Thiêm–Long Thành railway (TT.LT) uses the April 2026 Đồng Nai FEED files (47.7 km). The Reference layer shows S04 Vành đai 2 from Metro 6 assessment Figure 1.51 and S05 Phú Hữu estimated by distance from S04 along the April CAD alignment. The dashed brown section beyond S20 is a depot branch.",
    "Ước tính từ giữa ký hiệu ga trong Hình 1.51, kiểm tra với Hình 1.53 và bản đồ tư vấn": "Estimated from the midpoint of the station symbol in Figure 1.51 and checked against Figure 1.53 and the consultant map.",
    "Đo 1.650 m từ S04 dọc trục CAD tháng 4/2026. Chưa có tọa độ tâm ga từ bản vẽ mới.": "Measured 1,650 m from S04 along the April 2026 CAD alignment. Updated station centre coordinates are unconfirmed.",
    "Phía tây đường Nguyễn Duy Trinh, phường Long Trường.": "West of Nguyễn Duy Trinh Street, Long Trường Ward.",
    "Tuổi Trẻ · Bảng lý trình S04–S05 · 20/08/2026": "Tuổi Trẻ · S04–S05 chainages · 20 August 2026",
    "Phía tây Võ Chí Công, gần ST17 của Metro 6. Tên cũ trong hồ sơ tháng 4 là Bà Hiện.": "West of Võ Chí Công, near Metro 6 station ST17. The April plans called this station Bà Hiện.",
    "Tuyến đường sắt Bến Thành–Cần Giờ (H.12):": "Bến Thành–Cần Giờ railway (H.12):",
    "Giai đoạn 1 gồm ga Bến Thành và ga Cần Giờ": "Phase 1 includes Bến Thành and Cần Giờ stations",
    ". Dự kiến": ". The plan proposes a",
    "kết nối Metro số 1 tại Bến Thành": "connection to Metro Line 1 at Bến Thành",
    ". Bốn điểm GIS không tên được giữ trong dữ liệu nguồn, không hiển thị như các ga đã duyệt.": ". Four unnamed GIS points are retained in the source, not shown as approved stations.",
    "Nền bản đồ: Xám mặc định; có thể chọn Đường phố, Không nền hoặc Vệ tinh khi được cấu hình. Nguồn của nền đang chọn hiển thị trực tiếp trên bản đồ.": "The default basemap is Gray. Streets, No basemap and configured Satellite imagery are also available. Attribution appears on the map.",
    "Tên/vị trí ga Metro số 1, Metro số 2 Bến Thành–Thủ Thiêm, B.1 và B.2 bổ sung từ OpenStreetMap (ODbL), có hiệu chỉnh/đối chiếu hồ sơ công bố 2026; tên/vị trí ga Thủ Thiêm–Long Thành từ CAD FEED.": "Names and locations for Metro 1, Metro 2 Bến Thành–Thủ Thiêm, B.1 and B.2 supplement source records with OpenStreetMap (ODbL), checked against published 2026 records. Thủ Thiêm–Long Thành records use FEED CAD drawings.",
    "Kết cấu ga Metro 1:": "Metro Line 1 station types:",
    "Thông tin 3 ga ngầm và 11 ga trên cao": "Details of three underground and eleven elevated stations",
    "(Cổng TTĐT Chính phủ).": "(Government news portal).",
    "Metro số 2 Tham Lương–An Hạ/2S có 26 ga S01–S26 nội suy theo lý trình tim ga trong ĐTM 11/2026, đặt trên geometry đường Trường Chinh–QL22 từ OSM/OSRM. Đây là vị trí tham khảo, chưa phải tọa độ tim ga CAD được duyệt.": "The 26 stations S01–S26 on Metro 2 Tham Lương–An Hạ/2S are interpolated using chainages from the November 2026 environmental assessment along the Trường Chinh–QL22 road geometry (OSM/OSRM). These are indicative, not approved station CAD coordinates.",
    "Geometry hiển thị được đơn giản hóa trong ngưỡng 1 m và tọa độ runtime làm tròn khoảng 1 m để tối ưu tốc độ; file nguồn đầy đủ vẫn được giữ trong repository.": "Displayed geometry is simplified and rounded to about one meter for performance. The full source files remain in the repository.",
    "Đang tải dữ liệu bản đồ…": "Loading map data…",
    "Thử lại": "Try again",
    "Tải lại trang": "Reload page",
    "Bản đồ tương tác cần JavaScript.": "The interactive map needs JavaScript.",
    "Mốc mạng lưới": "Network timeline",
    "Hiện tại": "Now",
    "Hiện tại: chỉ tuyến đang vận hành.": "Now: operating routes only.",
    "Mốc 2030: lớp 2030.": "2030: the 2030 layer.",
    "Mốc 2035: cộng dồn lớp 2030 và 2035.": "2035: the 2030 and 2035 layers.",
    "Mốc 2045: cộng dồn lớp 2030, 2035 và 2045.": "2045: the 2030, 2035 and 2045 layers.",
    "Tùy chọn: theo các lớp đang bật.": "Custom: based on enabled layers.",
    "Các mốc là lớp quy hoạch, không phải ngày mở cửa.": "Milestones are planning layers, not opening dates.",
    "Chọn từng lớp": "Choose layers individually",
    "Tham chiếu đi bộ đến ga đang chạy": "Walking reference to operating stations",
    "Quy đổi khoảng cách đường chim bay ở tốc độ giả định 3,6 km/h, làm tròn lên. Không phải thời gian theo lối đi thực tế hay tới cửa ga; đường đi có thể xa hơn hoặc không có lối đi bộ.": "Straight-line distance converted at an assumed 3.6 km/h and rounded up. Not actual walking time or time to a station entrance. The real route may be longer or unavailable.",
    "Giờ tàu & vé": "Hours & fares",
    "Giờ hoạt động của tuyến": "Line operating hours",
    "Thứ Hai–Thứ Năm": "Monday–Thursday",
    "Thứ Sáu–Chủ nhật": "Friday–Sunday",
    "Riêng 24 và 31/12/2026": "December 24 and 31, 2026",
    "Lịch áp dụng 02–31/12/2026 (giờ Việt Nam).": "Schedule valid December 2–31, 2026 (Vietnam time).",
    "Giờ cao điểm: 6–7 phút/chuyến. Các khung khác: 8, 10, 12 hoặc 15 phút/chuyến tùy lịch.": "Peak trains every 6–7 minutes; other times every 8, 10, 12 or 15 minutes according to the timetable.",
    "Đây là khung chạy cả tuyến, không phải giờ chuyến đầu/cuối tại từng ga. Lịch dịp lễ có thể thay đổi.": "These are line operating hours, not first or last departure at each station. Holiday schedules may change.",
    "Chưa có lịch đang áp dụng được xác minh tại đây. Tra giờ theo ga và ngày đi tại HURC.": "No current timetable is verified here. Check HURC for your station and travel date.",
    "Giá vé niêm yết": "Published fares",
    "Vé lượt · tiền mặt": "Single ticket · cash",
    "Vé lượt · không tiền mặt": "Single ticket · cashless",
    "Vé ngày / vé 3 ngày": "1-day / 3-day pass",
    "Vé tháng phổ thông": "Regular monthly pass",
    "Tết Dương lịch · 01/01/2027": "New Year’s Day · 1 January 2027",
    "Dự kiến 276 lượt tàu, cách nhau 5 phút vào giờ cao điểm. Từ 00:30 đến 02:00, dự kiến có tàu chờ tại Bến Thành, Nhà hát Thành phố và Ba Son.": "276 train trips are planned, with 5-minute peak intervals. Trains are expected to wait at Bến Thành, Nhà hát Thành phố and Ba Son between 00:30 and 02:00.",
    "Kế hoạch của HURC1 trên HTV": "HURC1 service plan via HTV",
    "Hỗ trợ giá vé từ 01/01/2027": "Fare support from 1 January 2027",
    "Hỗ trợ 100% giá vé cho học sinh phổ thông, học viên giáo dục thường xuyên và học sinh trung học nghề học tại TP.HCM.": "Full fare support for school pupils, continuing education learners and vocational secondary students studying in HCMC.",
    "Các nhóm khác được hỗ trợ 100% gồm người có công với cách mạng, người khuyết tật, người cao tuổi, trẻ dưới 6 tuổi và người thuộc hộ nghèo theo chuẩn thành phố.": "Full support also covers people with meritorious service to the revolution, people with disabilities, older adults, children under 6 and members of households classified as poor by the city.",
    "Hỗ trợ 50% vé tháng cho sinh viên đại học, cao đẳng học tại TP.HCM và người lao động tại các khu, cảng thuộc khoản 3 Điều 3.": "University and college students studying in HCMC and workers at the zones and ports listed in Article 3(3) receive 50% off monthly passes.",
    "Nếu thuộc nhiều diện, bạn hưởng mức cao nhất. Hỏi HURC về giấy tờ cần xuất trình.": "If you qualify for several benefits, the highest one applies. Check with HURC about required documents.",
    "Nghị quyết 141/2026/NQ-HĐND · Điều 3 và 8": "Resolution 141/2026/NQ-HĐND · Articles 3 and 8",
    "Vé tháng học sinh, sinh viên đến 31/12/2026": "Student monthly pass through 31 December 2026",
    "Chưa xác minh được lịch cả ngày. Tra giờ theo ga tại HURC.": "Full-day service hours are unconfirmed. Check HURC for station times.",
    "Vé lượt thay đổi theo chặng; mức trên không phải giá giữa hai ga cụ thể.": "Single fares vary by trip. These are not prices for a particular station pair.",
    "Xem thông báo Metro 1 tại HURC": "See Metro Line 1 updates from HURC",
    "Để biết giá theo cặp ga, chọn ga trong ứng dụng HCMC Metro HURC hoặc hỏi tại ga.": "For the exact fare, select your stations in the HCMC Metro HURC app or ask at the station.",
    "HCMC Metro HURC trên iPhone": "HCMC Metro HURC for iPhone",
    "HCMC Metro HURC trên Android": "HCMC Metro HURC for Android",
    "Lịch tuyến công bố 02/12/2026": "Line timetable published December 2, 2026",
    "Bảng giá công bố 21/11/2024": "Fare schedule published November 21, 2024",
    "Tiếp cận ga": "Getting to the station",
    "Lối ra": "Exits",
    "Gửi xe": "Parking",
    "Đi buýt": "Bus connections",
    "Chỉ đường đi bộ đến điểm ga trên bản đồ, không phải một lối ra cụ thể. Chọn điểm xuất phát trong ứng dụng bản đồ.": "Directions use the station point, not a particular exit. Choose your starting point in your maps app.",
    "Chưa xác minh vị trí lối ra cho ga này. Xem sơ đồ ga HURC.": "Exit locations are not verified here. See the HURC station diagram.",
    "Chưa xác minh bãi gửi xe tại ga này.": "Station parking is not verified here.",
    "Chưa xác minh tuyến buýt hoặc điểm đón cụ thể tại ga này.": "Bus routes or stops serving this station are not verified here.",
    "Thông tin chưa đầy đủ.": "Information is incomplete.",
    "Xem thông tin ga tại HURC": "Check station information at HURC",
    "Tra thông tin ga tại HURC": "Check station information at HURC",
    "Tra điểm đón và chiều trên MultiGo": "Check stop and direction in MultiGo",
    "Đây là ga cuối theo hướng đã chọn.": "This is the last station in this direction.",
    "Khung giá niêm yết cho cả tuyến, không phải giá của cặp ga đang chọn. Tra giá chính xác trong ứng dụng HURC hoặc tại ga.": "This is the published range for the line, not the fare for the selected stations. Check the exact fare in the HURC app or at the station.",
    "Chưa có khung vé lượt được xác minh tại đây.": "No verified single-ticket fare range is available here.",
    "Cách mua vé qua VNeID": "How to buy tickets via VNeID",
    "Ga đi và ga đến đang trùng nhau.": "Origin and destination are the same.",
    "Chọn ga đi và ga đến trên Metro số 1.": "Select your origin and destination on Metro Line 1.",
    "Chưa đủ dữ liệu cho chặng này.": "Not enough verified data for this trip.",
    "Tính theo": "Based on",
    "và": "and",
    "cự ly đường ray": "track distance",
    "mốc chạy thử HURC tháng 12/2024": "HURC’s December 2024 trial reference",
    ". Không phải giờ đến theo thời gian thực, không gồm chờ tàu hoặc đi bộ.": ". This is not a live arrival estimate and excludes waiting and walking.",
    "Bạn đang ngoại tuyến. Bạn vẫn có thể tìm ga hoặc ghim thủ công.": "You are offline. You can still find stations or place a pin manually.",
    "Dịch vụ đang giới hạn lượt tìm. Hãy thử lại sau hoặc ghim thủ công.": "The address service is rate limited. Try again later or place a pin manually.",
    "Tìm địa chỉ quá lâu. Hãy thử lại hoặc ghim thủ công.": "Address search timed out. Try again or place a pin manually.",
    "Chưa kết nối được dịch vụ tìm địa chỉ. Hãy thử lại hoặc ghim thủ công.": "Could not reach address search. Try again or place a pin manually.",
    "Nhập tên địa điểm hoặc địa chỉ từ 3 đến 120 ký tự, không nhập tọa độ.": "Enter a place or address with 3–120 characters, not coordinates.",
    "Không lưu nội dung tìm kiếm hay đưa điểm ghim vào liên kết chia sẻ.": "Search terms are not saved and pins are not added to shared links.",
    "Chỉ có địa điểm được xác minh. Chưa hỗ trợ tìm địa chỉ bất kỳ.": "Verified places only. General address search is unavailable.",
    "Nguồn vị trí": "Location source",
    "Trang địa điểm": "Venue website",
    "Kết quả từ MapTiler · kiểm tra đúng địa chỉ trước khi chọn": "MapTiler result · check the address before choosing",
    "Không thấy kết quả đủ khớp. Hãy thử địa chỉ cụ thể hoặc ghim trên bản đồ.": "No close matches. Try a complete address or drop a pin on the map.",
    "Không mở được điểm này. Bạn có thể ghim trên bản đồ.": "This place could not be opened. You can drop a pin on the map.",
    "Chưa có địa điểm xác minh khớp tên này. Bạn có thể ghim trên bản đồ.": "No verified place matches. You can drop a pin on the map.",
    "Đang tìm địa chỉ…": "Finding address…",
    "Đã hủy đặt ghim. Bạn có thể sửa tìm kiếm hoặc ghim lại.": "Pin placement canceled. Edit your search or drop another pin.",
    "Điểm địa chỉ đã chọn": "Selected address",
    "Địa điểm đã chọn": "Selected place",
    "Đã hủy đặt ghim.": "Pin canceled.",
    "Đã hủy lấy vị trí. Bạn có thể dùng ghim thủ công.": "Location canceled. You can place a pin manually.",
    "Hủy lấy vị trí": "Cancel location",
    "Địa chỉ đã chọn": "Selected address",
    "Tham chiếu": "Reference",
    "Xác minh": "Verified",
    "Hãy ghim một điểm hoặc dùng vị trí của bạn.": "Drop a pin or use your location.",
    "Không có ga đang chạy trong bán kính này.": "No operating station within this radius.",
    "Thiết bị không báo độ chính xác. Kết quả có thể thay đổi; hãy ghim trên bản đồ nếu biết vị trí.": "Your device did not report accuracy. Results may change; place a pin manually if you know the location.",
    "Sai số vị trí có thể bằng hoặc lớn hơn bán kính đã chọn. Kết quả có thể thay đổi; hãy ghim trên bản đồ nếu biết vị trí.": "Location accuracy may be as large as or larger than this radius. Results may change; place a pin manually if you know the location.",
    "Chọn một điểm trên bản đồ để ghim.": "Choose a map point to drop a pin.",
    "Ghim giữa khung bản đồ": "Pin at map center",
    "Đang lấy vị trí…": "Getting location…",
    "Đang lấy vị trí từ thiết bị…": "Getting your device location…",
    "Bạn chưa cấp quyền vị trí.": "Location permission was not granted.",
    "Đã hết thời gian lấy vị trí.": "Location request timed out.",
    "Không lấy được vị trí trên thiết bị này.": "Could not get location on this device.",
    "Đã xóa ghim. Bạn có thể chọn điểm khác.": "Pin removed. You can choose another place.",
    "Điểm đã ghim": "Pinned point",
    "Không tìm thấy kết quả phù hợp.": "No matching results.",
    "Đang thi công": "Under construction",
    "Đã khởi công": "Construction launched",
    "Đang chuẩn bị": "In preparation",
    "Tham khảo": "Reference",
    "Metro số 6 · Đoạn rẽ GIS cũ tại Phú Hữu": "Metro Line 6 · Legacy GIS turn at Phú Hữu",
    "Metro số 6 · Đoạn tham khảo phía tây nam": "Metro Line 6 · Southwest reference section",
    "Lớp tham khảo": "Reference layer",
    "Chưa xác minh vận hành": "Service not verified",
    "Chi tiết tuyến": "Route details",
    "Bỏ zoom": "Clear route focus",
    "Bỏ định vị": "Clear route focus",
    "Định vị": "Focus map",
    "Đang chép…": "Copying…",
    "Đã chép": "Copied",
    "Đã chép liên kết bản đồ.": "Map link copied.",
    "Không chép được": "Could not copy",
    "Không chép được. Bạn có thể sao chép địa chỉ từ thanh trình duyệt.": "Could not copy. You can copy the link from your browser's address bar.",
    "Không tải được dữ liệu bản đồ.": "Could not load map data.",
    "Các ga tại điểm hiển thị này": "Stations at this mapped point",
    "Chưa có ga metro đang vận hành phục vụ sân bay": "The airport has no operating metro service.",
    "Chưa có ga metro đang vận hành phục vụ sân bay Tân Sơn Nhất.": "Tân Sơn Nhất Airport has no operating metro service.",
    "Lối 3 · đường Phan Chu Trinh": "Exit 3 · Phan Chu Trinh Street",
    "Lối này nằm bên cạnh chợ.": "This exit is next to the market.",
    "Theo cầu bộ hành về phía cổng công viên": "Follow the pedestrian bridge toward the park gate",
    "Ga Suối Tiên (L114) là ga cuối tuyến, khác ga xuống để vào khu du lịch.": "Suối Tiên station (L114) is the line terminus, not the stop for the theme park.",
    "Lối 4 · nối thẳng vào tầng hầm Union Square": "Exit 4 · connects to Union Square basement",
    "Union Square ở 171 Đồng Khởi. Đây là lối kết nối với tòa nhà, không phải giờ mở cửa của ga.": "Union Square is at 171 Đồng Khởi. This describes the building connection, not station opening hours.",
    "Chợ Bến Thành": "Bến Thành Market",
    "Khu du lịch Suối Tiên": "Suối Tiên Theme Park",
    "Sân bay Tân Sơn Nhất": "Tân Sơn Nhất Airport",
    "Dinh Độc Lập": "Independence Palace",
    "Nhà hát Lớn Sài Gòn": "Saigon Opera House",
    "Bưu điện Trung tâm Sài Gòn": "Saigon Central Post Office",
    "Bến xe Miền Đông cũ": "Old Miền Đông Bus Station",
    "Bến xe Miền Đông mới": "New Miền Đông Bus Station",
    "Bến xe Miền Tây": "Miền Tây Bus Station",
    "Ga Sài Gòn (đường sắt)": "Saigon Railway Station",
    "Bến tàu Bạch Đằng (Waterbus)": "Bạch Đằng Waterbus Pier",
    "Hình được ẩn ở chế độ tương phản cao. Vẫn có thể tìm địa danh.": "Illustrations are hidden in high-contrast mode. You can still search for places.",
    "Hình tạm ẩn khi xem chi tiết hoặc ghim điểm.": "Illustrations are temporarily hidden while viewing details or dropping a pin.",
    "Phóng to bản đồ để xem hình địa danh.": "Zoom in to see landmark illustrations.",
    "Chạm hình để xem ga gần đây. Hình không chỉ lối vào.": "Tap an illustration to see nearby stations. It does not mark an entrance.",
    "Chưa có hình trong khung này. Thử kéo bản đồ hoặc phóng gần thêm.": "No illustrations in this view. Try panning or zooming farther in.",
    "Tên ga": "Station name",
    "Mã trong hồ sơ dự án": "Project document code",
    "Mã ga": "Station code",
    "Mã tuyến": "Route code",
    "Chiều dài": "Length",
    "Tiến độ trong hồ sơ": "Schedule in project records",
    "Chiều dài vẽ đoạn chở khách": "Mapped passenger section length",
    "Nhánh depot": "Depot branch",
    "Đã hoàn thành": "Completed",
    "Thiết kế FEED, tham vấn công chúng 04/2026": "Front-end engineering design, public consultation in April 2026",
    "Giai đoạn 1: ga Bến Thành và ga Cần Giờ. Dự kiến kết nối Metro số 1 tại Bến Thành.": "Phase 1: Bến Thành and Cần Giờ stations. A connection to Metro Line 1 is planned at Bến Thành.",
    "Giai đoạn 1: ga Bến Thành và ga Cần Giờ. Dự kiến kết nối Metro số 1 tại Bến Thành. Bốn điểm GIS không tên chưa đối chiếu được với hồ sơ dự án nên không hiển thị.": "Phase 1: Bến Thành and Cần Giờ stations. A connection to Metro Line 1 is planned at Bến Thành. Four unnamed GIS points are hidden because they have not been verified against the project records.",
    "Dự kiến kết nối Metro số 6 với tuyến Thủ Thiêm–Long Thành tại Phú Hữu.": "A connection between Metro Line 6 and the Thủ Thiêm–Long Thành railway is planned at Phú Hữu.",
    "Trạng thái tuyến": "Route status",
    "Loại": "Type",
    "Kết cấu": "Structure",
    "Mốc quy hoạch": "Planning milestone",
    "Quy trình vận hành tuyến": "Line operating procedure",
    "Quyết định": "Decision",
    "Lý trình": "Chainage",
    "Vị trí mô tả": "Location description",
    "Trên cao": "Elevated",
    "Ngầm": "Underground",
    "Mặt đất": "At grade",
    "Zoom tuyến": "Focus route",
    "Bỏ zoom tuyến": "Clear route focus",
    "Chia sẻ ga": "Share station",
    "Nguồn mã dự án": "Project code source",
    ". Mã này không xác nhận ký hiệu trên biển ga khi khai thác.": ". This is not confirmation of the code used on station signs in service.",
    "Nguồn kế hoạch": "Planning source",
    "Hình học để tham khảo, không phải tim tuyến thi công hay ranh thu hồi.": "Geometry is indicative, not a construction alignment or acquisition boundary.",
    "Xem lịch tàu, giá vé và thông tin ga tại HURC": "Check schedules, fares and stations at HURC",
    "Ga Metro 1 theo chiều Bến Thành đến Suối Tiên": "Metro Line 1 stops toward Suối Tiên from Bến Thành",
    "Lớp GIS không cung cấp tên ga cho điểm này.": "The GIS layer does not supply a station name for this point.",
    "Tin tiến độ:": "Progress report:",
    "Tài liệu đối chiếu:": "Reference document:",
    "Xem tài liệu": "Open document",
    "Phạm vi đầu tư": "Project scope",
    "Kết nối Bến Thành": "Bến Thành connection",
    "Đóng menu để xem. Nếu chưa thấy hình, kéo bản đồ hoặc phóng gần thêm. Hình tự ẩn để không che ga và tuyến.": "Close the menu to view illustrations. Pan or zoom farther in if needed. Illustrations hide when they would cover stations or routes.",
    "Đi chợ Bến Thành: Lối 3, đường Phan Chu Trinh, cạnh chợ.": "For Bến Thành Market, take Exit 3 on Phan Chu Trinh Street, next to the market.",
    "Lối 4 nối thẳng tới tầng hầm Union Square.": "Exit 4 connects directly to the basement of Union Square.",
    "Tuyến 155 được công bố có kết nối ga Bến Thành. Kiểm tra trạm và chiều trước khi đi.": "Bus route 155 is listed as serving Bến Thành. Check your stop and direction before traveling.",
    "Tuyến 159 được công bố kết nối trực tiếp Văn Thánh và Tân Cảng. Kiểm tra trạm và chiều trước khi đi.": "Bus route 159 is listed as linking Văn Thánh and Tân Cảng. Check your stop and direction before traveling.",
    "Tuyến 158 (Bến xe buýt Văn Thánh–Cư xá Thanh Đa) và tuyến 159 được công bố kết nối ga. Kiểm tra trạm và chiều trước khi đi.": "Bus routes 158 (Văn Thánh bus terminal–Thanh Đa) and 159 are listed as serving this station. Check your stop and direction before traveling.",
    "Gửi trong ngày, từ 06:00 đến trước 23:00 theo thông báo; không gửi qua đêm. Chưa xác minh cổng bãi.": "Day parking from 06:00 until before 23:00 according to the published notice. No overnight parking. Lot entrance not verified.",
    "Thông báo có điểm gửi xe qua đêm tại ga; chưa xác minh cổng bãi.": "The notice lists overnight parking at this station. Lot entrance not verified.",
    "Bãi ở đầu cầu bộ hành phía Võ Nguyên Giáp cho gửi qua đêm. Bãi dưới ga chỉ giữ xe trong ngày, từ 06:00 đến trước 23:00.": "The lot at the Võ Nguyên Giáp end of the pedestrian bridge permits overnight parking. The lot below the station is day-only, 06:00 until before 23:00.",
    "Thang máy cầu vượt bộ hành nằm trên vỉa hè Nguyễn Hữu Cảnh.": "The pedestrian bridge elevator is on the Nguyễn Hữu Cảnh sidewalk.",
    "Hai thang máy cầu bộ hành: một ở dải phân cách Võ Nguyên Giáp, một bên đường song hành.": "There are two pedestrian bridge elevators: one in the Võ Nguyên Giáp median and one on the frontage road.",
    "Thang máy cầu bộ hành phía vỉa hè đường song hành Võ Nguyên Giáp.": "The pedestrian bridge elevator is on the Võ Nguyên Giáp frontage road sidewalk.",
    "Thang máy cầu bộ hành phía vỉa hè đường song hành.": "The pedestrian bridge elevator is on the frontage road sidewalk.",
    "Có lối lên xuống cầu bộ hành phía đường Song Hành.": "The pedestrian bridge can be accessed from Song Hành Street.",
    "Theo cầu bộ hành để đến cổng Khu du lịch Suối Tiên. Thang máy bố trí ở dải phân cách đường song hành; chưa có trạng thái hoạt động theo thời gian thực.": "Follow the pedestrian bridge toward the Suối Tiên Theme Park gate. The elevator is in the frontage-road median; real-time service status is not available.",
    "Đi theo hành lang bộ hành sang Bến xe Miền Đông mới. Nếu đi Khu du lịch Suối Tiên, xuống ở ga Đại học Quốc gia (L113).": "Follow the pedestrian corridor to New Miền Đông Bus Station. For Suối Tiên Theme Park, get off at Đại học Quốc gia (L113)."
  }));
  dictionary.set("Bản Metro 1 ngoại tuyến", "Offline Metro 1 guide");
  const PREF = "metro-language";
  const attrs = ["aria-label", "placeholder", "title"];
  const bounds = (value) => value === "en" || value === "vi" ? value : null;
  const explicitLanguage = (hash = location.hash) => bounds(new URLSearchParams(hash.slice(1)).get("lang"));
  function preference() {
    try { return bounds(localStorage.getItem(PREF)); }
    catch { return null; }
  }
  let current = explicitLanguage() || preference() || "vi";
  const fallback = (key) => {
    const fixed = dictionary.get(key);
    if (fixed !== undefined) return fixed;
    for (const [regex, convert] of patterns) {
      const match = regex.exec(key);
      if (match) return convert(...match.slice(1));
    }
    return key;
  };
  const t = (value) => current === "en" && typeof value === "string" ? fallback(value.trim()) : value;
  const excluded = "script, style, svg, [data-metro-i18n='off'], .leaflet-control-attribution";
  const originals = new WeakMap();
  const attrRecords = new WeakMap();

  function localize(value, override) {
    const key = value.trim().replace(/\s+/g, " ");
    if (!key) return value;
    const translated = override || fallback(key);
    return translated === key ? value : value.replace(/\S[\s\S]*\S|\S/, () => translated);
  }

  function paintedValue(value, record, override) {
    const source = record?.painted === value ? record.source : value;
    return { source, painted: current === "en" ? localize(source, override) : source };
  }

  function textNode(node) {
    const host = node.parentElement;
    if (!host || host.closest(excluded)) return;
    const prev = originals.get(node);
    const override = host.childNodes.length === 1 ? host.getAttribute("data-i18n") : null;
    const next = paintedValue(node.data, prev, override);
    if (next.source !== next.painted) originals.set(node, next);
    else if (prev) originals.delete(node);
    if (node.data !== next.painted) node.data = next.painted;
  }

  function attribute(node, name) {
    if (!node.hasAttribute(name) || node.closest(excluded)) return;
    const prev = attrRecords.get(node);
    const value = node.getAttribute(name);
    const next = paintedValue(value, prev?.get(name), node.getAttribute("data-i18n-" + name));
    if (next.source !== next.painted) {
      const record = prev || new Map();
      record.set(name, next);
      if (!prev) attrRecords.set(node, record);
    } else if (prev) prev.delete(name);
    if (value !== next.painted) node.setAttribute(name, next.painted);
  }

  function subtree(node) {
    if (node.nodeType === Node.TEXT_NODE) return textNode(node);
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest(excluded)) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(child) {
        if (child.nodeType === Node.ELEMENT_NODE && child.matches(excluded)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    for (let child = node; child; child = walker.nextNode()) {
      if (child.nodeType === Node.TEXT_NODE) textNode(child);
      else for (const name of attrs) attribute(child, name);
    }
  }

  const patterns = [
    [/^Bản đồ nền: (.+)$/, (v) => "Basemap: " + fallback(v)],
    [/^Ước tính trên tàu: khoảng (\d+) phút\.$/, (n) => "Estimated time on the train: about " + n + (n === "1" ? " minute." : " minutes.")],
    [/^Về (.+)$/, (v) => "Toward " + v.replace(/^Ga /, "")],
    [/^Danh sách (\d+) ga Metro 1$/, (n) => "Metro Line 1 stops · " + n],
    [/^Chi tiết tuyến: (.+)$/, (v) => "Route details: " + v],
    [/^Đến (\d{4})$/, (year) => "By " + year],
    [/^lớp (2030|2035|2045)$/, (year) => year + " layer"],
    [/^Nguồn hình học: (.+)$/, (v) => "Geometry source: " + v],
    [/^Nguồn · đối chiếu (.+)$/, (v) => "Sources · checked " + v],
    [/^(Bỏ định vị|Định vị): (.+)$/, (label, v) => fallback(label) + ": " + v],
    [/^Xuống (.+)$/, (v) => "Get off at " + v.replace(/^ga /, "")],
    [/^(.+) Chưa có thông tin tình trạng hoạt động theo thời gian thực\.$/, (v) => fallback(v) + " Real-time status is not available."],
    [/^Ga kế tiếp: (.+)$/, (v) => "Next station: " + v],
    [/^(.+) \(mở tab mới\)$/, (v) => fallback(v) + " (opens in a new tab)"],
    [/^Đi hướng (.+)\. Tàu dừng ở (\d+) ga \(tính cả ga đến\)\. Không đổi tàu\.$/,
      (v,n) => "Take the train toward " + v.replace(/^Ga /, "") + ". " + n + " stop" + (n === "1" ? "" : "s") + " including your destination. No transfers."],
    [/^Điểm đến · Xuống (.+)$/, (v) => "Place · Get off at " + v],
    [/^Điểm đến · (.+)$/, (v) => "Place · " + fallback(v)],
    [/^Xem ga gần điểm này · (.+)$/, (v) => "Find nearby stations · " + v],
    [/^Điểm tham chiếu · (.+)$/, (v) => "Reference point · " + v],
    [/^Địa điểm xác minh · (.+)$/, (v) => "Verified place · " + v],
    [/^Có (\d+) kết quả\. Chọn một địa điểm để xem thông tin\.$/, (n) => n + " result(s). Choose a place to see details."],
    [/^≈ (\d+) phút quy đổi đường chim bay$/, (n) => "≈ " + n + " min based on straight-line distance"],
    [/^(.+) đường chim bay$/, (v) => v + " straight-line distance"],
    [/^(.+) · (.+)\. (\d+) ga đang vận hành, (\d+) ga quy hoạch hoặc chưa vận hành hiển thị\.(.*)$/,
      (place, distance, active, planned, outside) => fallback(place) + " · " + distance + ". " + active + " operating, " + planned + " planned or not operating." + (outside.trim() ? " This point is outside the current map view." : "")],
    [/^(.+) – Xem ga gần đây$/, (v) => v + " – Show nearby stations"],
    [/^(Đang vận hành|Đang thi công|Đã khởi công|Đang chuẩn bị|Quy hoạch|Lớp tham khảo|Tham khảo)( · .+)$/,
      (state, rest) => fallback(state) + rest.replace(" · mục tiêu ", " · planning target ")],
  ];

  function setView(next, announce) {
    const changed = current !== next;
    current = next;
    document.documentElement.lang = current;
    const offlineGuide = document.getElementById("line1OfflineGuide");
    if (offlineGuide) offlineGuide.hash = current;
    document.title = current === "en" ? "Ho Chi Minh City Metro to 2030" : "Bản đồ metro TP.HCM đến 2030";
    document.querySelectorAll("[data-metro-lang]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.metroLang === current));
    });
    if (changed || current === "en") subtree(document.body);
    if (announce && changed) document.dispatchEvent(new CustomEvent("metro-language-change", { detail: { language: current } }));
  }

  function applyLocation() {
    setView(explicitLanguage() || preference() || "vi", true);
  }

  function choose(next) {
    if (!bounds(next)) return;
    try { localStorage.setItem(PREF, next); } catch { /* URL works without storage. */ }
    const params = new URLSearchParams(location.hash.slice(1));
    // An explicit Vietnamese choice can override another visitor's stored EN preference.
    params.set("lang", next);
    history.replaceState(history.state, "", location.pathname + location.search + "#" + params);
    document.dispatchEvent(new CustomEvent("metro-language-choice"));
    setView(next, true);
  }

  window.MetroI18n = Object.freeze({ t, language: () => current, explicitLanguage });
  document.querySelectorAll("[data-metro-lang]").forEach(button => button.addEventListener("click", () => choose(button.dataset.metroLang)));
  window.addEventListener("hashchange", applyLocation);
  window.addEventListener("popstate", applyLocation);
  setView(current, false);
  new MutationObserver(records => {
    if (current !== "en") return;
    for (const record of records) {
      if (record.type === "characterData") textNode(record.target);
      else if (record.type === "attributes") attribute(record.target, record.attributeName);
      else record.addedNodes.forEach(subtree);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attrs });
})();
