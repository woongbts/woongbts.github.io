const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync('assets/site-analytics.min.js', 'utf8');
function source(search, referrer, previous, host = 'woongbts.kr') {
  const saved = new Map(previous ? [['wb_site_source_v1', previous]] : []);
  let sent;
  const window = {WOONGBI_ANALYTICS:{siteAnalyticsEndpoint:'https://example.test/events'}};
  vm.runInNewContext(code, {window,location:{hostname:host,pathname:'/',search},navigator:{},URL,URLSearchParams,crypto:{randomUUID:()=> 'test-session'},sessionStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},document:{referrer,documentElement:{clientWidth:390},visibilityState:'visible'},innerWidth:390,fetch:(_url,args)=>{sent=JSON.parse(args.body);return Promise.resolve();}});
  return {sent,saved};
}
for (const channel of ['naver-place','naver-blog','daangn','kakao-channel','kakao-map','google-business','threads','instagram']) {
  const result=source('?utm_source='+channel, '', 'direct');
  assert.equal(result.sent.source,channel);
  assert.equal(source('', 'https://woongbts.kr/', result.saved.get('wb_site_source_v1')).sent.source,channel);
}
assert.equal(source('?utm_source=private-arbitrary-value','https://search.naver.com/',null).sent.source,'search.naver.com');
assert.equal(source('', '', null).sent.source,'direct');
const google=source('', 'https://www.google.com/', null);
assert.equal(google.sent.source,'google-search');
const hwamyeong=source('?tab=internet&src=seo-hwamyeong&utm_campaign=hwamyeong-tv','https://woongbts.kr/hwamyeong-internet.html',google.saved.get('wb_site_source_v1'));
assert.equal(hwamyeong.sent.source,'google-search','Internal regional link must keep the traffic channel');
assert.equal(hwamyeong.sent.campaign,'hwamyeong-tv','Keep the clicked regional campaign as a separate field');
const naver=source('?src=seo-deokcheon','https://m.search.naver.com/',null);
assert.equal(naver.sent.source,'m.search.naver.com');
assert.equal(naver.sent.campaign,'seo-deokcheon');
assert.equal(source('?src=seo-deokcheon','https://woongbts.kr/', 'naver-place').sent.source,'naver-place');
assert.equal(source('?src=seo-deokcheon','https://woongbts.kr/', 'seo-hwamyeong').sent.source,'other','Do not assign stale internal tags to a search engine');
assert.equal(source('?src=seo-deokcheon&utm_source=google','', 'naver-place').sent.source,'google-search');
// The public site only measures its production domain; previews and old hosts stay silent.
assert.equal(source('?utm_source=naver-place','',null,'woongbts.github.io').sent,undefined,'non-production host must not send analytics');
console.log('Platform source tagging and session continuity passed.');
