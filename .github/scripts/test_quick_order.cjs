'use strict';
// Homepage EASY PICK entry (2026-11 three-action layout): 상담 / 상품 찾기 / 요금 비교 must stay
// three distinct actions with distinct labels, and every product deep link must stay reachable.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=path=>fs.readFileSync(path,'utf8');
const homepage=read('index.html');
const rates=read('rates.html');
const entry=read('assets/simple-entry-20261104.js');
const direct=read('assets/rates-deeplink.js');
const styles=read('assets/simple-entry-20261104.css');
new vm.Script(entry,{filename:'simple-entry-20261104.js'});
new vm.Script(direct,{filename:'rates-deeplink.js'});

// 1. Three entry actions, each with its own job: 카톡 상담 · 상품 찾기 · 요금 비교.
assert.match(homepage,/class="home-entry-grid" id="home-order-choices" aria-label="이용 방법 선택"/);
assert.match(homepage,/<a class="home-entry-primary" href="https?:\/\/pf\.kakao\.com\/_nWwNT\/chat" target="_blank" rel="noopener noreferrer"><strong>카톡으로 물어보기<\/strong><span>[^<]+<\/span>/,'카톡 상담 entry keeps the store chat link');
assert.match(homepage,/<button type="button" class="home-direct-toggle" id="home-direct-toggle" aria-controls="home-self-compare" aria-expanded="false"><strong>추천받고 싶어요<\/strong><span>[^<]+<\/span>/,'product entry is a real toggle button');
assert.match(homepage,/<a class="home-entry-secondary" id="home-compare-open" href="\/rates\.html\?tab=mobile&amp;mode=direct&amp;src=home-easy-fee"><strong>기종을 골라볼래요<\/strong><span>[^<]+<\/span>/,'fee comparison entry goes to the calculator');
const entryLabels=['카톡으로 물어보기','추천받고 싶어요','기종을 골라볼래요'];
assert.equal(new Set(entryLabels).size,3);
for(const label of entryLabels)assert.ok(homepage.includes('<strong>'+label+'</strong>'),'missing entry label: '+label);
// The old overlapping pair (상품별 비교·개통신청 / 직접 비교해 볼게요) must not come back.
assert.ok(!homepage.includes('상품별 비교·개통신청'),'overlapping product entry label returned');
assert.ok(!homepage.includes('직접 비교해 볼게요'),'overlapping compare entry label returned');
assert.equal((homepage.match(/class="home-entry-(primary|secondary)"/g)||[]).length,2);
for(const marker of ['aria-hidden="true"','<p class="home-entry-phone"><a href="tel:0513437677">'])assert.ok(homepage.includes(marker),'entry area loses '+marker);

const shortcuts=homepage.match(/<nav class="home-direct-grid" aria-label="다른 상품 바로가기" id="home-other-products">([\s\S]*?)<\/nav>/)?.[1]||'';
for(const route of ['tab=mvno','tab=prepaid','tab=internet','/rental/'])assert.ok(shortcuts.includes(route),'direct shortcut missing: '+route);

// 2. The product menu keeps its anchor, its disclosure state and every deep link.
assert.match(homepage,/id="home-self-compare" hidden aria-labelledby="home-direct-title"/,'product menu must start closed');
assert.match(homepage,/href="#home-self-compare"/,'an in-page shortcut to the product menu must remain');
for(const link of [
  '/rates.html?tab=mobile&amp;purpose=senior&amp;src=home-direct',
  '/rates.html?tab=mobile&amp;purpose=kids&amp;src=home-direct',
  '/rates.html?tab=studyphone&amp;src=home-direct',
  '/rates.html?tab=mobile&amp;purpose=value&amp;src=home-direct',
  '/rates.html?tab=mobile&amp;purpose=premium&amp;src=home-direct',
])assert.ok(homepage.includes('href="'+link+'"'),'product menu lost deep link: '+link);
assert.match(homepage,/class="home-order-disclaimer"/,'price expectations disclaimer removed');

// 3. The picker sits above the marketing hero and loads its own assets.
assert.ok(homepage.indexOf('id="quick-order"')<homepage.indexOf('class="hero-grid hero-grid-single"'),'quick picker must appear above the marketing hero');
assert.match(homepage,/src="\/assets\/simple-entry-20261104\.js\?v=[a-zA-Z0-9._-]+"/);
assert.match(homepage,/href="\/assets\/quick-order\.css\?v=[a-zA-Z0-9._-]+"/);
assert.match(rates,/id="rate-easy-flow"/);
assert.match(rates,/rates-deeplink\.js\?v=[a-zA-Z0-9._-]+/);
assert.match(rates,/quick-order\.css/);

