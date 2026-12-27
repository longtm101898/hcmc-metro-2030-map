/*
 * Run with Node 20+ and Playwright available to Node:
 *   node --test tests/enduser-discovery.cjs
 * Set CHROMIUM_BIN to use an existing Chromium rather than Playwright's download.
 */
const {openDisclosure} = require('./control-ui-helpers.cjs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium, webkit } = require('playwright');

const root = resolve(__dirname, '..');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.geojson': 'application/geo+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
let browser;
let server;
let baseUrl;

before(async () => {
  server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      const file = resolve(root, pathname === '/' ? 'index.html' : '.' + pathname);
      assert(file.startsWith(root + sep));
      const contents = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
      response.end(contents);
    } catch {
      response.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const engine = process.env.BROWSER_ENGINE === 'webkit' ? webkit : chromium;
  browser = await engine.launch(engine === chromium && process.env.CHROMIUM_BIN
    ? { executablePath: process.env.CHROMIUM_BIN }
    : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) {
    await new Promise(resolve => server.close(resolve));
  }
});

async function setup(t, { mobile = false, touch = false, reducedMotion = process.env.BROWSER_ENGINE === 'webkit' ? 'no-preference' : 'reduce', viewport } = {}) {
  const context = await browser.newContext({
    viewport: viewport || (mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }),
    reducedMotion,
    isMobile: touch,
    hasTouch: touch,
  });
  t.after(() => context.close());

  // Esri tiles are not needed to test routes, labels, or interaction.
  await context.route('https://server.arcgisonline.com/**', route => route.fulfill({ status: 204 }));
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  return { context, page };
}

async function open(page, hash = '') {
  // A pasted link opens a fresh document, rather than changing just the hash.
  if (page.url().startsWith(baseUrl)) await page.goto('about:blank');
  await page.goto(baseUrl + '/' + hash);
  await page.locator('#loading').waitFor({ state: 'hidden' });
}

async function openWithPilotData(page, mutate) {
  if (page.url().startsWith(baseUrl)) await page.goto('about:blank');
  await page.route(baseUrl + '/', async route => {
    const response = await route.fetch();
    const html = (await response.text()).replace(
      /(<script type="application\/json" id="metro-destination-data">)([\s\S]*?)(<\/script>)/,
      (_, openTag, data, closeTag) => openTag + JSON.stringify(mutate(JSON.parse(data))) + closeTag
    );
    await route.fulfill({ response, body: html });
  }, { times: 1 });
  await open(page);
}

async function search(page, text) {
  const input = page.locator('#projectSearch');
  await input.fill(text);
  return page.getByRole('option').allTextContents();
}

test('common route queries prioritize Metro 1, never conflate 1, 10, 12 or 2S', async t => {
  const { page } = await setup(t);
  await open(page);
  for (const query of ['Metro 1', 'Tuyến số 1', 'metro số 1', 'Line 1', 'Metro Line 1']) {
    const choices = await search(page, query);
    assert.match(choices[0], /Đang vận hành · H\.1a/, query);
    assert(choices.some(choice => /B\.1 · mục tiêu/.test(choice)), query);
    assert(!choices.some(choice => /H\.(10|12) ·/.test(choice)), query);
  }
  assert.match((await search(page, 'Metro 1 Bình Dương'))[0], /B\.1 · mục tiêu/);
  assert.match((await search(page, 'Metro 1 Bến Thành'))[0], /L101/);
  assert.match((await search(page, 'Metro số 10'))[0], /H\.10 ·/);
  assert.match((await search(page, 'metro số 12'))[0], /H\.12 ·/);
  assert((await search(page, 'Tuyến 2')).some(choice => /H\.2a1 ·/.test(choice)));
  assert.match((await search(page, 'ben thanh'))[0], /Đang vận hành · L101/);
});

