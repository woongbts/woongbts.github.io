'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync('assets/support-notice.js','utf8');
const home=fs.readFileSync('index.html','utf8');
const noticeCss=fs.readFileSync('assets/support-notice.css','utf8');
const published=JSON.parse(fs.readFileSync('data/support-notice.json','utf8'));

// The home notice is an inline banner inside #support-notice-home with its own stylesheet.
assert.ok(noticeCss.includes('#support-notice-home[hidden]{display:none}'),'inline notice mount must stay hidden until verified changes load');
assert.ok(noticeCss.includes('.support-notice-calculator'),'inline notice keeps a calculator link style');
const cssVersion=home.match(/\/assets\/support-notice\.css\?v=(\d{8}[-\w]*)/);
const jsVersion=home.match(/\/assets\/support-notice\.js\?v=(\d{8}[-\w]*)/);
assert.ok(cssVersion,'index.html must load the support notice stylesheet');
assert.ok(jsVersion,'index.html must load the support notice script');
assert.equal(cssVersion[1],jsVersion[1],'support notice css and js cache keys move together');
assert.ok(Number(cssVersion[1].slice(0,8))>=20261205,'support notice cache key must follow the banner rewrite');
new vm.Script(source,{filename:'assets/support-notice.js'});
assert.match(source,/support-notice-summary-device/,'summary groups keep the handset heading');
assert.match(source,/todayUtc - noticeUtc > 7 \* 86400000/,'stale notices stay suppressed after seven days');
assert.match(source,/notice_total_count/,'footnote keeps reporting the verified change count');

// Published data must keep the shape the banner accepts, whatever the daily refresh finds.
assert.equal(published.version,1,'support notice data version');
assert.match(String(published.date),/^\d{4}-\d{2}-\d{2}$/,'support notice date is an ISO day');
assert.ok(Array.isArray(published.changes),'support notice changes is a list');
for(const row of published.changes) assert.ok(['SKT','KT','LGU+'].includes(row.carrier),'unexpected carrier in support notice data: '+row.carrier);

