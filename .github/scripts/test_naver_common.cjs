const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const configSource = fs.readFileSync('assets/analytics-config.js', 'utf8');
const trackerSource = fs.readFileSync('assets/conversion-tracker.min.js', 'utf8');
const configuredKey = (configSource.match(/naverAccountKey:\s*"([^"]*)"/) || [])[1];
assert.match(configuredKey || '', /^s_[a-z0-9]+$/, 'woongbts.kr Naver common key is configured');
assert.notEqual(configuredKey, 's_20e798684471', 'old github.io common key must not be used on woongbts.kr');

function setup({host = 'woongbts.kr', key = configuredKey, events = {}, owner = false, preloaded = false, sourceConfig = false} = {}) {
  const scripts = [], calls = [], internalEvents = [];
  const storage = {getItem: k => owner && k === 'wb_owner_analytics_excluded_v1' ? '1' : null, setItem(){}};
  const hooks = new Map();
  const ctx = vm.createContext({
    URL, URLSearchParams, innerWidth: 500, navigator: {}, location: new URL('https://' + host + '/'),
    localStorage: storage, sessionStorage: storage, dispatchEvent(){},
    fetch(_url, req){internalEvents.push(JSON.parse(req.body).event); return Promise.resolve();},
    CustomEvent: class {},
    document: {
      readyState: 'complete', documentElement: {clientWidth: 500},
      createElement: () => ({dataset: {}}),
      head: {appendChild: script => scripts.push(script)},
      addEventListener: (type, handler) => hooks.set(type, handler)
    }
  });
  ctx.window = ctx;
  const provideSdk = () => {
    ctx.wcs = {
      inflow: domain => calls.push(['inflow', domain]),
      trans: event => calls.push(['trans', event.type])
    };
    ctx.wcs_do = () => calls.push(['pv']);
  };
  if (preloaded) provideSdk();
  // Exercise configuration before the common initializer runs, with no network.
  const code = sourceConfig ? configSource
    : configSource
      .replace(/naverAccountKey:\s*"[^"]*"/, () => 'naverAccountKey: ' + JSON.stringify(key))
      .replace(/naverConversionEvents:\s*\{[^}]*\}/, () => 'naverConversionEvents: ' + JSON.stringify(events));
  vm.runInContext(code, ctx);
  vm.runInContext(trackerSource, ctx);
  return {
    ctx, scripts, calls, internalEvents,
    repeatConfig(){vm.runInContext(code, ctx);},
    load(){provideSdk(); scripts[0].onload();},
    phone(){
      const a = {getAttribute: () => 'tel:000', closest: () => null};
      hooks.get('click')({target: {closest: selector => selector === 'a' ? a : null}});
    }
  };
}

const live = setup();
assert.equal(live.scripts.length, 1);
assert.equal(live.scripts[0].src, 'https://wcs.naver.net/wcslog.js');
live.phone();
live.load();
assert.equal(live.ctx.wcs_add.wa, configuredKey);
assert.equal(live.ctx.WOONGBI_ANALYTICS.naverCommonKey, undefined);
assert.deepEqual(live.calls, [['inflow', 'woongbts.kr'], ['pv']]);
assert.deepEqual(live.internalEvents, ['phone_click']);
assert.equal(live.scripts[0].dataset.wbNaverCommon, 'initialized');
live.repeatConfig();
live.load();
assert.equal(live.scripts.length, 1);
assert.equal(live.calls.length, 2);

// The shipped config maps only the completed application events to Naver's reportable lead conversion.
const realEvents = setup({sourceConfig: true});
assert.equal(realEvents.ctx.WOONGBI_ANALYTICS.naverAccountKey, configuredKey);
assert.deepEqual({...realEvents.ctx.WOONGBI_ANALYTICS.naverConversionEvents}, {store_apply_success: 'lead', rental_apply_success: 'lead'});
realEvents.ctx.woongbiTrackConversion('store_apply_success', {category: 'mobile'});
realEvents.ctx.woongbiTrackConversion('rental_apply_success');
realEvents.ctx.woongbiTrackConversion('phone_click');
realEvents.load();
assert.deepEqual(realEvents.calls, [['inflow', 'woongbts.kr'], ['pv'], ['trans', 'lead'], ['trans', 'lead']]);

const keyOnly = setup({key: 'mock-key'});
keyOnly.phone();
keyOnly.load();
keyOnly.phone();
assert.equal(keyOnly.ctx.wcs_add.wa, 'mock-key');
assert.equal(keyOnly.scripts.length, 1);
assert.deepEqual(keyOnly.calls, live.calls);
assert.equal(keyOnly.ctx.WOONGBI_ANALYTICS.naverCommonKey, undefined);

const options = {key: 'mock-key', events: {phone_click: 'call'}};
const configured = setup(options);
configured.phone();
configured.ctx.woongbiTrackConversion('booking_click');
configured.load();
configured.phone();
assert.equal(configured.scripts.length, 1);
assert.deepEqual(configured.calls, [...live.calls, ['trans', 'call'], ['trans', 'call']]);

const preloaded = setup({...options, preloaded: true});
assert.equal(preloaded.scripts.length, 0);
preloaded.phone();
assert.deepEqual(preloaded.calls, [...live.calls, ['trans', 'call']]);

for (const excluded of [{host: 'localhost'}, {host: 'woongbi-crm.woongbts.workers.dev'}, {owner: true}]) {
  const skipped = setup({...options, ...excluded});
  skipped.phone();
  assert.equal(skipped.scripts.length, 0);
  assert.equal(skipped.calls.length, 0);
}
const failed = setup(options);
failed.phone();
failed.scripts[0].onerror();
failed.phone();
assert.equal(failed.scripts[0].dataset.wbNaverCommon, 'load-failed');
assert.deepEqual(failed.calls, []);

for (const file of ['index.html', 'rates.html', 'links.html', 'manduk-mobile.html', 'privacy.html', '404.html']) {
  const html = fs.readFileSync(file, 'utf8');
  assert.equal((html.match(/src="\/assets\/analytics-config\.js/g) || []).length, 1, file);
}
console.log('Naver: single common pageview, key-only safety, explicit events, independent site events, and failures passed');