test('sourced search aliases find existing records and do not invent a Cần Giờ pin', async t => {
  const { page } = await setup(t);
  await open(page);
  const queries = [
    ['Ga Suối Tiên', 'L114'], ['Ga Văn Thánh', 'L104'], ['Ga Bến xe Suối Tiên', 'L114'],
    ['Opera House', 'L102'], ['Ben Thanh Market', 'L101'], ['Suoi Tien Theme Park', 'L113'],
    ['Sân bay Tân Sơn Nhất', 'H.6a'], ['Sân bay Long Thành', 'TT.LT'],
    ['Bến Thành – Cần Giờ', 'H.12'], ['Bến Thành Cần Giờ', 'H.12'], ['H12', 'H.12'],
    ['Thủ Thiêm – Long Thành', 'TT.LT'], ['cần giờ', 'H.12'],
    ['ST01', null], ['st 08', 'ST08'], ['ST09', 'ST09'],
    ['ST02', 'ST02'], ['st 06', 'ST06'], ['ST07', 'ST07'], ['ST10', 'ST10'],
  ];
  for (const [query, expected] of queries) {
    const result = await search(page, query);
    if (expected) {
      if (query === 'Sân bay Tân Sơn Nhất') {
        assert.match(result[0], /Điểm đến.*Chưa có ga metro đang vận hành phục vụ sân bay/s);
        assert(result.slice(1).some(option => option.includes(expected)), query);
      } else {
        assert(result[0]?.includes(expected), JSON.stringify({ query, expected, result }));
      }
    } else {
      assert(!result.some(item => item.includes('Bến Thành - Tham Lương')), query);
    }
  }
  for (let code = 101; code <= 114; code += 1) {
    assert.match((await search(page, 'L' + code))[0], new RegExp('Đang vận hành · L' + code));
  }
  assert.match((await search(page, 'ga can gio'))[0], /Ga Cần Giờ \(dự kiến\).*Chưa hiển thị vị trí ga/s);
  await page.locator('#projectSearch').press('Enter');
  assert.equal(await page.locator('.leaflet-popup .popup-title').count(), 0);
  assert.equal(await page.locator('.project-item.is-focused').getAttribute('data-project'), 'H.12');
});

test('Bến Thành map hit offers all visible records with operating Metro 1 first, at real coordinates', async t => {
  const { page } = await setup(t);
  const hcmc = '#z=16&lat=10.77071&lng=106.69682&stages=2030&fit=0';
  await open(page, hcmc);
  async function clickStation(lat, lon) {
    const point = await page.evaluate(([lat, lon]) => map.latLngToContainerPoint([lat, lon]), [lat, lon]);
    assert.ok(point.x > 435 && point.y > 30, JSON.stringify(point));
    await page.mouse.click(point.x, point.y);
  }
  await clickStation(10.77071, 106.69682);
  const popup = page.locator('.leaflet-popup');
  await popup.waitFor();
  const rows = popup.locator('.station-choices summary');
  assert.equal(await rows.count(), 3);
  assert.match(await rows.nth(0).textContent(), /Đang vận hành · L101/);
  assert.match(await rows.nth(1).textContent(), /Đang thi công · H\.2a1/);
  assert.match(await rows.nth(2).textContent(), /Đã khởi công · H\.2a2/);
  await rows.first().waitFor({ state: 'visible' });
  await rows.first().focus();
  await page.keyboard.press('Enter');
  await popup.getByText('Dự kiến kết nối tuyến Bến Thành–Cần Giờ tại Bến Thành.', { exact: false }).waitFor();
  assert.equal(await popup.locator('.station-choices details[open]').count(), 1);
  assert(await rows.first().evaluate(row => row === document.activeElement), 'Updating popup bounds must preserve the active disclosure');

  await page.keyboard.press('Escape');
  await popup.waitFor({ state: 'detached' }); // Leaflet may retain the closing node through its fade.
  for (const code of ['H.2a1', 'H.2a2']) {
    await page.locator(`.project-item[data-project="${code}"] .project-checkbox`).uncheck();
  }
  await clickStation(10.77071, 106.69682);
  await popup.waitFor();
  assert.equal(await popup.locator('.station-choices').count(), 0);
  assert.match(await popup.textContent(), /H\.1a.*Đang vận hành/s);
});

test('Bà Quẹo and four additional project aliases show careful source attribution', async t => {
  const { page } = await setup(t);
  await open(page);
  for (const [code, station] of [['ST02', 'Tao Đàn'], ['ST06', 'Phạm Văn Hai'], ['ST07', 'Bảy Hiền'], ['ST10', 'Phạm Văn Bạch'], ['ST09', 'Bà Quẹo']]) {
    await search(page, code);
    await page.locator('#projectSearch').press('Enter');
    const popup = page.locator('.leaflet-popup').filter({ has: page.locator('.popup-title', { hasText: station }) });
    await popup.waitFor();
    assert((await popup.locator('.popup-title').textContent()).includes(station));
    assert.match(await popup.textContent(), new RegExp('Mã trong hồ sơ dự án' + code));
    await popup.getByRole('link', { name: 'Nguồn mã dự án' }).waitFor();
    if (code === 'ST09') assert.match(await popup.textContent(), /Dự kiến kết nối Metro số 6 tại Bà Quẹo/);
    await page.waitForFunction(() => document.activeElement.matches('.leaflet-popup .popup-title'));
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'detached' });
  }
});

