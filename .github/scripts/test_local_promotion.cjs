'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const {incoming,handoff}=require(path.join(root,'assets/local-promotion.js'));
const origin='https://woongbts.kr';
const url=x=>new URL(x.replaceAll('&amp;','&'),origin);
const get=(u,k)=>u.searchParams.get(k);
const htmlLinks=s=>[...s.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(m=>url(m[1]));
const regions=['manduk','deokcheon','hwamyeong'];
const pages=['manduk-mobile.html','manduk-kidsphone.html','manduk-senior-phone.html','manduk-prepaid.html','deokcheon-mobile.html','deokcheon-mvno.html','deokcheon-prepaid.html','deokcheon-internet.html','hwamyeong-mobile.html','hwamyeong-mvno.html','hwamyeong-prepaid.html','hwamyeong-internet.html','rental/deokcheon/index.html','rental/hwamyeong/index.html'];
for(const region of regions){
 const file=read(region+'-mobile.html');
 const hero=file.slice(file.indexOf('<main'),file.indexOf('</section>',file.indexOf('<main')));
 const nav=hero.match(/<nav class="wb-local-intents"[\s\S]*?<\/nav>/)?.[0];
 assert(nav,'missing mobile landing intent nav '+region);
 const list=htmlLinks(nav);
 assert.equal(list.length,8,'one exact route per customer intent');
 assert(list.every(x=>x.origin===origin&&get(x,'utm_campaign')?.startsWith(region+'-')));
 assert(list.some(x=>x.pathname==='/rates.html'&&get(x,'tab')==='mobile'&&get(x,'mode')==='direct'));
 for(const intent of ['kids','senior'])assert(list.some(x=>get(x,'tab')==='mobile'&&get(x,'purpose')===intent));
 for(const tab of ['prepaid','mvno'])assert(list.some(x=>get(x,'wbtab')===tab));
 assert(list.some(x=>get(x,'tab')==='internet'&&get(x,'qfocus')==='compare'));
 assert(list.some(x=>x.pathname==='/rental/'));
 assert(list.some(x=>x.pathname==='/forensic/'&&x.hash==='#inquiry'));
 assert(!/<input|<form/.test(nav),'comparison before collecting customer identity');
 assert(hero.indexOf(nav)<hero.indexOf('<div class="actions">'),'routes precede optional contact');
 assert(/local-promotion\.css/.test(file));
}
for(const file of pages){
 const h=read(file);
 assert(h.includes('/assets/local-promotion.js?v=20261227-1'),'scoped UTM handoff '+file);
 assert(h.includes('https://naver.me/xLNYT8fk'),'one real store map path '+file);
 assert(h.includes('덕천만덕점'),'no invented regional branch '+file);
}
for(const region of ['deokcheon','hwamyeong']){
 const links=htmlLinks(read(region+'-mvno.html'));
 assert(links.some(x=>get(x,'mvnoData')==='lt5'&&get(x,'wbtab')==='mvno'));
 assert(links.some(x=>x.pathname==='/direct/'&&get(x,'utm_campaign')===region+'-direct'));
 const wired=htmlLinks(read(region+'-internet.html'));
 assert(wired.some(x=>get(x,'tab')==='internet'&&get(x,'qfocus')==='compare'));
}
for(const region of regions){
 const p=read(region+'-prepaid.html');
 const links=htmlLinks(p).filter(x=>get(x,'pp'));
 assert(links.length>=3,'existing exact prepaid links preserved');
 for(const x of links)assert.equal(x.hash,'#prepaid-form');
}
const tagged=origin+'/deokcheon-mobile.html?utm_source=daangn&utm_medium=organic_social&utm_campaign=kids_20261228';
const fallback='/rates.html?tab=mobile&purpose=kids&c=LGU%2B&src=seo-deokcheon&utm_campaign=deokcheon-kidsphone';
const passed=url(handoff(fallback,tagged));
assert.equal(get(passed,'utm_source'),'daangn');
assert.equal(get(passed,'utm_medium'),'organic_social');
assert.equal(get(passed,'utm_campaign'),'kids_20261228');
assert.equal(get(passed,'src'),'seo-deokcheon');
assert.equal(get(passed,'purpose'),'kids');
assert.equal(get(passed,'c'),'LGU+');
const pre=url(handoff('/rates.html?wbtab=prepaid&pp=PRE-FREETLG-1521&pprov=FREETLG&utm_medium=internal&utm_campaign=prepaid-deokcheon&utm_content=plan-PRE-FREETLG-1521#prepaid-form',tagged));
assert.equal(get(pre,'pp'),'PRE-FREETLG-1521');
assert.equal(get(pre,'pprov'),'FREETLG');
assert.equal(get(pre,'utm_content'),'plan-PRE-FREETLG-1521');
assert.equal(get(pre,'utm_medium'),'organic_social');
assert.equal(pre.hash,'#prepaid-form');
assert.equal(get(url(handoff('/forensic/?src=seo-manduk-forensic#inquiry',tagged)),'utm_campaign'),'kids_20261228');
assert.equal(url(handoff('/forensic/?src=seo-manduk-forensic#inquiry',tagged)).hash,'#inquiry');
assert.equal(handoff(fallback,origin+'/deokcheon-mobile.html'),fallback,'organic local default retained');
assert.equal(handoff(fallback,origin+'/deokcheon-mobile.html?utm_medium=internal&utm_campaign=regional'),fallback,'not copying internal tags');
assert.equal(handoff(fallback,origin+'/deokcheon-mobile.html?utm_source=unknown&utm_campaign=%3Cinvalid%3E'),fallback,'invalid tags rejected');
for(const bad of ['https://naver.me/xLNYT8fk','https://pf.kakao.com/_nWwNT/chat','https://evil.example/rates.html','tel:0513437677','#store','/rental/ops/','/privacy.html'])assert.equal(handoff(bad,tagged),bad);
assert.equal(get(url(handoff(fallback,origin+'/hwamyeong-mobile.html',{source:'threads',campaign:'local_launch',medium:'social'})),'utm_campaign'),'local_launch');
assert.equal(Object.keys(incoming(origin+'/hwamyeong-mobile.html',{source:'internal',campaign:'route'})).length,0);
for(const [canonical,alias] of [['google-search','google'],['daum-search','daum'],['bing-search','bing']])assert.equal(get(url(handoff(fallback,origin+'/manduk-mobile.html',{source:canonical,campaign:'local_launch'})),'utm_source'),alias,'use a supported analytics URL alias');
// Execute the scoped script with a fake local landing DOM and asynchronously refreshed prepaid link.
let handlers={},observerCallback;
const anchor=(href)=>({href,getAttribute(k){return k==='href'?this.href:null},setAttribute(k,v){assert.equal(k,'href');this.href=v}});
const initial=anchor(fallback),external=anchor('https://naver.me/xLNYT8fk');
const document={readyState:'complete',body:{},querySelectorAll(){return [initial,external]},addEventListener(k,v){handlers[k]=v}};
vm.runInNewContext(read('assets/local-promotion.js'),{document,window:{},location:{href:tagged},MutationObserver:class{constructor(cb){observerCallback=cb}observe(){}},URL,URLSearchParams});
assert.equal(get(url(initial.href),'utm_campaign'),'kids_20261228');
assert.equal(external.href,'https://naver.me/xLNYT8fk');
const asyncAnchor=anchor('/rates.html?wbtab=prepaid&pp=PRE-FREETLG-1521&pprov=FREETLG&utm_campaign=prepaid-deokcheon#prepaid-form');
observerCallback([{target:asyncAnchor}]);
assert.equal(get(url(asyncAnchor.href),'utm_campaign'),'kids_20261228');
assert.equal(get(url(asyncAnchor.href),'pp'),'PRE-FREETLG-1521');
handlers.click({target:{closest:()=>asyncAnchor}});
assert.equal(url(asyncAnchor.href).hash,'#prepaid-form');
console.log('Regional promotion: 14 landing pages; exact 8-way calculator routes, optional map, plan IDs, safe existing SNS attribution and dynamic link preservation passed.');

// Four publicly checked profile links; display counts and dates are static snapshots, not live ratings.
const home=read('index.html');
const trust=home.match(/<div class="home-review-badges">[\s\S]*?<p class="home-review-note">[^<]*<\/p>/)?.[0];
assert(trust,'home platform evidence visible');
assert.equal((trust.match(/class="review-badge"/g)||[]).length,4,'four actual profiles');
for(const [needle,label] of [['리뷰 <b>433</b>개','Naver'],['후기 <b>25</b>개 · 단골 <b>172</b>명','Danggeun'],['리뷰 <b>18</b>개','Google'],['후기 <b>5</b>개','Kakao']])assert(trust.includes(needle),label+' checked snapshot');
assert(trust.includes('2026년 12월 28일 확인'));
assert(trust.includes('query_place_id=ChIJq9xjdCmVaDUR1ZadLEOdfDc'));
assert(trust.includes('https://place.map.kakao.com/87174561'));
assert(read('assets/home-review-proof-20261117.css').includes('grid-template-columns:repeat(4,minmax(0,1fr));'));