const TODAY='2026-12-05';
function fakeElement(tag){
  return {tag,children:[],style:{},textContent:'',className:'',href:'',attrs:{},
    append(...items){this.children.push(...items)},
    setAttribute(name,value){this.attrs[name]=value},
  };
}
// The page swallows fetch/render errors on purpose; surface them here so a broken banner
// fails with its real cause instead of an empty mount.
const guardedSource=source.replace('.catch(() => { /* An unavailable notice must not block the store website. */ });','.catch(error => { globalThis.__noticeError = error; });');
assert.notEqual(guardedSource,source,'support notice failure hook must stay instrumentable');
async function render(data){
  const mount=fakeElement('div');
  mount.hidden=true;
  const document={
    getElementById:id=>id==='support-notice-home'?mount:null,
    createElement:tag=>fakeElement(tag),
  };
  const environment={
    document,
    window:{},
    location:{origin:'https://woongbts.kr'},
    // A bare vm context has the ECMAScript builtins but no web URL implementation.
    URL,
    // Freeze the calendar day so a real refresh date cannot flip these cases.
    Intl:{DateTimeFormat:class{format(){return TODAY}}},
    fetch:()=>Promise.resolve({ok:true,json:()=>Promise.resolve(data)}),
  };
  vm.runInNewContext(guardedSource,environment,{timeout:4000});
  await new Promise(resolve=>setImmediate(resolve));
  if(environment.__noticeError) throw new Error('support notice render failed for '+data.id+': '+environment.__noticeError.message);
  return mount;
}
const fixtureChanges=[
  {carrier:'SKT',device_id:'SM-A185N',device:'갤럭시 A18 LTE',plan_id:'PL-1',plan:'5G 슬림',monthly_fee:45000,join:'기기변경',before:300000,after:250000},
  {carrier:'SKT',device_id:'SM-A185N',device:'갤럭시 A18 LTE',plan_id:'PL-2',plan:'5G 스탠다드',monthly_fee:55000,join:'번호이동',before:310000,after:255000},
  {carrier:'LGU+',device_id:'LG-XD-2838',device:'갤럭시 A17 키즈폰 무너2',plan_id:'LG-XP-3045',plan:'데이터플랜150GB',monthly_fee:75000,join:'신규가입',before:265000,after:0},
  {carrier:'KT',device_id:'SM-S942N',device:'아이폰 17',plan_id:'PL-3',plan:'5G 세이브',monthly_fee:39000,join:'신규가입',before:null,after:520000},
];
const money=value=>Number(value).toLocaleString('ko-KR')+'원';
(async()=>{
  const stale=await render({version:1,id:'previous-month',date:'2026-11-21',changes:fixtureChanges});
  assert.equal(stale.children.length,0,'a notice older than seven days must not show to visitors');
  assert.equal(stale.hidden,true,'a stale notice must leave the home banner hidden');

  const early=await render({version:1,id:'scheduled',date:'2026-12-06',changes:fixtureChanges});
  assert.equal(early.children.length,0,'a notice dated after today must not show yet');

  const unsupported=await render({version:2,id:'future-format',date:TODAY,changes:fixtureChanges});
  assert.equal(unsupported.children.length,0,'an unknown notice version must not render');

  const fresh=await render({version:1,id:'confirmed-today',date:TODAY,checked_at:'2026-12-05T09:00:00+09:00',notice_total_count:87,changes:fixtureChanges});
  assert.equal(fresh.hidden,false,'verified changes reveal the home banner');
  assert.equal(fresh.children.length,1,'one banner per verified update');
  const banner=fresh.children[0];
  assert.equal(banner.tag,'details','banner is a collapsible details block');
  assert.equal(banner.className,'support-notice');
  const headline=banner.children[0];
  assert.equal(headline.tag,'summary','banner headline is the details summary');
  assert.equal(headline.className,'support-notice-headline');
  assert.equal(headline.children[0].textContent,'휴대폰 지원금 변경 안내');
  assert.equal(headline.children[1].textContent,TODAY,'headline keeps the verified date visible');
  const body=banner.children[1];
  assert.equal(body.className,'support-notice-body');

  const summary=body.children.find(node=>node.className==='support-notice-summary');
  assert.ok(summary,'fresh change has a green overview summary');
  const groups=summary.children.filter(node=>node.className==='support-notice-summary-group');
  assert.equal(groups.length,2,'two handset headings for three join types');
  assert.equal(groups[0].children[0].className,'support-notice-summary-device');
  assert.equal(groups[0].children[0].textContent,'SKT · 갤럭시 A18 LTE','handset and carrier appear before amounts');
  const firstLines=groups[0].children.filter(node=>node.className==='support-notice-summary-change');
  assert.equal(firstLines.length,2,'every join-type amount for this handset remains visible');
  [fixtureChanges[0],fixtureChanges[1]].forEach((row,index)=>{
    assert.equal(firstLines[index].children[0].textContent,row.join,'join type '+index);
    assert.equal(firstLines[index].children[1].textContent,money(row.before)+' → '+money(row.after),'support amount '+index);
  });
  assert.equal(groups[1].children[0].textContent,'LGU+ · 갤럭시 A17 키즈폰 무너2');
  const secondLines=groups[1].children.filter(node=>node.className==='support-notice-summary-change');
  assert.equal(secondLines.length,1);
  assert.equal(secondLines[0].children[1].textContent,'265,000원 → 0원');

  const details=body.children.find(node=>node.className==='support-notice-details');
  assert.ok(details,'banner keeps the per-carrier detail list');
  const sktSection=details.children.find(node=>node.tag==='section'&&node.children[0].textContent==='SKT');
  assert.ok(sktSection,'carrier heading groups the detail cards');
  const firstCard=sktSection.children[1];
  assert.equal(firstCard.className,'support-notice-card');
  const modelLink=firstCard.children[2].children[0].children[0];
  assert.ok(String(modelLink.href).includes('/rates.html?tab=mobile'),'model link opens the rate calculator');
  assert.ok(String(modelLink.href).includes('d=SM-A185N'),'model link preloads the verified handset');
  assert.ok(String(modelLink.href).includes('j='),'model link preloads the join type');

  const footnote=body.children.find(node=>node.className==='support-notice-footnote');
  assert.ok(footnote,'banner keeps the verified-change footnote');
  assert.match(footnote.textContent,/87건 중 대표 \d+건을 표시합니다/,'footnote reports how many verified changes were summarised');
  const calculator=body.children[body.children.length-1];
  assert.equal(calculator.className,'support-notice-calculator','banner ends with the calculator action');
  assert.equal(calculator.textContent,'요금 계산기');
  assert.equal(calculator.href,'/rates.html','calculator action opens the rate calculator');
  console.log('Support notice banner: stale notices stay hidden; verified changes group by handset with labelled amounts.');
})().catch(error=>{console.error(error);process.exit(1)});