for (const mobile of [false, true]) {
  test(`route selection preserves meaningful keyboard focus on ${mobile ? 'mobile' : 'desktop'}`, async t => {
    const { page } = await setup(t, { mobile });
    await open(page);
    await page.keyboard.press('/');
    await search(page, 'Metro số 12');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.project-item.is-focused').getAttribute('data-project'), 'H.12');
    assert.equal(await page.evaluate(() => document.activeElement.id), mobile ? 'panelToggle' : 'projectSearch');
  });
}

test('combobox keeps focus and only scrolls the result list; Tab exits its options', async t => {
  const { page } = await setup(t, { mobile: true, viewport: { width: 320, height: 568 } });
  await open(page);
  await page.keyboard.press('/');
  const input = page.locator('#projectSearch');
  await search(page, 'ben thanh');
  // Measure movement from arrow navigation, not the drawer's opening transition.
  await input.evaluate(async (field) => {
    const drawer = field.closest('.sidebar');
    drawer.getBoundingClientRect();
    await Promise.allSettled(drawer.getAnimations().map(animation => animation.finished));
  });
  const y = (await input.boundingBox()).y;
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
  assert.equal(await input.getAttribute('aria-activedescendant'), 'search-result-5');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'projectSearch');
  assert.equal((await input.boundingBox()).y, y);
  const options = page.getByRole('option');
  assert.equal(await options.count(), 7); // Six rail results plus the explicitly labelled Chợ Bến Thành.
  assert.equal(await options.filter({ hasText: /Chợ Bến Thành.*Điểm đến/ }).count(), 1);
  assert(await page.getByRole('option').evaluateAll(options => options.every(option => option.tabIndex === -1)));
  await page.keyboard.press('Tab');
  assert(await page.evaluate(() => document.activeElement.getAttribute('role') !== 'option'));
  assert.equal(await input.getAttribute('aria-expanded'), 'false');
});

test('keyboard disclosure reads Metro 1 stops and distinguishes progress links from geometry sources', async t => {
  const { page } = await setup(t);
  await open(page);
  for (const [code, progressLabel, domain] of [
    ['H.6a', 'HĐND TP.HCM', 'hdnd.hochiminhcity.gov.vn'], ['H.12', 'Tuổi Trẻ', 'tuoitre.vn'], ['TT.LT', 'Dân trí', 'dantri.com.vn'],
  ]) {
    const route = page.locator(`.project-item[data-project="${code}"]`);
    await route.locator('.project-details > summary').press('Enter');
    const details = route.locator('.project-details[open] .project-details__body');
    assert.match(await details.textContent(), /Nguồn hình học/);
    assert(await details.getByRole('link', { name: progressLabel }).isVisible());
    assert.equal(new URL(await details.getByRole('link', { name: progressLabel }).getAttribute('href')).hostname, domain);
  }
  const route = page.locator('.project-item[data-project="H.1a"]');
  await route.locator('.project-details > summary').press('Enter');
  await route.locator('.metro-1-stops > summary').press('Enter');
  const stops = route.locator('.metro-1-stops ol li');
  assert.equal(await stops.count(), 14);
  assert.match(await stops.first().textContent(), /Bến Thành L101/);
  assert.match(await stops.last().textContent(), /Bến xe Suối Tiên L114/);
  assert.equal(await route.getByRole('link', { name: /thông tin ga tại HURC/ }).getAttribute('href'), 'https://hurc.metrohcm.ttgt.vn/');
});

test('hiding stations during a moving search result cancels its pending popup', async t => {
  const { page } = await setup(t, { reducedMotion: 'no-preference' });
  await open(page, '#z=15&lat=10.78001&lng=106.70200&stages=2030&fit=0');
  await search(page, 'ba son');
  // Reproduce rapid pan + change in the same turn; verify the actual animation
  // was active, so the no-popup check cannot pass on an idle map.
  const panning = await page.evaluate(() => {
    const field = document.getElementById('projectSearch');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    const moving = Boolean(map._panAnim?._inProgress);
    document.getElementById('stationToggle').click();
    return moving;
  });
  assert(panning, 'Fixture must exercise a live Leaflet pan');
  await page.waitForFunction(() => !map._panAnim?._inProgress);
  assert.equal(await page.locator('.leaflet-popup').count(), 0);
  assert.equal(await page.locator('#stationToggle').isChecked(), false);
});

async function mapProfile(page) {
  return page.evaluate(() => {
    const center = map.getCenter();
    const hash = new URLSearchParams(location.hash.slice(1));
    hash.delete('q'); // Typing already uses the original map search-query hash key.
    hash.delete('detail'); // Selected destination is explicitly shareable; compare only map state here.
    return { center: [center.lat, center.lng, map.getZoom()], mode: state.mode,
      stages: state.stages, projects: state.projects, stationToggle: state.showStations,
      focus: state.focusProject, hash: hash.toString() };
  });
}