// 4. The toggle really opens the menu and keeps aria state in sync.
assert.match(entry,/querySelectorAll\('a\[href="#home-self-compare"\]'\)/);
assert.match(entry,/panel\.hidden=!expanded/);
assert.match(entry,/location\.hash==='#home-self-compare'/);
assert.match(entry,/추천받고 싶어요/);
assert.match(entry,/추천 메뉴 닫기/);
assert.match(entry,/부모님폰·키즈폰·가성비폰/);
assert.match(direct,/function restoreInternetQuick\(/);
assert.match(direct,/function restoreMobileDirect\(/);
assert.match(direct,/function showQuickJourney\(/);

// 5. Mobile layout and entry colours stay defined.
assert.match(styles,/@media\(max-width:640px\)/);
for(const selector of ['.home-entry-primary','.home-direct-toggle','.home-direct-link','.home-entry-grid']){
  assert.ok(styles.includes(selector),'missing entry style '+selector);
}
// 6. 웅비다이렉트 타일은 홈에서 제거됐고, 남은 4개 타일이 그리드를 함께 채운다.
assert.ok(!shortcuts.includes('/direct/')&&!shortcuts.includes('웅비다이렉트'),'Woongbi Direct tile must be removed from homepage shortcuts');
assert.equal((shortcuts.match(/class="home-direct-link/g)||[]).length,4,'four product shortcut tiles must remain');
assert.match(homepage,/<nav class="home-direct-grid"[^>]*>[\s\S]*?tone-rental[\s\S]*?<\/nav>/, 'shortcut grid must close right after the rental tile');
assert.match(homepage,/@media\(min-width:961px\)\{body\.home-modern #quick-order nav\.home-direct-grid\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)\}\}/,'desktop shortcut grid must be 4 columns');
assert.ok(!/nav\.home-direct-grid\{grid-template-columns:repeat\(5/.test(homepage),'five-column shortcut grid must be gone');

// 7. 신년 특가전은 키즈폰 2종(폼폼푸린·무너에디션3) 기기값 0원 조건으로 첫 화면에 보인다.
const yearend=homepage.match(/<section class="wb-yearend"[\s\S]*?<\/section>/)?.[0]||'';
assert.ok(yearend.includes('2027 NEW YEAR SALE') && yearend.includes('웅비통신 신년 특가전') && !yearend.includes('연말'), 'new-year promotion copy must be current');
const picks=yearend.match(/id="wb-yearend-picks"[\s\S]*?<div class="wb-yearend-links"/)?.[0]||'';
for(const marker of ['폼폼푸린 키즈폰','키즈28','U+키즈폰 무너에디션3','SM-A175N-M3','LTE 키즈 22(만 12세 이하)','기기값 0원','22,000원','28,000원','출고가 352,000원','공시지원 312,000원 + 추가지원 40,000원','18인치 캐리어','공시지원 305,000원 + 추가지원 44,800원','3GB + 400Kbps 무제한','700MB + 400Kbps 무제한','통화 60분(망내 2회선 무제한)','문자 무제한','purpose=kids']){
  if(marker==='기기값 0원')assert.ok((picks.match(/기기값 0원/g)||[]).length>=2,'both year-end picks must show the zero device price badge');
  else assert.ok(picks.includes(marker),'year-end picks missing '+marker);
}
assert.match(yearend, /기기값 0원 · 월 22,000원부터/, 'year-end headline must show the monthly fee without 예상');
assert.ok(!picks.includes('예상')&&!picks.includes('24개월 할부'),'kids cards must not show the old price or installment wording');
assert.equal((picks.match(/24개월 약정/g)||[]).length,2,'both kids cards must say 24개월 약정');
for(const amount of ['22,000원','28,000원'])assert.ok(picks.includes('월 <b>'+amount+'</b>'),'kids card must show 월 '+amount);
assert.equal((picks.match(/class="wb-yearend-pick wb-yearend-kids"/g)||[]).length,2,'year-end picks must be exactly the two kids phones');
for(const old of ['무너2','SM-A175N-M2','데이터플랜300MB','369,500원','363,000원','329,000원','40,500원','6,500원','125분','1GB + 400Kbps']){assert.ok(!picks.includes(old),'year-end picks keep old mooner2 value '+old);}
assert.ok(picks.indexOf('U+키즈폰 무너에디션3')>-1&&picks.indexOf('U+키즈폰 무너에디션3')<picks.indexOf('폼폼푸린 키즈폰'),'LG U+ 무너에디션3 must come first in year-end picks');
assert.ok(!picks.includes('갤럭시 A18 LTE')&&!picks.includes('갤럭시 퀀텀7'),'previous year-end picks move into the collapsed other-deals area');
assert.ok(yearend.includes('wb-yearend-more-picks')&&yearend.includes('갤럭시 A18 LTE')&&yearend.includes('갤럭시 퀀텀7'),'previous picks must remain reachable in the collapsed area');
const kidsPolicy=read('assets/kids-promos-data.js');
assert.ok(kidsPolicy.includes('신규가입 한정 키즈폰 신년 특가입니다.')&&!kidsPolicy.includes('연말특가'),'kids offer copy must use new-year promotion');
for(const marker of ["pocketpiece:{active:false}","plan:'키즈28'","name:'U+키즈폰 무너에디션3'","model:'SM-A175N-M3'","price:352000","plan:'LTE 키즈 22(만 12세 이하)'","planFee:22000,monthly:22000","data:'700MB + 400Kbps 무제한'","voice:'60분(망내 2회선 무제한)'","sms:'무제한'","publicSupport:312000","extraSupport:40000","publicSupport:305000","extraSupport:44800","18인치 캐리어","키위가드","키즈다·토키","월 22,000원~28,000원"]){
  assert.ok(kidsPolicy.includes(marker),'kids promo policy overlay missing '+marker);
}
for(const old of ['무너2','SM-A175N-M2','SM_A175N-M2','369500','369,500','329000','40,500','40500','데이터플랜300MB','363000','extraSupport:6500','125분','1GB + 400Kbps']){assert.ok(!kidsPolicy.includes(old),'kids promo policy keeps old mooner2 value '+old);}
assert.ok(kidsPolicy.indexOf('DISPLAY_ORDER={mooner2:0,pompompurin:1}')>-1,'kids page must sort LG U+ 무너에디션3 before KT 폼폼푸린');
const kidsPhone=read('manduk-kidsphone.html');
for(const marker of ['U+키즈폰 무너에디션3','SM-A175N-M3','LTE 키즈 22(만 12세 이하)','월 22,000원','출고가 352,000원','공시지원 312,000원 + 추가지원 40,000원','데이터 700MB + 400Kbps 무제한','통화 60분(망내 2회선 무제한)','문자 무제한','18인치 캐리어']){
  assert.ok(kidsPhone.includes(marker),'manduk-kidsphone missing '+marker);
}
for(const old of ['무너2','SM-A175N-M2','SM_A175N-M2','데이터플랜300MB','369,500원','363,000원','329,000원','40,500원','6,500원','125분','1GB + 400Kbps']){assert.ok(!kidsPhone.includes(old),'manduk-kidsphone keeps old mooner2 value '+old);}
assert.match(rates,/assets\/kids-promos-data\.js\?v=20270102-kids-newyear1/,'rates.html must bump kids-promos-data cache version');
assert.ok(!/2013년생|2026년도 기준/.test(picks+kidsPolicy),'active kids eligibility must not use hard-coded birth-year examples');
assert.equal((picks.match(/가입일 기준 만 12세 이하/g)||[]).length,2,'both homepage offers use enrollment-day age');
assert.equal((kidsPolicy.match(/age:'가입일 기준 만 12세 이하'/g)||[]).length,2,'both active kids quotes use enrollment-day age');
assert.match(yearend,/wb-yearend-kids-next[\s\S]*?https:\/\/naver\.me\/xLNYT8fk[\s\S]*?매장 위치 보기/,'homepage optional visit route must remain separate from quote');
assert.ok(kidsPolicy.includes("consult.textContent='견적 복사하고 카톡 상담'")&&kidsPolicy.includes("window.WoongbiQuoteHandoff.open(text)")&&kidsPolicy.includes("visit.href='https://naver.me/xLNYT8fk'")&&kidsPolicy.includes("actions.append(consult,visit)"),'kids quote must offer separate existing consultation and visit actions');
console.log('Home EASY PICK: three distinct entry actions, product deep links, disclosure state and assets passed.');