const cardFor = page => page.locator('#destinationCard');

test('destination answer is explicit, sourced, and opens without a map or network action', async t => {
  const { page } = await setup(t);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page);
  const input = page.locator('#projectSearch');
  const options = await search(page, 'cho ben thanh');
  assert.match(options[0], /Chợ Bến Thành.*Điểm đến.*L101/s);
  const before = await mapProfile(page);
  const requests = [];
  page.on('request', request => requests.push(request.resourceType()));
  await input.press('Enter');
  const card = cardFor(page);
  await card.waitFor();
  assert.match(await card.innerText(), /Xuống ga Bến Thành.*Lối 3 · đường Phan Chu Trinh/s);
  assert.equal(await card.getByRole('link').count(), 1);
  assert.match(await card.getByRole('link').getAttribute('href'), /^https:\/\/hurc\./);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'destinationTitle');
  assert.equal(await card.evaluate(el => el.parentElement.firstElementChild === el), true);
  assert.deepEqual(await mapProfile(page), before);
  assert(!requests.some(type => ['fetch', 'xhr', 'script', 'stylesheet'].includes(type)));
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'hidden' });
  assert(await input.evaluate(el => el === document.activeElement));
  assert.deepEqual(errors, []);
});

test('bare Suoi Tien never defaults; arrows explicitly select either park guidance or L114', async t => {
  const { page } = await setup(t);
  await open(page);
  const input = page.locator('#projectSearch');
  const options = await search(page, 'Suối Tiên');
  assert(options.length > 2);
  for (const token of ['L113', 'H.1a', 'B.1']) {
    assert(options.slice(2).some(choice => choice.includes(token)), token + ' baseline result preserved');
  }
  assert.equal(options.filter(choice => /L114/.test(choice)).length, 1);
  assert.match(options[0], /Khu du lịch Suối Tiên.*Ga Đại học Quốc gia.*L113/s);
  assert.match(options[1], /Ga Suối Tiên.*Đang vận hành · L114/s);
  assert.equal(await input.getAttribute('aria-activedescendant'), null);
  assert(await page.getByRole('option').evaluateAll(items => items.every(x => x.getAttribute('aria-selected') === 'false')));
  const before = await mapProfile(page);
  await input.press('Enter');
  assert(!(await cardFor(page).isVisible()));
  assert.equal(await page.locator('.leaflet-popup').count(), 0);
  assert.deepEqual(await mapProfile(page), before);

  await input.press('ArrowDown');
  assert.equal(await input.getAttribute('aria-activedescendant'), 'search-result-0');
  await input.press('Enter');
  await cardFor(page).waitFor();
  assert.match(await cardFor(page).innerText(), /Xuống ga Đại học Quốc gia/);
  assert.deepEqual(await mapProfile(page), before);
  await cardFor(page).getByRole('button', { name: 'Đóng thẻ điểm đến' }).click();
  assert(await input.evaluate(el => el === document.activeElement));
  assert.equal(await input.getAttribute('aria-activedescendant'), null);

  await input.press('ArrowUp');
  assert.equal(await input.getAttribute('aria-activedescendant'), 'search-result-' + (options.length - 1));
  await input.press('ArrowDown');
  await input.press('ArrowDown');
  assert.equal(await input.getAttribute('aria-activedescendant'), 'search-result-1');
  await input.press('Enter');
  const popup = page.locator('.leaflet-popup');
  await popup.waitFor();
  assert.match(await popup.innerText(), /L114/);
  assert(!(await cardFor(page).isVisible()));
  for (const [query, code] of [['Ga Suối Tiên','L114'], ['L113','L113'], ['Ga Bến Thành','L101']]) {
    const direct = await search(page, query);
    assert.match(direct[0], new RegExp('Đang vận hành · ' + code));
    assert(!direct[0].includes('Điểm đến'));
  }
});

test('incomplete optional pilot cards fail soft while good cards and ordinary search remain available', async t => {
  const { page } = await setup(t);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const invalid = [
    { aliases: null },
    { label: "  " },
    { stationLabel: 101 },
    { checkedAt: "2026-02-31" },
    { body: null },
    { sources: [{ label: "Bad source", url: "http://example.invalid" }] },
    { sources: [{ label: "Bad source", url: "https://[" }] },
    { sourceUrl: "https://example.invalid" },
  ];
  for (const patch of invalid) {
    await openWithPilotData(page, pilot => {
      Object.assign(pilot.cards[0], patch);
      pilot.ambiguousQueries = [null, {}, "  Suối  Tiên  ", " "];
      pilot.cards[1].aliases.push(null, {}, "  KDL  Suối Tiên ");
      return pilot;
    });
    assert.match((await search(page, 'Metro 1'))[0], /Đang vận hành · H\.1a/);
    assert.match((await search(page, 'L101'))[0], /Đang vận hành · L101/);
    assert(!(await search(page, 'Cho Ben Thanh')).some(choice => choice.includes('Điểm đến')));
    assert.match((await search(page, 'KDL Suối Tiên'))[0], /Điểm đến.*L113/s);
    const ambiguous = await search(page, 'Suối Tiên');
    assert.match(ambiguous[0], /Khu du lịch Suối Tiên/);
    assert.equal(await page.locator('#projectSearch').getAttribute('aria-activedescendant'), null);
  }
  assert.deepEqual(errors, []);
});

test('ambiguity appends the complete ordinary result list without duplicate terminal', async t => {
  const { page } = await setup(t);
  await openWithPilotData(page, () => ({ cards: null, ambiguousQueries: [null] }));
  const ordinary = await search(page, 'Suối Tiên');
  assert(ordinary.some(choice => choice.includes('L114')));
  await open(page);
  const choices = await search(page, 'Suối Tiên');
  assert.deepEqual(choices.slice(2), ordinary.filter(choice => !choice.includes('L114')));
  await openWithPilotData(page, pilot => ({ cards: pilot.cards, ambiguousQueries: null }));
  assert.deepEqual(await search(page, 'Suối Tiên'), ordinary);
  assert.match((await search(page, 'Cho Ben Thanh'))[0], /Điểm đến.*L101/s);
});

test('mobile in-service search keeps planned lines out and Suối Tiên Metro 1 available', async t => {
  const {page} = await setup(t, {mobile:true, touch:true});
  await open(page, '#base=none');
  await page.locator('#panelToggle').tap();
  await page.locator('#serviceMode').tap();
  const options = await search(page, 'suoi tien');
  assert(options.some(option => /L114/.test(option)));
  assert(!options.some(option => /B\.1 · mục tiêu/.test(option)), options.join('\n'));
  assert.equal(await page.locator('#projectSearch').getAttribute('aria-activedescendant'), null);
  await page.getByRole('option').filter({hasText:'L114'}).tap();
  await page.locator('.leaflet-popup .popup-title').waitFor();
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('mode') === 'service');
  assert.equal(await page.locator('#serviceMode').getAttribute('aria-pressed'), 'true');
  await page.locator('#panelToggle').tap();
  await page.locator('#planningMode').tap();
  assert((await search(page, 'Metro 1 Bình Dương')).some(option => /B\.1 · mục tiêu/.test(option)));
  await page.getByRole('option').filter({hasText:'B.1 · mục tiêu'}).tap();
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('focus') === 'B.1');
});

test('desktop English service search excludes an exact planned station without changing shared scope', async t => {
  const {page} = await setup(t);
  await open(page, '#base=none&mode=service&lang=en');
  const input = page.locator('#projectSearch');
  assert.deepEqual(await search(page, 'ST07'), []);
  await page.getByText('No results. Choose a planning year (2030, 2035 or 2045) to search future routes, or open Places to find metro near where you’re going.', {exact:true}).first().waitFor();
  await input.press('Enter');
  assert.equal(await page.locator('#serviceMode').getAttribute('aria-pressed'), 'true');
  assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('mode'), 'service');
  await page.locator('#planningMode').press('Enter');
  await input.focus();
  assert((await page.getByRole('option').allTextContents()).some(option => /ST07/.test(option)));
});

test('airport keeps the planned route separate and clears the card on actual changes', async t => {
  const { page } = await setup(t);
  await open(page);
  await page.locator('#serviceMode').click();
  const input = page.locator('#projectSearch');
  const options = await search(page, 'Sân bay Tân Sơn Nhất');
  assert.match(options[0], /Điểm đến.*Chưa có ga metro đang vận hành phục vụ sân bay/s);
  assert(!options.slice(1).some(x => /H\.6a · mục tiêu 2030/.test(x)));
  // The existing map switch writes its URL on the next animation frame.
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('mode') === 'service');
  const before = await mapProfile(page);
  await input.press('Enter');
  const card = cardFor(page);
  await card.waitFor();
  assert.match(await card.innerText(), /Chưa có ga metro đang vận hành phục vụ sân bay Tân Sơn Nhất/);
  assert.equal(await card.getByRole('button', { name: 'Xem ga' }).count(), 0);
  assert.equal(await card.getByRole('link').count(), 2);
  assert.deepEqual(await mapProfile(page), before);
  await input.focus();
  assert(await card.isVisible(), 'focus alone deliberately does not clear a card');
  await page.locator('#planningMode').click();
  await input.focus();
  await page.getByRole('option', { name: /H\.6a · mục tiêu 2030/ }).click();
  assert(!(await card.isVisible()));
  assert.equal(await page.locator('#planningMode').getAttribute('aria-pressed'), 'true');
  await input.fill('L113');
  assert(!(await card.isVisible()));
  await input.fill('Sân bay Tân Sơn Nhất');
  await input.press('Enter');
  await card.waitFor();
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#resetFilters').click();
  assert(!(await card.isVisible()));
  assert.equal(await input.inputValue(), '');
});

for (const [width, height] of [[320, 568], [568, 320]]) {
  test('touch destination opens a visible drawer card without implicit navigation at ' + width + '×' + height, async t => {
    const { page } = await setup(t, { mobile: true, touch: true, viewport: { width, height } });
    await open(page);
    await page.locator('#panelToggle').tap();
    await search(page, 'Suối Tiên');
    const input = page.locator('#projectSearch');
    assert.equal(await input.getAttribute('aria-activedescendant'), null);
    const two = await page.getByRole('option').evaluateAll(items => items.slice(0, 2).map(el => {
      const r = el.getBoundingClientRect();
      const box = el.parentElement.getBoundingClientRect();
      return { height: r.height, visible: r.top >= box.top && r.bottom <= box.bottom };
    }));
    assert.equal(two.length, 2);
    assert(two.every(x => x.height >= 44 && x.visible));
    const before = await mapProfile(page);
    await page.getByRole('option', { name: /Khu du lịch Suối Tiên/ }).tap();
    const card = cardFor(page);
    await card.waitFor();
    assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'false');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'destinationTitle');
    assert(await card.locator('#destinationHeadline').evaluate(el => {
      const answer = el.getBoundingClientRect(), drawer = el.closest('.sidebar-scroll').getBoundingClientRect();
      return answer.top >= drawer.top && answer.bottom <= drawer.bottom;
    }), 'the primary answer is visible immediately');
    assert.deepEqual(await mapProfile(page), before);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await card.locator('button').evaluateAll(buttons => buttons.filter(b => !b.hidden).every(b => {
      const box = b.getBoundingClientRect();
      return box.width >= 44 && box.height >= 44;
    })));
    await card.getByRole('button', { name: 'Xem ga' }).tap();
    const popup = page.locator('.leaflet-popup');
    await popup.waitFor();
    assert.match(await popup.innerText(), /Đại học Quốc gia.*L113/s);
    assert(!(await card.isVisible()));
  });
}

test('Bến Thành by name opens one grouped popup while an exact code or share still picks only L101', async t => {
  const { page } = await setup(t);
  const input = page.locator('#projectSearch');
  const options = () => page.getByRole('option').filter({ has: page.getByText('Ga Bến Thành', { exact: true }) });
  const popup = page.locator('.leaflet-popup');
  await open(page, '#z=12&lat=10.775&lng=106.703&stages=2030&fit=0&base=none&q=Ga+B%E1%BA%BFn+Th%C3%A0nh');
  assert.equal(await popup.count(), 0, 'legacy q-only link still does not select a result');
  await search(page, 'Ga Bến Thành');
  assert.equal(await options().count(), 1);
  assert.match(await options().first().innerText(), /L101 · 3 đoạn tuyến tại cùng điểm hiển thị/);
  await input.press('Enter');
  await popup.locator('.station-choices').waitFor();
  await page.waitForFunction(() => document.activeElement?.classList.contains('popup-title'));
  assert.equal(await popup.locator('details').count(), 3);
  assert.match(await popup.innerText(), /không xác nhận kết nối giữa các ga/);
  assert.match(await popup.locator('summary').first().innerText(), /Đang vận hành · L101/);
  assert.equal(new URL(page.url()).hash.includes('detail='), false);
  await popup.locator('.leaflet-popup-close-button').click();
  await popup.locator('.station-choices').waitFor({ state: 'detached' });
  await search(page, 'L101');
  await input.press('Enter');
  await popup.getByRole('button', { name: 'Chia sẻ ga' }).waitFor();
  assert.equal(await popup.locator('.station-choices').count(), 0);
  await open(page, '#z=12&lat=10.775&lng=106.703&stages=2030&fit=0&base=none&detail=station%3AH.1a%3AL101');
  await popup.getByRole('button', { name: 'Chia sẻ ga' }).waitFor();
  assert.equal(await popup.locator('.station-choices').count(), 0);
  await search(page, 'Ga Thủ Thiêm');
  assert.equal(await page.getByRole('option').filter({has: page.getByText('Ga Thủ Thiêm', {exact:true})}).count(), 2,
    'two distinct displayed coordinates are not merged by name');
});

test('touch opens only the visible Bến Thành group without re-enabling a hidden line', async t => {
  const { page } = await setup(t, { touch: true, mobile: true });
  const popup = page.locator('.leaflet-popup');
  const hash = '#z=12&lat=10.775&lng=106.703&stages=2030&hide=H.2a2&fit=0&base=none';
  await open(page, hash);
  await page.locator('#panelToggle').tap();
  await search(page, 'Ga Bến Thành');
  const option = page.getByRole('option').filter({has: page.getByText('Ga Bến Thành', {exact:true})});
  assert.equal(await option.count(), 1);
  assert.match(await option.innerText(), /2 đoạn tuyến tại cùng điểm hiển thị/);
  await option.tap();
  await popup.locator('.station-choices').waitFor();
  assert.equal(await popup.locator('details').count(), 2);
  assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'true');
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('z') === '15');
  assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('hide'), 'H.2a2');
  await open(page, '#z=12&lat=10.775&lng=106.703&stages=2030&mode=service&fit=0&base=none');
  await page.locator('#panelToggle').tap();
  await search(page, 'Ga Bến Thành');
  assert.equal(await option.count(), 1);
  await option.tap();
  await popup.getByRole('button', { name: 'Chia sẻ ga' }).waitFor();
  assert.equal(await popup.locator('.station-choices').count(), 0);
  assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('mode'), 'service');
});

const benthanhView = '#z=15&lat=10.77071&lng=106.68951&stages=2030&fit=0';
const benthanhPlannedSource = 'https://tphcm.chinhphu.vn/thong-nhat-lam-tuyen-metro-so-2-bang-von-ngan-sach-thanh-pho-101241126110803596.htm';
const interchangeRings = page => page.evaluate(() => stationLayer.getLayers()
  .filter(layer => layer.options.className === 'planned-interchange-ring' && map.hasLayer(layer))
  .map(layer => ({
    coordinates: [layer.getLatLng().lat, layer.getLatLng().lng],
    interactive: layer.options.interactive,
    fill: layer.options.fill,
    paintedOuterRadius: layer.getRadius(),
  })));

async function assertBenthanhPlannedPopup(page) {
  const note = page.locator('.leaflet-popup [data-planned-interchange-note]');
  await note.waitFor();
  assert.equal(await note.count(), 1);
  assert.match(await note.innerText(), /Trung chuyển dự kiến.*Bến Thành–Tham Lương.*chưa thể đổi tàu/s);
  assert(!/Thủ Thiêm|phút|đi bộ/.test(await note.innerText()));
  assert.equal(await note.getByRole('link', { name: 'Nguồn kế hoạch' }).getAttribute('href'), benthanhPlannedSource);
}

test('one sourced Bến Thành double ring draws without intercepting the original Canvas station click', async t => {
  const { page } = await setup(t);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page, benthanhView);
  const legend = page.locator('#plannedInterchangeLegend');
  await legend.waitFor();
  assert.match(await legend.innerText(), /Trung chuyển dự kiến · chưa thể đổi tàu/);
  assert.deepEqual(await interchangeRings(page), [{
    coordinates: [10.77071, 106.69682], interactive: false, fill: false, paintedOuterRadius: 9.5,
  }]);
  const swatch = legend.locator('.planned-interchange-swatch');
  assert.equal(await swatch.evaluate(el => getComputedStyle(el).borderTopStyle), 'double');
  // Inspect the original real canvas marker click, not a synthetic popup open.
  const { x, y } = await page.evaluate(() => {
    const point = map.latLngToContainerPoint([10.77071, 106.69682]);
    const { left, top } = map.getContainer().getBoundingClientRect();
    return { x: point.x + left, y: point.y + top };
  });
  await page.mouse.click(x, y);
  await assertBenthanhPlannedPopup(page);
  assert.equal(await page.locator('.leaflet-popup .station-choices details').count(), 3);
  assert.deepEqual(errors, []);
});

test('Bến Thành ring and interpretation respect semantic eligibility, filters, and zoom', async t => {
  const { page } = await setup(t);
  const legend = page.locator('#plannedInterchangeLegend');
  for (const hash of [
    benthanhView + '&mode=service',
    benthanhView + '&hide=H.1a',
    benthanhView + '&hide=H.2a1', // H.2a2 is still visible at Bến Thành but is not evidence
    benthanhView + '&stations=0',
    benthanhView.replace('stages=2030', 'stages=2035'),
  ]) {
    await open(page, hash);
    assert.equal(await legend.isVisible(), false, hash);
    assert.deepEqual(await interchangeRings(page), [], hash);
    await search(page, 'L101');
    assert.equal(await page.locator('[data-planned-interchange-result]:visible').count(), 0, hash);
  }
  await open(page, benthanhView + '&hide=H.2a2');
  await legend.waitFor();
  assert.equal((await interchangeRings(page)).length, 1);
  await openDisclosure(page, '#advancedFilters');
  await page.locator('#stationToggle').uncheck();
  assert.equal(await legend.isVisible(), false);
  assert.deepEqual(await interchangeRings(page), []);
  await openDisclosure(page, '#advancedFilters');
  await page.locator('#stationToggle').check();
  await legend.waitFor();
  assert.equal((await interchangeRings(page)).length, 1);
  await open(page, benthanhView.replace('z=15', 'z=10') + '&detail=station%3AH.1a%3AL101');
  await page.locator('.leaflet-popup').waitFor();
  assert.equal(await legend.isVisible(), false);
  assert.deepEqual(await interchangeRings(page), []);
  await assertBenthanhPlannedPopup(page);
  await page.locator('.leaflet-control-zoom-in').click();
  await legend.waitFor();
  assert.equal((await interchangeRings(page)).length, 1);
});

test('keyboard and touch expose the planned Bến Thành note without changing exact or other station identities', async t => {
  const desktop = await setup(t, { viewport: { width: 768, height: 1024 } });
  await open(desktop.page, benthanhView);
  await search(desktop.page, 'L101');
  const result = desktop.page.getByRole('option', { name: /L101.*Trung chuyển dự kiến/s }).first();
  assert(await result.isVisible());
  await desktop.page.locator('#projectSearch').press('Enter');
  await assertBenthanhPlannedPopup(desktop.page);
  assert.equal(await desktop.page.locator('.leaflet-popup .station-choices').count(), 0);
  assert.match(await desktop.page.locator('.leaflet-popup').innerText(), /L101/);
  const phone = await setup(t, { touch: true, mobile: true });
  await open(phone.page);
  await phone.page.locator('#panelToggle').tap();
  await search(phone.page, 'Ga Bến Thành');
  const combined = phone.page.getByRole('option', { name: /Ga Bến Thành.*Trung chuyển dự kiến/s });
  assert.equal(await combined.count(), 1);
  await combined.tap();
  await assertBenthanhPlannedPopup(phone.page);
  assert.equal(await phone.page.locator('.leaflet-popup .station-choices details').count(), 3);
  await open(desktop.page, benthanhView);
  const tt = await search(desktop.page, 'Ga Thủ Thiêm');
  assert.equal(tt.filter(x => /Ga Thủ Thiêm/.test(x)).length, 2);
  assert(tt.every(x => !x.includes('Trung chuyển dự kiến')));
});

for (const viewport of [{width: 1440, height: 900}, {width: 390, height: 844}]) {
  test(`Bến Thành results and consolidated controls are usable at ${viewport.width}×${viewport.height}`, async t => {
    const touch = viewport.width <= 760;
    const {page} = await setup(t, {viewport, touch});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await open(page, '#base=none');
    const outsideSheet = await page.locator('.map-control-row').evaluate(el =>
      Array.from(el.querySelectorAll('button, summary')).filter(node =>
        node.getClientRects().length && getComputedStyle(node).visibility === 'visible').map(node => node.id));
    assert.deepEqual(outsideSheet, ['fitAllNetwork', 'basemapToggle']);
    assert.equal(await page.locator('#line1GuideOpen').evaluate(el => Boolean(el.closest('#sidebar'))), true);
    if (touch) await page.locator('#panelToggle').tap();
    const input = page.locator('#projectSearch');
    await input.fill('ben thanh');
    const results = page.locator('#searchResults [role=option]');
    assert.equal(await results.count(), 7);
    assert(await results.evaluateAll(items => items.slice(0, 5).every(el => {
      const b = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    })));
    await results.first().click();
    await page.locator('.leaflet-popup .popup-title').getByText('Ga Bến Thành', {exact:true}).waitFor();
    await page.locator('.leaflet-popup-close-button').click();
    if (touch) await page.locator('#panelToggle').tap();
    await page.locator('#line1GuideOpen').click();
    await page.locator('#line1Guide').waitFor();
    await page.locator('#line1GuideClose').click();
    await page.locator('#serviceMode').click();
    await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('mode') === 'service');
    assert.equal(await page.locator('#advancedFilters').evaluate(el => el.open), false);
    await openDisclosure(page, '#advancedFilters');
    await page.locator('#fitToggle').uncheck();
    assert.equal(await page.locator('#advancedFilterCount').innerText(), '1');
    const opener = page.locator('#advancedFilters > summary');
    await page.locator('#fitToggle').press('Escape');
    assert.equal(await opener.evaluate(el => el === document.activeElement), true);
    assert.equal(await page.locator('#advancedFilters').evaluate(el => el.open), false);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
  });
}
