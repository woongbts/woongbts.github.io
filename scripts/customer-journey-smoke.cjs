'use strict';
const {dismissTelecomNotice,checkAICallNotices}=require('./ai-call-notice-smoke.cjs');
const assert = require('node:assert/strict');
const directCatalog = require('../direct/catalog.json');
const {chromium,devices} = require('playwright');

const origin = 'http://127.0.0.1:4173';
const provider = {id:'FREETKT',name:'프리티 KT',network:'KT'};
const otherProvider={id:'KTM-TEST',name:'KT M mobile',network:'KT'};
const mvno = {
  meta:{},providers:[provider,otherProvider],groups:[],recommendations:{},
  plans:[
    ['FREETKT-TEST-LIGHT','테스트 500MB','500MB',3900],
    ['FREETKT-TEST-THROTTLE','테스트 3GB','3GB+1Mbps 무제한',6500],
    ['FREETKT-TEST-BORDER','테스트 5GB','5GB',10900],
    ['FREETKT-TEST-DAILY','테스트 매일 2GB','매일 2GB',18000],
    ['FREETKT-TEST-UNLIMITED','테스트 무제한','무제한',25000],
    ['FREETKT-TEST-29','테스트 29GB','29GB',17000],
    ['FREETKT-TEST-30A','테스트 30GB 기본','30GB+5Mbps 무제한',23000],
    ['FREETKT-TEST-30B','테스트 30GB 저렴','30GB+5Mbps 무제한',21000],
    ['FREETKT-TEST-40','테스트 40GB','40GB+1Mbps 무제한',19000],
    ['FREETKT-TEST-50','테스트 50GB','50GB',30000],
    ['FREETKT-TEST-MIX','테스트 30GB 매일 추가','30GB+매일 2GB+5Mbps 무제한',31000]
  ].map(([id,name,data,monthly_fee])=>({id,name,data,monthly_fee,provider_id:provider.id,network:'KT',voice:'100분',sms:'100건',...(id==='FREETKT-TEST-THROTTLE'?{promotion_months:6,post_promo_monthly_fee:16500}:{})})).concat([
    ['KTM-TEST-100','M 프리미엄 100GB',39400],
    ['KTM-TEST-100-MILLI','M 프리미엄 100GB(밀리의서재)',39900],
    ['KTM-TEST-100-CU','M 프리미엄 100GB(CU 20%할인)',39900]
  ].map(([id,name,monthly_fee])=>({id,name,data:'100GB+5Mbps 무제한',monthly_fee,provider_id:otherProvider.id,network:'KT',voice:'무제한',sms:'기본 제공'}))).concat([
    ['KTM-TEST-30A','테스트 M 30GB','30GB+5Mbps 무제한',15000],
    ['KTM-TEST-30B','테스트 M 30GB 절약','30GB',9500],
    ['KTM-TEST-40','테스트 M 40GB','40GB',8000],
    ['KTM-TEST-50','테스트 M 50GB','50GB',25000],
    ['KTM-TEST-DAILY','테스트 M 매일 추가','30GB+매일 2GB',22000]
  ].map(([id,name,data,monthly_fee])=>({id,name,data,monthly_fee,provider_id:otherProvider.id,network:'KT',voice:'무제한',sms:'기본 제공'})))
};
const quotedMonthly = 88765;
const quote = {known:true,monthly:quotedMonthly,total24:quotedMonthly*24,planFee:55000,price:900000,support:300000,principal:600000,service:55000,contractDiscount:13750,inst:{monthly:33765,fee:8000}};

async function wireFixtures(context) {
  const quoteRequests = [], blockedForms = [], directNavigations = [];
  let mobileAvailable=true;
  await context.route('**/*', route => {
    const req=route.request(), url=new URL(req.url());
    if (url.origin===origin) return route.continue();
    const cors={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type'};
    if (req.method()==='OPTIONS') return route.fulfill({status:204,headers:cors});
    // Exercise only the application's outbound route. Never request an actual carrier
    // enrollment page, submit an application, or bypass a provider access restriction.
    if (url.hostname==='www.eyagi.co.kr') {
      if(req.method()!=='GET'){blockedForms.push('eyagi:'+req.method());return route.abort('blockedbyclient');}
      if(req.isNavigationRequest()&&url.pathname==='/ReJoin/userType.php'){
        directNavigations.push(url.href);
        return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:'<!doctype html><h1>SMOKE: 가입 링크 확인 (실제 신청 없음)</h1>'});
      }
      return route.abort('blockedbyclient');
    }
    if (url.hostname==='woongbi-quote-api.woongbts.workers.dev') {
      let data;
      if (url.pathname==='/quote/mobile') {
        const requested=req.postDataJSON();quoteRequests.push(requested);
        if(!mobileAvailable)return route.fulfill({status:503,json:{ok:false},headers:cors});
        data={ok:true,quote:requested?.plan_id==='SKT-XP-969'?{...quote,planFee:33000,monthly:requested.method==='contract'?43598:39894,total24:(requested.method==='contract'?43598:39894)*24}:quote};
      } else if (url.pathname==='/quote/studyphone') {
        data={ok:true,meta:{},device:{provider:'KT M모바일',name:'갤럭시 A17 공신폰',model:'SM-A175',retail_price:319000,installment_months:24},items:[
          {plan:{id:'STUDY-TEST-30',name:'테스트 공신폰 30분',monthly_fee:9000,voice:'30분',sms:'30건',data:'30MB'},quote:{known:true,monthly:23124,months:24,support:0,principal:319000,service:9000,inst:{monthly:14124,fee:19976}}},
          {plan:{id:'STUDY-TEST-100',name:'테스트 공신폰 100분',monthly_fee:11900,voice:'100분',sms:'100건',data:'30MB'},quote:{known:true,monthly:24696,months:24,support:30000,principal:289000,service:11900,inst:{monthly:12796,fee:18104}}}
        ]};
      } else if (url.pathname==='/catalog/mvno') {
        data={ok:true,catalog:mvno};
      } else if (url.pathname==='/quote/internet') {
        data={ok:true,catalog:{meta:{},providers:[],internet_products:[],tv_products:[]},items:[],options:{wired:[],mobile:[]}};
      } else {
        data={ok:true,items:[]};
      }
      return route.fulfill({json:data,headers:cors});
    }
    if (url.hostname==='woongbi-consent.woongbts.workers.dev') {
      if (req.method()==='POST'&&/\/api\/(?:rental|store)-application$/.test(url.pathname)) {
        blockedForms.push(url.pathname);
        return route.abort('blockedbyclient');
      }
      if (url.pathname==='/api/recommendation-signals') return route.fulfill({json:{ok:true,signals:{store:[],rental:[]}},headers:cors});
      if (url.pathname==='/api/rental-application-policy') {
        const policy={version:'SMOKE',purpose:'설치 신청',items:{required:'성명, 연락처, 설치주소',optional:'이메일'},retention:'90일',third_party:{purpose:'설치 신청',items:'접수 정보',retention:'목적 달성 시'}};
        return route.fulfill({json:{ok:true,policy},headers:cors});
      }
      if (url.pathname==='/api/store-application-policy') return route.fulfill({json:{ok:true,policy:{version:'SMOKE',items:{required:'성명, 연락처'}}},headers:cors});
    }
    return route.abort('blockedbyclient');
  });
  return {quoteRequests,blockedForms,directNavigations,setMobileAvailable:value=>{mobileAvailable=value;}};
}

async function checkS26(page, quoteRequests, setMobileAvailable) {
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await dismissTelecomNotice(page);
  await page.locator('#wb-search-open').click();
  await page.locator('#wb-search-input').fill('S26');
  const result=page.locator('#wb-search-results .wb-search-item')
    .filter({has:page.locator('strong').filter({hasText:/^(?:갤럭시 )?S26(?: 5G)?$/i})}).first();
  const carrier=result.locator('a.wb-search-carrier').first();
  await carrier.waitFor({state:'visible'});
  const link=new URL(await carrier.getAttribute('href'),origin);
  await result.locator('strong').click();
  assert.equal(new URL(page.url()).pathname,'/','기종명만 눌렀을 때 통신사를 대신 선택하면 안 됩니다.');
  assert(await page.locator('#wb-search-dialog').evaluate(node=>node.open));
  await page.locator('#wb-search-input').fill('해당없음테스트123456');
  const fallbackLink=page.getByRole('link',{name:'전체 기종 보기'});
  await fallbackLink.waitFor();
  assert.match(await fallbackLink.getAttribute('href'),/tab=mobile&mode=direct/);
  await page.locator('#wb-search-input').fill('S26');
  const device=link.searchParams.get('d'), plan=link.searchParams.get('p');
  assert(device&&plan,'S26 결과 링크에 기종과 요금제가 필요합니다.');
  setMobileAvailable(false);
  await carrier.click();
  await page.waitForURL(u=>u.pathname==='/rates.html');
  await page.waitForFunction(({device,plan})=>document.getElementById('device-select')?.value===device&&document.getElementById('plan-select')?.value===plan,{device,plan});
  const recovery=page.locator('#mobile-quote-recovery');
  await recovery.waitFor({state:'visible'});
  await recovery.getByRole('button',{name:/선택조건만 복사/}).click();
  const fallback=recovery.getByRole('textbox',{name:'직접 복사할 견적 내용'});
  await fallback.waitFor({state:'visible'});
  const choice=await fallback.inputValue();
  assert.match(choice,/S26/i);
  assert.doesNotMatch(choice,/\d[\d,]*\s*원/,'가격이 조회되지 않으면 복사한 견적에 금액을 넣지 않습니다.');
  assert.equal(await page.evaluate(()=>window.wbMockKakaoOpen.length),1);
  assert(await page.locator('#mobile-current-compare').isHidden(),'새 견적 금액 없이 월요금 차이를 표시하지 않습니다.');
  assert.equal(await page.locator('#s26-pilot-price').textContent(),'금액 확인 필요');
  assert(await page.locator('#s26-actions').isHidden());
  assert(await page.locator('#wb-s26-period').isHidden(),'조회 실패 시 총비용을 숨겨야 합니다.');
  setMobileAvailable(true);
  await recovery.getByRole('button',{name:'같은 조건으로 다시 계산'}).click();
  await page.waitForFunction(amount=>document.getElementById('monthly-total')?.textContent.trim()===amount,quotedMonthly.toLocaleString('ko-KR')+'원');
  assert(await recovery.isHidden());
  assert(quoteRequests.some(q=>q.device_id===device&&q.plan_id===plan),'선택한 S26 견적 조건이 서버 요청에 전달되지 않았습니다.');
  const pilot=page.locator('#s26-pilot');
  await pilot.waitFor({state:'visible'});
  assert.match(await pilot.locator('#s26-title').textContent(),/갤럭시 S26/);
  assert.equal(await pilot.locator('#s26-pilot-price').textContent(),'88,765원');
  assert.equal(await pilot.locator('#s26-device-month').textContent(),'33,765원');
  assert.equal(await pilot.locator('#s26-service-month').textContent(),'55,000원');
  assert.match(await pilot.locator('#s26-summary-breakdown').textContent(),/요금제 유지기간\s*가입 전 적용 여부·기간 안내/);
  assert.match(await pilot.locator('.wb-quote-preconsent a').getAttribute('href'),/ictmarket\.or\.kr.*[?&]YN=1$/);
  assert(await pilot.locator('.wb-quote-preconsent a').isVisible());
  assert.match(await page.locator('#mobile-result .wb-quote-preconsent a').getAttribute('href'),/[?&]YN=1$/);
  assert.match(await page.locator('.studyphone-result .wb-quote-preconsent a').getAttribute('href'),/[?&]YN=2$/);
  assert(await page.locator('#mobile-form').isHidden());
  assert(await page.locator('#mobile-result > #monthly-total + #wb-quote-context + #wb-store-support-highlight + .result-breakdown + .quote-payment-terms + .wb-quote-preconsent + .monthly-total-help + #mobile-quote-choice + #wb-term-comparison + #mobile-compare + #wb-result-extra').count());
  assert.match(await pilot.locator('#wb-s26-period-diff').textContent(),/24개월 총비용이 같아요/);
  const quoteTools=page.locator('#mobile-result > #wb-result-extra + #calc-explain + #mobile-device-compare-disclosure + #mobile-current-compare');
  assert.equal(await quoteTools.count(),1);
  const expl=page.locator('#calc-explain'), models=page.locator('#mobile-device-compare-disclosure');
  const disclosureStyles=await page.locator('#mobile-result > :is(#calc-explain,#mobile-device-compare-disclosure,#mobile-current-compare) > summary').evaluateAll(summaries=>summaries.map(el=>{
    const style=getComputedStyle(el),rect=el.getBoundingClientRect();
    return {width:rect.width,height:rect.height,font:style.fontSize,background:style.backgroundColor};
  }));
  assert.equal(disclosureStyles.length,3);
  assert.equal(new Set(disclosureStyles.map(x=>x.width)).size,1);
  assert.equal(new Set(disclosureStyles.map(x=>x.height)).size,1);
  assert.equal(new Set(disclosureStyles.map(x=>x.font)).size,1);
  assert.equal(new Set(disclosureStyles.map(x=>x.background)).size,3);
  assert(await expl.locator('#explain-monthly-total').isHidden());
  assert(await models.locator('#device-compare-2').isHidden());
  await expl.locator('summary').click();
  assert(await expl.locator('#explain-monthly-total').isVisible());
  await expl.locator('summary').click();
  await models.locator('summary').click();
  assert(await models.locator('#device-compare-2').isVisible());
  await models.locator('summary').click();
  const storeBenefit=page.locator('#wb-result-extra .wb-benefit-store');
  const cardBenefit=page.locator('#wb-result-extra .wb-benefit-card');
  assert(await storeBenefit.locator(':scope > summary').isVisible());
  assert(await cardBenefit.locator(':scope > summary').isVisible());
  assert.equal(await storeBenefit.getAttribute('open'),null);
  assert.equal(await cardBenefit.getAttribute('open'),null);
  await pilot.getByRole('link',{name:'매장 추가지원금 문의 (선택)',exact:true}).click();
  assert(await storeBenefit.locator('#store-benefit-request').isVisible());
  assert.equal(await cardBenefit.getAttribute('open'),null);
  await pilot.getByRole('link',{name:'제휴카드 할인 확인 (선택)',exact:true}).click();
  assert(await cardBenefit.locator('#mobile-card-select').isVisible());
  assert.equal(await storeBenefit.getAttribute('open'),null);
  const storeButtonBox=await storeBenefit.locator(':scope > summary').boundingBox();
  const cardButtonBox=await cardBenefit.locator(':scope > summary').boundingBox();
  assert(storeButtonBox&&cardButtonBox&&Math.abs(storeButtonBox.y-cardButtonBox.y)<2&&storeButtonBox.x<cardButtonBox.x);
  const cardBody=await cardBenefit.locator('#mobile-affiliate-cards').boundingBox();
  assert(cardBody&&cardBody.width>cardButtonBox.width*1.6);
  await pilot.getByRole('button',{name:'조건 바꾸기',exact:true}).click();
  await page.locator('#mobile-form').waitFor({state:'visible'});
  await page.getByRole('button',{name:/견적으로 돌아가기/}).click();
  assert(await page.locator('#mobile-form').isHidden());
  const alternate=pilot.locator('#s26-alternate-plan');
  const choicePlan=await alternate.locator('option').evaluateAll(ops=>ops.find(o=>o.value)?.value);
  assert(choicePlan);
  await alternate.selectOption(choicePlan);
  await pilot.getByRole('button',{name:'같은 조건으로 비교'}).click();
  await pilot.locator('.s26-plan-compare-card').last().waitFor();
  assert.equal(await pilot.locator('.s26-plan-compare-card').count(),2);
  assert.equal(await page.locator('#plan-select').inputValue(),plan);
  const original=quoteRequests.find(q=>q.device_id===device&&q.plan_id===plan);
  const alternative=quoteRequests.find(q=>q.device_id===device&&q.plan_id===choicePlan&&q.method===original.method);
  assert.deepEqual(alternative,{...original,plan_id:choicePlan});
  await pilot.getByRole('button',{name:'이 견적으로 상담신청'}).click();
  const consult=page.locator('#store-application-dialog[open]');
  await consult.waitFor();
  assert.match(await consult.locator('#store-application-title').textContent(),/S26/i);
  assert.match(await consult.locator('#store-application-summary').textContent(),/88,765원.*매장 추가지원금 미반영/);
  assert.equal(await consult.locator('#store-application-submit').textContent(),'이 견적 접수하기');
  await consult.locator('#store-application-close').click();
  await pilot.getByRole('button',{name:'견적 공유',exact:true}).click();
  const sheet=page.locator('#quote-handoff[open]');
  await sheet.waitFor();
  const shareText=await sheet.locator('textarea').inputValue();
  assert.match(shareText,/예상 월 납부액: [\d,]+원/);
  assert.match(shareText,/출고가: [\d,]+원/);
  assert.match(shareText,/단말 할부원금: [\d,]+원/);
  assert.match(shareText,/월 단말금 \(할부이자 포함\): [\d,]+원/);
  assert.match(shareText,/월 통신요금: [\d,]+원/);
  assert.equal(await sheet.locator('[data-kakao]').getAttribute('href'),'https://pf.kakao.com/_nWwNT/chat');
  const publicQuote=new URL(shareText.match(/^견적 링크: (.+)$/m)[1]);
  assert.equal(publicQuote.searchParams.get('d'),device);
  assert.equal(publicQuote.searchParams.get('p'),plan);
  assert(!publicQuote.searchParams.has('w')&&!publicQuote.searchParams.has('qid')&&!publicQuote.searchParams.has('celigible'));
  assert(await sheet.locator('.quote-sheet-paper pre').isVisible());
  await sheet.locator('[data-close]').click();

  await pilot.getByRole('button',{name:'지금 월요금 비교',exact:true}).click();
  const currentBill=page.locator('#mobile-current-compare');
  assert(await currentBill.evaluate(el=>el.open));

  const billInput=currentBill.locator('input');
  const billOutput=currentBill.locator('[role="status"]');
  const recorded=await page.evaluate(()=>[JSON.stringify(localStorage),JSON.stringify(sessionStorage)]);
  const compareRequestCount=quoteRequests.length;
  await billInput.fill('80,765원');
  assert.equal(await billOutput.textContent(),'새 견적이 월 8,000원 더 높아요.');
  assert.equal(await currentBill.locator('#mobile-current-before').textContent(),'80,765원');
  assert.equal(await currentBill.locator('#mobile-current-after').textContent(),'88,765원');
  await billInput.fill('96765');
  assert.equal(await billOutput.textContent(),'새 견적이 월 8,000원 더 낮아요.');
  await billInput.fill('88765');
  assert.equal(await billOutput.textContent(),'비교한 월 납부액이 같아요.');
  await billInput.fill('0');
  assert.equal(await billOutput.textContent(),'새 견적이 월 88,765원 더 높아요.');
  await billInput.fill('8,00');
  assert.equal(await billInput.getAttribute('aria-invalid'),'true');
  assert(await page.locator('#mobile-current-values').isHidden());
  await billInput.fill('80,765');
  assert.equal(quoteRequests.length,compareRequestCount,'현재 월 납부액 입력은 견적을 서버에 다시 요청하지 않습니다.');
  assert.deepEqual(await page.evaluate(()=>[JSON.stringify(localStorage),JSON.stringify(sessionStorage)]),recorded);
  assert(!page.url().includes('80765'));
  const sources=await page.evaluate(()=>Object.fromEntries(Object.entries({c:'carrier',j:'join-type',d:'device-select',p:'plan-select',m:'discount-method',mo:'installment-months',w:'welfare-type'}).map(([key,id])=>[key,document.getElementById(id).value])));
  await pilot.getByRole('button',{name:'방문 예약',exact:true}).click();
  await page.waitForURL(u=>u.pathname==='/visit.html');
  const back=page.getByRole('link',{name:/방금 본 견적으로 돌아가기/});
  await back.waitFor();
  assert.match(await page.locator('#visit-product').textContent(),/S26/i);
  const restored=new URL(await back.getAttribute('href'),origin);
  for(const [key,value] of Object.entries(sources))if(value)assert.equal(restored.searchParams.get(key),value,key);
  await back.click();
  await page.waitForURL(u=>u.pathname==='/rates.html');
  await page.waitForFunction(({device,plan})=>document.getElementById('device-select')?.value===device&&document.getElementById('plan-select')?.value===plan,{device,plan});
  await page.locator('#mobile-current-compare').waitFor({state:'visible'});
  assert.equal(await page.locator('#mobile-current-bill').inputValue(),'','현재 요금을 다시 열린 견적에 저장하지 않습니다.');
  await page.goto(origin+'/visit.html',{waitUntil:'domcontentloaded'});
  assert(await page.locator('#visit-return').isHidden(),'일반 방문 링크에서 이전 견적을 자동 노출하지 않습니다.');
}

async function checkFamilyShare(page,quoteRequests,setMobileAvailable) {
  await page.goto(origin+'/rates.html?tab=mobile&purpose=senior',{waitUntil:'domcontentloaded'});
  // The initial pinned card can be replaced by the asynchronous server
  // recommendation render. Wait for that render, not just the first price.
  const purpose=page.locator('#purpose-results[data-server-recommend="1"]');
  await purpose.waitFor({state:'visible'});
  const pin=purpose.locator('[data-senior-a17-pin="SKT"][data-device-id="SKT-XD-3065"][data-plan-id="SKT-XP-969"]:visible');
  await pin.locator('.purpose-card-total b').getByText('39,894원',{exact:true}).waitFor();
  await pin.locator('.purpose-family-share button').click();
  const manual=pin.locator('.purpose-family-copy input[readonly]');
  await manual.waitFor();
  // Poll only the same selected card's manual-copy field, then read the
  // URL atomically from that visible field. Another card is not evidence.
  const visibleValue=await page.waitForFunction(()=>{
    const input=document.querySelector('#purpose-results[data-server-recommend="1"] [data-senior-a17-pin="SKT"][data-device-id="SKT-XD-3065"][data-plan-id="SKT-XP-969"] .purpose-family-copy input[readonly]');
    return input&&input.getClientRects().length&&!input.closest('[hidden]')&&input.value||false;
  });
  const shared=new URL(await visibleValue.jsonValue());
  assert.equal(await manual.inputValue(),shared.href,'선택한 효도폰 카드의 수동 복사 링크와 실제 값이 일치해야 합니다.');
  assert.equal(shared.origin,origin);
  assert.deepEqual(Object.fromEntries(shared.searchParams),{tab:'mobile',mode:'direct',src:'family-purpose-share',c:'SKT',j:await page.locator('#purpose-join').inputValue(),d:'SKT-XD-3065',p:'SKT-XP-969',m:'support',mo:'24'});
  const mark=quoteRequests.length;
  await page.goto(shared.toString(),{waitUntil:'domcontentloaded'});
  await page.locator('#mobile-result').getByText(/가족이 보낸 조건으로 최신 예상 금액을 다시 계산했어요/).waitFor();
  assert.equal(await page.locator('#monthly-total').textContent(),'39,894원');
  assert(await page.locator('#s26-pilot').isHidden());
  assert(quoteRequests.slice(mark).some(q=>q.device_id==='SKT-XD-3065'&&q.plan_id==='SKT-XP-969'&&q.method==='support'&&q.welfare_type==='none'));
  const app=page.locator('#mobile-online-application');
  await app.waitFor();
  assert.match(await app.textContent(),/전화·카톡 없이 온라인 접수/);
  assert.match(await app.textContent(),/지금 본 조건을 그대로 보내면 매장에서 재고와 최종 조건을 확인해 드려요/);
  assert.match(await page.locator('#mobile-result .quote-amount-note').textContent(),/매장 추가지원금과 가족·인터넷 결합을 포함하지 않아요/);
  await app.getByRole('button',{name:'이 견적으로 상담신청'}).click();
  const form=page.locator('#store-application-dialog[open]');
  await form.waitFor();
  assert.match(await form.locator('#store-application-summary').textContent(),/39,894원.*매장 추가지원금 미반영/);
  assert.equal(await form.locator('#store-application-inquiry').inputValue(),'');
  await form.locator('#store-application-close').click();
  await page.locator('#wb-result-extra .wb-benefit-store > summary').click();
  await page.locator('#store-benefit-request').click();
  await form.waitFor();
  assert.match(await form.locator('#store-application-inquiry').inputValue(),/매장 추가혜택 및 최종 납부금액 확인 요청/);
  await form.locator('#store-application-close').click();
  setMobileAvailable(false);
  await page.goto(shared.toString(),{waitUntil:'domcontentloaded'});
  await page.locator('#mobile-quote-recovery').waitFor();
  assert(await app.isHidden(),'금액을 못 불러오면 기본 견적 신청 버튼을 숨깁니다.');
  setMobileAvailable(true);
}

async function checkMonthlyHandsetCards(page,quoteRequests,setMobileAvailable) {
  const entry=new URL(origin+'/rates.html');
  entry.search=new URLSearchParams({tab:'mobile',mode:'direct',c:'SKT',j:'번호이동'});
  const mark=quoteRequests.length;
  await page.goto(entry.href,{waitUntil:'domcontentloaded'});
  const root=page.locator('#device-browser[data-state=ready]');
  await root.waitFor();
  await root.locator('#device-browser-search').fill('A18');
  // A18 name matching alone can select a different variant or plan. Use
  // its exact on-screen detail link, then assert the same price as before.
  const card=root.locator('.device-browser-card').filter({has:page.locator('a.device-browser-calc[href*="d=SKT-XD-3065"][href*="p=SKT-XP-969"]')});
  await card.waitFor({state:'visible'});
  assert.equal(await card.count(),1,'SKT A18 + T플랜 세이브 카드를 정확히 한 건 표시해야 합니다.');
  // Trigger the lazy card quote with the exact price region in the viewport.
  // A full-height mobile card may already be partly visible, so scrolling
  // the card itself isn't sufficient to reliably exercise IntersectionObserver.
  const amount=card.locator('.device-browser-monthly strong');
  await amount.evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}));
  await amount.getByText('39,894원',{exact:true}).waitFor();
  assert(await card.locator('.device-browser-facts').isHidden(),'기기값은 펼치기 전에는 보이지 않습니다.');
  assert(Number.parseFloat(await card.locator('.device-browser-monthly strong').evaluate(el=>getComputedStyle(el).fontSize))>=26);
  assert(Number.parseFloat(await card.locator('.device-browser-plan').evaluate(el=>getComputedStyle(el).fontSize))>=16);
  await card.getByText('기기값·지원금 상세',{exact:true}).click();
  await card.getByText('출고가',{exact:true}).waitFor();
  const href=await card.getByRole('link',{name:'이 기종 월요금 자세히 보기'}).getAttribute('href');
  const device=new URL(href,origin).searchParams.get('d');
  assert.equal(device,'SKT-XD-3065');
  assert.equal(new URL(href,origin).searchParams.get('p'),'SKT-XP-969');
  assert(quoteRequests.slice(mark).some(q=>q.device_id===device&&q.plan_id==='SKT-XP-969'&&q.join_type==='번호이동'&&q.method==='support'&&q.months===24&&q.welfare_type==='none'));
  await card.getByRole('link',{name:'이 기종 월요금 자세히 보기'}).click();
  await page.locator('#monthly-total').getByText('39,894원',{exact:true}).waitFor();
  await page.locator('#mobile-quote-apply').waitFor();
  await page.locator('#wb-support-period').waitFor();
  assert.equal(await page.locator('#wb-support-period').textContent(),'24개월 총 957,456원');
  assert.equal(await page.locator('#wb-contract-period').textContent(),'24개월 총 1,046,352원');
  assert.match(await page.locator('#compare-diff').textContent(),/88,896원 더 적어요/);
  assert.match(await page.locator('#wb-quote-context').textContent(),/A18/);
  const payment=page.locator('#mobile-result .quote-payment-terms');
  assert(await payment.isVisible());
  assert(await page.locator('#mobile-result').evaluate(node=>node.querySelector('#mobile-quote-apply').getBoundingClientRect().top<node.querySelector('#mobile-compare').getBoundingClientRect().top),'상담 CTA가 상세 비교보다 먼저 보여야 합니다.');
  const originalViewport=page.viewportSize();
  if(originalViewport.width<721)for(const width of [320,375,390]){
    await page.setViewportSize({width,height:originalViewport.height});
    const fits=await page.locator('#mobile-result').evaluate(node=>[...node.querySelectorAll('#monthly-total,#mobile-quote-apply,#wb-support-period,#wb-contract-period')].every(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1;}));
    assert(fits,'견적 월요금·상담·24개월 비교가 '+width+'px 화면을 벗어나면 안 됩니다.');
  }
  await page.setViewportSize(originalViewport);
  const months=page.locator('#installment-months');
  const otherTerm=await months.locator('option').evaluateAll(options=>options.find(o=>o.value&&o.value!=='24')?.value);
  assert(otherTerm);
  await months.selectOption(otherTerm);
  await page.waitForFunction(()=>document.documentElement.dataset.quoteApi==='ready'&&document.getElementById('compare-diff')?.textContent.includes('현재 할부기간'));
  assert(await page.locator('#wb-support-period').isHidden()&&await page.locator('#wb-contract-period').isHidden());
  setMobileAvailable(false);
  const outageMark=quoteRequests.length;
  await page.goto(entry.href,{waitUntil:'domcontentloaded'});
  // The search listener is installed only after the catalog fetch. A fill
  // before data-state=ready can silently miss the input event on mobile.
  await root.waitFor({state:'visible'});
  await root.locator('#device-browser-search').fill('A18');
  await card.waitFor({state:'visible'});
  await amount.evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}));
  await amount.getByText('금액 확인 필요',{exact:true}).waitFor();
  assert(quoteRequests.slice(outageMark).some(q=>q.device_id===device&&q.plan_id==='SKT-XP-969'&&q.join_type==='번호이동'&&q.method==='support'&&q.months===24&&q.welfare_type==='none'),'실제 A18 견적 요청의 실패 상태를 표시해야 합니다.');
  setMobileAvailable(true);
  console.log('A18 card PASS: exact model/plan, verified fixture amount and unavailable state');
}

async function checkBudgetDefaults(page) {
  const defaults={SKT:'SKT-XP-969',KT:'KT-XP-2606','LGU+':'LG-XP-2512'};
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await dismissTelecomNotice(page);
  await page.locator('#wb-search-open').click();
  await page.locator('#wb-search-input').fill('A18');
  const row=page.locator('#wb-search-results .wb-search-item').filter({has:page.locator('strong').filter({hasText:/^갤럭시 A18 LTE$/})});
  for(const [carrier,id] of Object.entries(defaults)){
    const link=row.getByRole('link',{name:carrier+' →',exact:true});
    await link.waitFor();
    assert.equal(new URL(await link.getAttribute('href'),origin).searchParams.get('p'),id);
  }
  const kt=new URL(await row.getByRole('link',{name:'KT →',exact:true}).getAttribute('href'),origin);
  kt.searchParams.set('p','KT-XP-2605');
  await page.goto(kt.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.getElementById('plan-select')?.value==='KT-XP-2605');
  assert.notEqual(await page.locator('#plan-select').inputValue(),defaults.KT,'직접 고른 37,000원 요금제를 덮어쓰지 않습니다.');
  await page.goto(origin+'/rates.html?tab=mobile&mode=direct&c=SKT',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>[...document.getElementById('device-select').options].some(o=>o.value==='SKT-XD-3065'));
  await page.locator('#device-select').evaluate(node=>{node.value='SKT-XD-3065';node.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForFunction(()=>document.getElementById('plan-select')?.value==='SKT-XP-969');
}

async function checkLowData(page) {
  await page.goto(origin+'/deokcheon-mvno.html',{waitUntil:'domcontentloaded'});
  await page.getByRole('link',{name:/5GB 미만 요금제 보기/}).click();
  await page.locator('#mvno-plan-picker-backdrop').waitFor({state:'visible'});
  const filter=page.locator('[data-mvno-filter-group="data"][data-mvno-filter-value="lt5"]');
  assert.equal(await filter.getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#mvno-provider').inputValue(),'all');
  const cards=await page.locator('#mvno-plan-picker-list .plan-option-card strong').allTextContents();
  assert.deepEqual(cards.sort(),['테스트 3GB','테스트 500MB','이야기 데이터 1GB+','이야기안심 1GB+','이야기 라이트 100분 4.5GB+','요금걱정 제로 이야기 4.5GB+'].sort(),'5GB 미만 기본 데이터 및 신규 이야기모바일 상품을 모두 포함하고 5GB 이상·일 단위 상품은 제외해야 합니다.');
}

async function checkMvnoDataBuckets(page){
  // A different query forces a fresh document before the next shared-card test.
  await page.goto(origin+'/rates.html?tab=mvno&src=test-data-buckets',{waitUntil:'domcontentloaded'});
  const mode=page.locator('[data-mvno-mode="all"]');
  await mode.click();
  const grid=page.locator('#mvno-all-grid');
  const filter=(group,value)=>grid.locator('[data-mvno-filter-group="'+group+'"][data-mvno-filter-value="'+value+'"]');
  const provider=grid.locator('#mvno-provider');
  await provider.locator('option[value="FREETKT"]').waitFor({state:'attached'});
  await filter('network','KT').click();
  await provider.selectOption('FREETKT');
  await filter('data','30to50').click();
  assert.equal(await grid.locator('#mvno-sort').inputValue(),'data-fit');
  assert.match(await grid.locator('#mvno-filter-count').textContent(),/데이터 30~49GB.*3개 요금제/);
  const open=grid.locator('#mvno-plan-picker-open');
  const close=grid.locator('#mvno-plan-picker-close');
  const cards=grid.locator('#mvno-plan-picker-list .plan-option-card');
  const ids=()=>cards.evaluateAll(nodes=>nodes.map(node=>node.dataset.planId));
  await open.click();
  await cards.first().waitFor({state:'visible'});
  assert.deepEqual(await ids(),['FREETKT-TEST-30B','FREETKT-TEST-30A','FREETKT-TEST-40'],'30GB 우선, 같은 용량은 현재 요금 낮은 순; 29GB/50GB/매일 추가 제외');
  await close.click();
  await filter('qos','5Mbps').click();
  await filter('price','unlimited').click();
  assert.equal(await filter('data','30to50').getAttribute('aria-pressed'),'true');
  await open.click();
  assert.deepEqual(await ids(),['FREETKT-TEST-30B','FREETKT-TEST-30A'],'통신망·데이터 구간·QoS·무제한 조건 교집합');
  await close.click();
  await filter('price','all').click();
  await filter('qos','all').click();
  await filter('data','daily').click();
  await open.click();
  assert.deepEqual((await ids()).sort(),['FREETKT-TEST-DAILY','FREETKT-TEST-MIX'].sort(),'일 단위 데이터는 매일 제공에서 검색');
  await close.click();
  await filter('data','50to100').click();
  await open.click();
  assert.deepEqual(await ids(),['FREETKT-TEST-50']);
  await close.click();
  const cases=await page.evaluate(()=>{
    const api=window.WoongbiMvnoDisplay;
    return ['500MB','4.5GB','5GB','9.9GB','10GB','20GB','29.9GB','30GB+5Mbps 무제한','49.9GB','50GB','100GB','1TB','매일 2GB','11GB+일2GB','2GB/일','무제한','최대 5Mbps'].map(data=>{
      return ['lt5','5to10','10to20','20to30','30to50','50to100','gte100','daily'].filter(bucket=>api.matchesDataBucket({data},bucket));
    });
  });
  assert.deepEqual(cases,[['lt5'],['lt5'],['5to10'],['5to10'],['10to20'],['20to30'],['20to30'],['30to50'],['30to50'],['50to100'],['gte100'],['gte100'],['daily'],['daily'],['daily'],[],[]]);
  assert(await grid.locator('[data-mvno-filter-group="data"]').evaluateAll(buttons=>buttons.every(b=>{const r=b.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.width>0;})),'데이터 구간 버튼이 모바일 화면에서 잘리지 않아야 합니다.');
  await grid.locator('#mvno-filter-reset').click();
  assert.equal(await filter('data','all').getAttribute('aria-pressed'),'true');
  assert.equal(await grid.locator('#mvno-sort').inputValue(),'source');
  console.log('MVNO data bucket PASS: 30GB, exact boundaries, price/QoS intersection, daily, reset, fit');
}

async function checkGrowth(page){
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await dismissTelecomNotice(page);
  await page.evaluate(()=>{
    const at=Date.now();
    localStorage.setItem('wb_growth_recent_v1',JSON.stringify([
      {title:'최근 휴대폰 테스트',kind:'휴대폰',url:'/rates.html?tab=mobile&mode=direct&c=SKT&d=SKT-XD-3065&p=SKT-XP-969',at},
      {title:'최근 알뜰폰 테스트',kind:'알뜰폰',url:'/rates.html?tab=mvno&mp=FREETKT-202611-7G&mprov=FREETKT',at},
      {title:'온라인 특가 테스트',kind:'다이렉트',url:'/direct/',at}
    ]));
    localStorage.setItem('wb_rental_recent_v1',JSON.stringify([{id:'clover-2255',name:'최근 렌탈 테스트',brand:'코웨이',minMonthly:20000}]));
  });
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('.wb-recent-panel').count(),0,'Homepage must not display cross-channel history');
  assert.equal(await page.locator('#home-other-products a[href^="/direct/"]').count(),0,'Homepage product hub no longer links to Woongbi Direct');
  await page.locator('#wb-search-open').click();
  await page.locator('#wb-search-input').fill('부모님폰');
  await page.locator('#wb-search-results a[href*="purpose=senior"]').waitFor();
  await page.locator('#wb-search-input').fill('인터넷만');
  await page.locator('#wb-search-results a[href*="qt=none"]').waitFor();
  await page.locator('#wb-search-close').click();
  await page.goto(origin+'/direct/',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('.wb-recent-panel').count(),0,'Direct must not display store history');
  assert.equal(await page.locator('#sort option[value="average12"]').count(),0);
  assert(!/12개월 월평균/.test(await page.locator('#plans').textContent()));
  await page.locator('#sort').selectOption('price');
  const cards=page.locator('#plans .plan');
  const prices=await cards.evaluateAll(nodes=>nodes.map(node=>Number(node.dataset.price)));
  assert(prices.length>0&&prices.every(Number.isFinite));
  assert.deepEqual(prices,[...prices].sort((a,b)=>a-b));
  assert.equal(await cards.getByRole('link',{name:'온라인 가입신청',exact:true}).count(),prices.length);
  assert.equal(await page.locator('a.tip-callout').getAttribute('href'),'/direct/tip/');
  assert.match(await page.locator('a.tip-callout').textContent(),/할인 종료일과 상품별 조건/);
  assert.doesNotMatch(await page.locator('a.tip-callout').textContent(),/185일 유지/);
  const speed=await page.locator('#qos option').nth(1).getAttribute('value');if(speed){await page.locator('#qos').selectOption(speed);const visible=await page.locator('#plans .plan:visible').evaluateAll(cards=>cards.map(x=>x.dataset.qos));assert(visible.length>0&&visible.every(x=>x===speed));}
  await page.goto(origin+'/rates.html?tab=mobile&mode=direct&c=SKT',{waitUntil:'domcontentloaded'});
  const recent=page.locator('[data-panel="mobile"] [data-recent-tab="mobile"]');
  await recent.waitFor({state:'visible'});
  assert.match(await recent.innerText(),/최근 휴대폰 테스트/);
  assert.doesNotMatch(await recent.innerText(),/최근 알뜰폰 테스트|최근 렌탈 테스트|온라인 특가 테스트/);
  await recent.getByRole('button',{name:'기록 지우기'}).click();
  assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('wb_rental_recent_v1')).some(x=>x.id==='clover-2255')),'Clearing handset history must preserve rental history');
  await page.locator('#device-browser-search').fill('A18');
  const card=page.locator('#device-browser-list .device-browser-card').filter({hasText:'갤럭시 A18'}).first();
  await card.locator('.wb-compare-trigger').click();
  await page.waitForFunction(()=>document.querySelectorAll('#wb-carrier-results .wb-compare-card').length===3&&!document.querySelector('#wb-carrier-results').textContent.includes('견적 계산 중'));
  assert.equal(await page.locator('#wb-carrier-results .wb-compare-card').count(),3);
  assert(await page.locator('#wb-carrier-results .wb-compare-card').first().locator('a').count()>0,'SKT actual server quote fixture is required');
  await page.locator('#wb-carrier-close').click();
  await page.goto(origin+'/rates.html?tab=mvno&mvnoData=lt5',{waitUntil:'domcontentloaded'});
  await page.locator('#mvno-plan-picker-backdrop').waitFor({state:'visible'});
  await page.locator('#mvno-plan-picker-close').click();
  await page.locator('[data-mvno-filter-group="qos"][data-mvno-filter-value="1Mbps"]').click();
  await page.locator('#mvno-sort').selectOption('average12');
  assert.equal(await page.locator('#mvno-sort').inputValue(),'average12');
  await page.locator('#mvno-plan-picker-open').click();
  const texts=await page.locator('#mvno-plan-picker-list .plan-option-card').allTextContents();
  assert(texts.length>0&&texts.every(t=>t.includes('QoS 소진 후 최대 1Mbps')));
  await page.locator('#mvno-plan-picker-close').click();
  const mvnoRecent=page.locator('[data-panel="mvno"] [data-recent-tab="mvno"]');
  assert.match(await mvnoRecent.textContent(),/최근 알뜰폰 테스트/);
  assert.doesNotMatch(await mvnoRecent.textContent(),/최근 휴대폰 테스트|최근 렌탈 테스트|온라인 특가 테스트/);
  await page.locator('#mvno-plan-picker-open').click();
  await page.locator('#mvno-plan-picker-list .plan-option-card').filter({hasText:'테스트 3GB'}).click();
  const savings=page.locator('[data-saving-kind="mvno"]');await savings.waitFor({state:'visible'});
  await savings.locator('summary').click();await savings.locator('input').fill('55000');
  const savingText=await savings.locator('[data-saving-result]').innerText();
  assert.match(savingText,/48,500원 절약/);assert.match(savingText,/43,500원 절약/);assert.match(savingText,/522,000원 절약/);
  await page.locator('#mvno-plan-picker-open').click();
  const old=page.locator('[data-mvno-filter-group="qos"][data-mvno-filter-value="all"]');
  await page.locator('#mvno-plan-picker-close').click();await old.click();
  await page.locator('#mvno-plan-picker-open').click();await page.locator('#mvno-plan-picker-list .plan-option-card').filter({hasText:'테스트 500MB'}).click();
  assert.match(await savings.locator('[data-saving-result]').innerText(),/연간 비교는 표시하지 않습니다/);
  await page.goto(origin+'/rental/#products',{waitUntil:'domcontentloaded'});
  const rentalNotice=page.locator('#rental-ai-call-notice');
  if(await rentalNotice.isVisible()) await rentalNotice.locator('[data-hide-today]').click();
  await page.locator('#recent-grid .recent-card').first().waitFor();
  assert.match(await page.locator('#recent-grid').innerText(),/최근 렌탈 테스트/);
  assert.equal(await page.locator('.wb-recent-panel').count(),0,'Rental uses its own existing cards only');
  console.log('Growth journey PASS: direct average sort and QoS, handset comparison, combined MVNO filters');
}
async function checkDirectEnrollment(page,directNavigations) {
  await page.goto(origin+'/direct/',{waitUntil:'domcontentloaded'});
  const cards=page.locator('#plans .plan');
  const rows=await cards.evaluateAll(nodes=>nodes.map(card=>({
    id:card.querySelector('a.outbound')?.dataset.plan,
    href:card.querySelector('a.outbound')?.getAttribute('href'),
    monthly:card.querySelector('.cost > strong')?.textContent,
    after:card.querySelector('.after-price > b')?.textContent,
    title:card.querySelector('h3')?.textContent,
    net:card.dataset.net,
    price:card.dataset.price
  })));
  const won=v=>'월 '+Number(v).toLocaleString('ko-KR')+'원';
  assert.equal(rows.length,directCatalog.count,'자동갱신된 공식 스냅샷과 공개 카드 수가 일치해야 합니다.');
  assert.equal(rows.length,directCatalog.plans.length);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length,'공개 가입 링크의 요금제 ID가 중복되었습니다.');
  const byId=new Map(directCatalog.plans.map(plan=>['eyagi-'+plan.id,plan]));
  for(const row of rows){
    const plan=byId.get(row.id);
    assert(plan,'공식 스냅샷에 없는 가입 링크: '+row.id);
    assert.equal(row.title,plan.name);
    assert.equal(row.net,plan.net);
    assert.equal(Number(row.price),plan.price);
    assert.equal(row.monthly,won(plan.price));
    assert.equal(row.after,won(plan.after));
    const url=new URL(row.href);
    assert.equal(url.origin,'https://www.eyagi.co.kr');
    assert.equal(url.pathname,'/ReJoin/userType.php');
    assert.deepEqual(Object.fromEntries(url.searchParams),{offset_type:'02',comm_code:plan.comm_code,mno_gubun:plan.mno_gubun,agent_code:'GHS0251'});
  }
  assert(await page.locator('a[href="/freet/apply/"]').first().isVisible(),'프리티의 별도 온라인 접수 경로를 유지해야 합니다.');
  assert.equal(await cards.locator('button.direct-share-btn').count(),rows.length,'every current Direct plan can be shared');
  const target=rows[0], targetCard=cards.filter({has:page.locator('a.outbound[data-plan="'+target.id+'"]')});
  await page.evaluate(()=>{navigator.clipboard.writeText=async value=>{window.wbCopiedDirect=value;};});
  await targetCard.locator('button.direct-share-btn').click();
  await targetCard.getByText('링크가 복사됐어요. 카카오톡·문자에 붙여넣으세요.').waitFor();
  const shared=new URL(await page.evaluate(()=>window.wbCopiedDirect));
  assert.equal(shared.origin,origin);assert.equal(shared.pathname,'/direct/');assert.equal(shared.hash,'#direct-results');
  assert.deepEqual(Object.fromEntries(shared.searchParams),{plan:target.id});
  await page.goto(shared.href,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#plans .plan:visible').count(),1);
  assert(await targetCard.isVisible());assert.equal(await targetCard.locator('.after-price b').textContent(),target.after);
  await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('denied');};document.execCommand=()=>false;});
  await targetCard.locator('button.direct-share-btn').click();
  assert.equal(await targetCard.getByRole('textbox',{name:'공유할 요금제 링크'}).inputValue(),shared.href);
  assert(await targetCard.evaluate(el=>{const b=el.getBoundingClientRect();return b.left>=-1&&b.right<=innerWidth+1;}));
  await page.locator('#direct-reset').click();assert.equal(await page.locator('#plans .plan:visible').count(),rows.length);assert(!new URL(page.url()).searchParams.has('plan'));
  const missing=new URL(shared);missing.searchParams.set('plan','eyagi-0000000000000000');
  await page.goto(missing.href,{waitUntil:'domcontentloaded'});await page.getByText(/공유받은 요금제를 찾을 수 없습니다/).waitFor();assert.equal(await page.locator('#plans .plan:visible').count(),0);
  await page.locator('#direct-empty-reset').click();assert.equal(await page.locator('#plans .plan:visible').count(),rows.length);
  await page.goto(shared.href,{waitUntil:'domcontentloaded'});
  const expected=new URL(target.href).href;
  const mark=directNavigations.length;
  await targetCard.locator('a.outbound').click();
  await page.waitForURL(url=>url.href===expected);
  await page.getByRole('heading',{name:'SMOKE: 가입 링크 확인 (실제 신청 없음)'}).waitFor();
  assert.deepEqual(directNavigations.slice(mark),[expected],'실제 링크 클릭은 선택한 공식 제휴 가입 유형 경로로만 이동합니다.');
  console.log('Direct enrollment PASS: catalog/card price pairs, plan IDs and exact GET route; no live provider request or submission');
}

async function checkOtherPlanShare(page) {
  await page.goto(origin+'/rates.html?tab=mvno#mvno-other-feature',{waitUntil:'domcontentloaded'});
  const list=page.locator('#mvno-other-results');
  const variants=list.locator('.mvno-other-card[data-plan-id^="KTM-TEST-100"]');
  await page.locator('#mvno-other-provider option[value="KTM-TEST"]').waitFor({state:'attached'});
  await page.locator('#mvno-other-provider').selectOption('KTM-TEST');
  await page.locator('#mvno-other-search').fill('M 프리미엄 100GB');
  await variants.first().waitFor({state:'visible'});
  assert.equal(await variants.count(),3);
  const chosen=list.locator('[data-plan-id="KTM-TEST-100-MILLI"]');
  const copy=chosen.getByRole('button',{name:'M 프리미엄 100GB(밀리의서재) 링크 복사'});
  await page.evaluate(()=>{navigator.clipboard.writeText=async value=>{window.wbCopiedPlan=value;};});
  await copy.click();
  await chosen.getByText('링크가 복사됐어요. 카카오톡·문자에 붙여넣으세요.').waitFor();
  const shared=new URL(await page.evaluate(()=>window.wbCopiedPlan));
  assert.equal(shared.origin,origin);
  assert.deepEqual(Object.fromEntries(shared.searchParams),{tab:'mvno',otherPlan:'KTM-TEST-100-MILLI',otherProvider:'KTM-TEST'});
  await page.goto(shared.href,{waitUntil:'domcontentloaded'});
  await chosen.waitFor({state:'visible'});
  assert.equal(await list.locator('.mvno-other-card').count(),1);
  assert.match(await chosen.locator('.other-readable-price').innerText(),/39,900원/);
  assert.equal(await chosen.locator('.mvno-other-plan-apply').count(),1);
  assert.equal(await chosen.locator('.mvno-other-plan-visit').count(),1);
  assert.equal(await chosen.locator('a[href="tel:0513437677"]').count(),1);
  await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('denied');};document.execCommand=()=>false;});
  await copy.click();
  const manual=chosen.getByRole('textbox',{name:'공유할 요금제 링크'});
  await manual.waitFor({state:'visible'});
  assert.equal(await manual.inputValue(),shared.href);
  assert(await chosen.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1;}),'공유 카드가 화면 너비를 벗어납니다.');
  await page.locator('#mvno-other-reset').click();
  assert(await list.locator('.mvno-other-card').count()>1);
  assert(!new URL(page.url()).searchParams.has('otherPlan'));
  shared.searchParams.set('otherPlan','KTM-TEST-MISSING');
  await page.goto(shared.href,{waitUntil:'domcontentloaded'});
  await page.getByText(/공유받은 요금제를 찾을 수 없습니다/).waitFor();
  assert.equal(await list.locator('.mvno-other-card').count(),0,'없는 상품으로 들어올 경우 다른 상품을 대신 표시하지 않습니다.');
  console.log('MVNO card share PASS: exact variant, clipboard, manual fallback, removed product, reset, existing actions');
}

async function checkOtherDataBuckets(page) {
  await page.goto(origin+'/rates.html?tab=mvno&src=test-other-data#mvno-other-feature',{waitUntil:'domcontentloaded'});
  const root=page.locator('#mvno-other-feature');
  await root.locator('#mvno-other-provider option[value="KTM-TEST"]').waitFor({state:'attached'});
  await root.locator('#mvno-other-provider').selectOption('KTM-TEST');
  await root.locator('#mvno-other-network').selectOption('KT');
  const group=(key)=>root.locator('[data-mvno-other-usage="'+key+'"]');
  const price=(key)=>root.locator('[data-mvno-other-price="'+key+'"]');
  const cards=root.locator('#mvno-other-results .mvno-other-card');
  const ids=()=>cards.evaluateAll(nodes=>nodes.map(node=>node.dataset.planId));
  await group('30to50').click();
  assert.equal(await root.locator('#mvno-other-sort').inputValue(),'data-fit');
  assert.deepEqual(await ids(),['KTM-TEST-30B','KTM-TEST-30A','KTM-TEST-40']);
  await price('under10').click();
  assert.equal(await group('30to50').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await ids(),['KTM-TEST-30B','KTM-TEST-40']);
  await price('all').click();
  await group('daily').click();
  assert.deepEqual(await ids(),['KTM-TEST-DAILY']);
  await group('50to100').click();
  assert.deepEqual(await ids(),['KTM-TEST-50']);
  await group('gte100').click();
  assert.equal(await cards.count(),3);
  assert(await root.locator('[data-mvno-other-usage],[data-mvno-other-price]').evaluateAll(nodes=>nodes.every(b=>{const r=b.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.width>0;})),'간편 데이터 버튼이 화면에서 잘리지 않습니다.');
  await root.locator('#mvno-other-reset').click();
  assert.equal(await group('all').getAttribute('aria-pressed'),'true');
  assert.equal(await price('all').getAttribute('aria-pressed'),'true');
  assert.equal(await root.locator('#mvno-other-sort').inputValue(),'recommend');
  console.log('Easy MVNO data bucket PASS: exact range, price and network intersection, daily, sort, reset, fit');
}

async function checkSearchDeepLink(page) {
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await dismissTelecomNotice(page);
  await page.locator('#wb-search-open').click();
  await page.locator('#wb-search-input').fill('테스트 3GB');
  const link=page.locator('#wb-search-results a.wb-search-result-link').filter({hasText:'테스트 3GB'}).first();
  await link.waitFor();
  const href=new URL(await link.getAttribute('href'),origin);
  assert.equal(href.pathname,'/rates.html');
  assert.equal(href.searchParams.get('tab'),'mvno');
  assert.equal(href.searchParams.get('mp'),'FREETKT-TEST-THROTTLE');
  await link.click();
  await page.waitForURL(u=>u.pathname==='/rates.html'&&u.searchParams.get('mp')==='FREETKT-TEST-THROTTLE');
  const card=page.locator('#mvno-plan-picker-list [data-plan-id="FREETKT-TEST-THROTTLE"].wb-search-target');
  await card.waitFor({state:'visible'});
  assert.equal(await page.locator('[data-mvno-mode="all"]').getAttribute('class').then(x=>x.includes('active')),true,'통합검색 요금제는 전체 요금제 상세 검색으로 열려야 합니다.');
  await page.goto(origin+'/rates.html?tab=mvno&mp=FREETKT-TEST-THROTTLE&mprov=FREETKT',{waitUntil:'domcontentloaded'});
  await page.locator('#mvno-plan-picker-list [data-plan-id="FREETKT-TEST-THROTTLE"].wb-search-target').waitFor({state:'visible'});
  console.log('Search deep link PASS: unified search result opens the matching plan card with a highlight');
}

async function checkRentInstall(page) {
  await page.goto(origin+'/rental/#products',{waitUntil:'domcontentloaded'});
  const rentalNotice=page.locator('#rental-ai-call-notice');
  if(await rentalNotice.isVisible()) await rentalNotice.locator('[data-hide-today]').click();
  await page.locator('#product-grid .catalog-card').first().waitFor();
  const search=page.locator('#catalog-search');
  await search.fill('CHP-7211N_V2');
  await page.locator('#product-grid [data-compare-product="clover-2255"]').click();
  await search.fill('CHP-6340L');
  await page.locator('#product-grid [data-compare-product="clover-1933"]').click();
  await page.locator('#open-compare').click();
  const compare=page.locator('#compare-modal.open');
  await compare.waitFor();
  const select=compare.locator('#compare-condition');
  const choice=await select.locator('option').evaluateAll(options=>options.find(o=>/60개월.*방문관리/.test(o.textContent))?.value);
  assert(choice!=null,'두 상품을 60개월 방문관리 조건으로 비교할 수 있어야 합니다.');
  await select.selectOption(choice);
  assert.match(await compare.getByRole('row').filter({hasText:'계약기간 총 예상 렌탈료'}).textContent(),/월요금 × 60개월/);
  await compare.locator('.compare-links a[href*="clover-2255"]').click();
  const url=new URL(page.url());
  assert.equal(url.searchParams.get('term'),'60');
  assert.match(url.searchParams.get('mgmt')||'',/^visit/);
  await page.locator('#generic-term button.active[data-value="60"]').waitFor();
  await page.getByRole('button',{name:/설치 신청.*설치주소 필요/}).first().click();
  const dialog=page.locator('#rental-apply-dialog[open]');
  await dialog.waitFor();
  assert.equal(await dialog.locator('#rental-apply-address').getAttribute('required'),'');
  assert.equal(await dialog.locator('#rental-third-party-consent').getAttribute('required'),'');
  await dialog.getByRole('button',{name:'신청서 닫기'}).click();
}

async function checkMobileEntryModes(browser) {
  const context=await browser.newContext({viewport:{width:375,height:812},deviceScaleFactor:1,serviceWorkers:'block'});
  try {
    const {blockedForms}=await wireFixtures(context);
    const page=await context.newPage();
    for(const width of [320,375,390,1280]){
      await page.setViewportSize({width,height:width===1280?900:812});
      await page.goto(origin+'/rates.html?tab=mobile',{waitUntil:'domcontentloaded'});
      const entry=page.locator('#mobile-easy-intro');
      const direct=entry.locator('[data-mobile-mode="direct"]'),quick=entry.locator('[data-mobile-mode="quick"]'),purpose=entry.locator('[data-mobile-mode="purpose"]');
      await entry.waitFor({state:'visible'});
      await page.locator('#direct-mobile-grid').waitFor({state:'visible'});
      assert.equal(await entry.locator('.wb-mobile-entry-primary > button').count(),2);
      assert.match(await direct.textContent(),/기종으로 찾기/);
      assert.match(await quick.textContent(),/월 예산으로 찾기/);
      const layout=await entry.evaluate(e=>{
        const buttons=[...e.querySelectorAll('.wb-mobile-entry-primary button')];
        const boxes=buttons.map(b=>b.getBoundingClientRect());
        const els=[...buttons,...buttons.flatMap(b=>[...b.querySelectorAll('strong,small')]),e.querySelector('.wb-mobile-entry-secondary')];
        return {fits:els.every(n=>{const r=n.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1&&n.scrollWidth<=n.clientWidth+2}),sameRow:Math.abs(boxes[0].top-boxes[1].top)<2,touch:boxes.every(r=>r.height>=64),beforeSecondary:boxes.every(r=>r.bottom<=e.querySelector('.wb-mobile-entry-secondary').getBoundingClientRect().top+1),beforeConsult:e.getBoundingClientRect().bottom<=document.querySelector('.mobile-consult-entry').getBoundingClientRect().top+1};
      });
      assert(Object.values(layout).every(Boolean),'primary entry layout '+width+'px: '+JSON.stringify(layout));
      assert.equal(await direct.getAttribute('aria-pressed'),'true');
      assert(await page.locator('#purpose-recommend').isHidden());
      await quick.click();await page.locator('#quick-recommend').waitFor({state:'visible'});
      assert(await page.locator('#direct-mobile-grid').isHidden());
      assert.equal(await quick.getAttribute('aria-pressed'),'true');
      assert(await page.locator('#quick-budget').isVisible());
      await purpose.click();await page.locator('#purpose-recommend').waitFor({state:'visible'});
      assert(await page.locator('#quick-recommend').isHidden());
      assert(await page.locator('[data-purpose-category="senior"]').isVisible());
      assert.equal(await purpose.getAttribute('aria-pressed'),'true');
      await direct.click();await page.locator('#direct-mobile-grid').waitFor({state:'visible'});
      assert(await page.locator('#purpose-recommend').isHidden());
      assert(await page.locator('#device-browser').isVisible());
      assert.equal(await direct.getAttribute('aria-pressed'),'true');
      console.log('Mobile entry modes PASS '+width+'px');
    }
    await page.goto(origin+'/rates.html?tab=mobile&purpose=kids',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!document.getElementById('purpose-recommend').hidden&&document.querySelector('[data-purpose-category="kids"]').classList.contains('active'));
    assert.deepEqual(blockedForms,[]);
  } finally {await context.close();}
}

async function checkMobileQuickPaths(browser) {
  const context=await browser.newContext({viewport:{width:320,height:640},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  try {
    await wireFixtures(context);
    const page=await context.newPage();
    const routes=[
      ['/rates.html','tab','mobile','mode','direct'],
      ['/rates.html','tab','mobile','purpose','senior'],
      ['/rates.html','tab','internet'],
    ];
    for(const width of [320,375,390,430]){
      const height=width===320?640:844;
      await page.setViewportSize({width,height});
      await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await dismissTelecomNotice(page);
      const forensic=page.locator('.wb-header-forensic'), cert=page.locator('.wb-header-preconsent');
      await forensic.waitFor();
      const fBox=await forensic.boundingBox(), cBox=await cert.boundingBox();
      assert(fBox&&cBox&&fBox.x>=-1&&fBox.x+fBox.width<=cBox.x+1&&cBox.x+cBox.width<=width+1&&Math.abs(fBox.y-cBox.y)<2&&fBox.height>=44,'forensic and KAIT must fit in the same row at '+width+'px: '+JSON.stringify({fBox,cBox}));
      assert.equal(await forensic.getAttribute('href'),'/forensic/');
      assert.match(await cert.getAttribute('href'),/ictmarket\.or\.kr:8443\/precon\//);
      const nav=page.locator('#home-mobile-paths');
      await nav.waitFor();
      const links=nav.locator('a');
      assert.equal(await links.count(),4,'four separate direct paths on mobile');
      const layout=await page.evaluate(()=>{
        const rect=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,width:r.width}};
        const within=(child,parent)=>{const c=rect(child),p=rect(parent);return c.left>=p.left-2&&c.right<=p.right+2&&child.scrollWidth<=child.clientWidth+2};
        const nav=document.querySelector('#home-mobile-paths');
        const promo=document.querySelector('#wb-yearend');
        const cards=[...promo.querySelectorAll('.wb-yearend-kids')];
        return {
          nav:rect(nav),promo:rect(promo),
          links:[...nav.querySelectorAll('a')].map(a=>({rect:rect(a),fits:within(a,nav),font:parseFloat(getComputedStyle(a).fontSize)})),
          cards:cards.map(a=>{
            const price=a.querySelector('.wb-yearend-pick-price');
            const cta=a.querySelector('.wb-yearend-pick-link');
            return {
              rect:rect(a),price:rect(price),cta:rect(cta),
              font:parseFloat(getComputedStyle(price).fontSize),
              text:a.innerText,
              href:a.getAttribute('href'),
              fits:[...a.querySelectorAll('strong,small,.wb-yearend-pick-price,.wb-yearend-pick-link,.wb-yearend-pick-top')].every(x=>within(x,a)&&rect(x).height>0),
              smallFont:[...a.querySelectorAll('small')].every(x=>parseFloat(getComputedStyle(x).fontSize)>=14)
            };
          })
        };
      });
      assert(layout.nav.top>=0&&layout.nav.bottom<=layout.promo.top+1,'quick paths before the full promotion');
      for(const a of layout.links){
        assert(a.fits&&a.rect.left>=-1&&a.rect.right<=width+1&&a.rect.height>=44&&a.font>=16,'quick path must fit: '+JSON.stringify(a));
        assert(a.rect.bottom<=height-60,'all four quick paths must be reachable in the first mobile screen');
      }
      assert.equal(layout.cards.length,2);
      for(const [i,card] of layout.cards.entries()){
        assert(card.fits&&card.smallFont&&card.font>=21&&card.rect.left>=-1&&card.rect.right<=width+1,'unclipped kids card: '+JSON.stringify(card));
        assert(card.text.includes(i===0?'22,000원':'28,000원')&&card.text.includes('가입일 기준 만 12세 이하')&&card.text.includes('24개월 약정')&&card.text.includes('공시지원')&&card.text.includes('추가지원')&&card.text.includes('기기값 0원'),'both prices, age, contract and details remain visible');
        assert.equal(new URL(card.href,origin).searchParams.get('purpose'),'kids');
        assert.equal(new URL(card.href,origin).searchParams.get('c'),i===0?'LGU+':'KT');
        assert(card.price.bottom<=card.cta.top+1,'price precedes the quote route');
      }
      if(width>=375){
        assert(Math.abs(layout.cards[0].rect.top-layout.cards[1].rect.top)<2,'kids offers are side by side at 375px and above');
        assert(layout.cards.every(a=>a.price.bottom<=height-60),'both monthly prices visible on ordinary phone screens');
      }
      for(const [i,route] of routes.entries()){
        const url=new URL(await links.nth(i).getAttribute('href'),origin);
        assert.equal(url.pathname,route[0]);
        assert.equal(url.searchParams.get(route[1]),route[2]);
        if(route[3])assert.equal(url.searchParams.get(route[3]),route[4]);
      }
      assert.equal(await links.nth(3).getAttribute('href'),'https://naver.me/xLNYT8fk');
      assert.equal(await links.nth(3).getAttribute('target'),'_blank');
      console.log('Mobile quick paths PASS '+width+'px: four visible paths, full kids terms and uncut price cards');
    }
    // Click each real internal route at a common phone width; no consultation form submit.
    for(const [i,route] of routes.entries()){
      await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await dismissTelecomNotice(page);
      await page.locator('#home-mobile-paths a').nth(i).click();
      await page.waitForURL(u=>u.pathname===route[0]&&u.searchParams.get(route[1])===route[2]&&(!route[3]||u.searchParams.get(route[3])===route[4]));
    }
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await dismissTelecomNotice(page);
    await page.locator('.wb-header-forensic').click();
    await page.waitForURL(u=>u.pathname==='/forensic/');
    await page.setViewportSize({width:1280,height:900});
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await dismissTelecomNotice(page);
    assert(await page.locator('#home-mobile-paths').isHidden(),'desktop does not duplicate navigation');
    assert(await page.locator('.wb-header-forensic').isHidden()&&await page.locator('.wb-forensic-menu').isVisible(),'desktop preserves its forensic navigation');
    assert(await page.locator('.wb-yearend-kids-next a').isVisible(),'desktop keeps the original store map');
  } finally { await context.close(); }
}

async function checkBillDiagnosis(browser) {
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
    await wireFixtures(context);
    // Fixture catalog date is frozen only for this local test. Production uses the current browser date.
    await context.addInitScript(stamp=>{Date.now=()=>stamp;},Date.parse(directCatalog.date+'T12:00:00+09:00'));
    const page=await context.newPage();
    await page.setViewportSize({width:390,height:844});
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await dismissTelecomNotice(page);
    await page.locator('a.wb-keep-phone').click();
    await page.waitForURL(u=>u.pathname==='/rates.html'&&u.hash==='#wb-bill-diagnosis');
    const root=page.locator('#wb-bill-diagnosis');
    await root.waitFor();
    assert(await root.locator('details').evaluate(e=>e.open),'homepage diagnosis link opens the form');
    await root.locator('#wb-bill-carrier').selectOption('SKT');
    const input=root.locator('#wb-bill-current'), data=root.locator('#wb-bill-data'), run=root.locator('#wb-bill-run'), result=root.locator('#wb-bill-results');
    await input.fill('55,000원');
    await data.selectOption('5');
    const recorded=await page.evaluate(()=>[JSON.stringify(localStorage),JSON.stringify(sessionStorage)]);
    await run.click();
    await result.locator('article').first().waitFor();
    assert.match(await result.textContent(),/8,800원/);
    assert.match(await result.textContent(),/46,200원 낮음/);
    const requestData=await page.evaluate(()=>[JSON.stringify(localStorage),JSON.stringify(sessionStorage)]);
    assert.deepEqual(requestData,recorded,'diagnosis input is not stored');
    for(const width of [320,375,390]){
      await page.setViewportSize({width,height:844});
      const layout=await root.evaluate(node=>{
        const bounds=node.getBoundingClientRect();
        return [...node.querySelectorAll('select,input,button,article')].map(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,container:[bounds.left,bounds.right]}));
      });
      assert(layout.every(x=>x.left>=-1&&x.right<=width+1&&x.left>=x.container[0]-1&&x.right<=x.container[1]+1&&x.width>0&&x.height>=44),'diagnosis layout at '+width+'px: '+JSON.stringify(layout));
    }
    await input.fill('abc');await run.click();
    assert.match(await root.locator('#wb-bill-status').textContent(),/숫자로 입력/);
    assert.equal(await result.locator('article').count(),0);
    await input.fill('');await data.selectOption('');await run.click();
    assert.match(await root.locator('#wb-bill-status').textContent(),/추천하지 않아요/);
    await data.selectOption('20');await run.click();await result.locator('article').first().waitFor();
    assert.equal(await result.locator('article').count(),3);
    assert.doesNotMatch(await result.textContent(),/ 낮음| 높음/);
    const matchName=await result.locator('h4').first().textContent();
    const matchPlan=directCatalog.plans.find(p=>p.name===matchName);
    const link=result.locator('article').first().getByRole('link',{name:'이 요금제 상세·가입 조건 보기 →'});
    const exact=new URL(await link.getAttribute('href'),origin);
    assert.equal(exact.searchParams.get('plan'),'eyagi-'+matchPlan.id);assert.equal(exact.searchParams.get('src'),'bill-diagnosis');
    assert.equal(exact.searchParams.size,2,'diagnosis inputs must never be included in link');
    await link.click();await page.waitForURL(u=>u.pathname==='/direct/'&&u.searchParams.get('plan')==='eyagi-'+matchPlan.id);
    assert.equal(await page.locator('#plans .plan:visible').count(),1);assert.equal(await page.locator('#plans .plan:visible h3').textContent(),matchName);

    console.log('Bill diagnosis PASS: actual published catalog, privacy, optional inputs and 320/375/390px layouts');
  } finally {await context.close()}
}

async function checkStudyphoneSingleConsult(page) {
  await page.goto(origin+'/rates.html?tab=studyphone',{waitUntil:'domcontentloaded'});
  const panel=page.locator('[data-panel="studyphone"]');
  const cards=panel.locator('#studyphone-plan-list .studyphone-plan-card');
  const apply=panel.locator('[data-store-selected-apply="studyphone"]');
  await cards.nth(1).waitFor({state:'visible'});
  await apply.waitFor({state:'visible'});
  assert.equal(await cards.count(),2);
  assert.equal(await panel.locator('#studyphone-plan-list .store-apply-btn').count(),0,'상품마다 상담 버튼을 붙이지 않습니다.');
  assert.equal(await apply.count(),1);
  assert.equal(await apply.textContent(),'선택한 요금제로 상담신청');
  await cards.nth(1).click();
  assert.equal(await panel.locator('#studyphone-plan').inputValue(),'STUDY-TEST-100');
  assert.equal(await panel.locator('#studyphone-plan-list .studyphone-plan-card.active').count(),1);
  assert.equal(await panel.locator('#studyphone-total').textContent(),'24,696원');
  await apply.click();
  const dialog=page.locator('#store-application-dialog');
  await dialog.waitFor({state:'visible'});
  assert.match(await dialog.locator('#store-application-title').textContent(),/테스트 공신폰 100분/);
  assert.match(await dialog.locator('#store-application-summary').textContent(),/24,696원/);
  await dialog.locator('#store-application-close').click();
  assert(await dialog.isHidden());
  assert.match(await panel.locator('.rate-actions a[href^="tel:"]').getAttribute('href'),/^tel:0513437677$/);
  assert.match(await panel.locator('.rate-actions a.kakao').getAttribute('href'),/pf\.kakao\.com/);
  assert.match(await page.locator('#rate-consult-bar .rate-consult-call').getAttribute('href'),/^tel:0513437677$/);
  assert.match(await page.locator('#rate-consult-bar .rate-consult-kakao').getAttribute('href'),/pf\.kakao\.com/);
  if(await page.evaluate(()=>matchMedia('(max-width: 600px)').matches)){
    assert(await page.locator('#rate-consult-bar .rate-consult-call').isVisible());
    assert(await page.locator('#rate-consult-bar .rate-consult-kakao').isVisible());
  }
}

async function main() {
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  try {
    await checkAICallNotices(browser);
    await checkMobileEntryModes(browser);
    await checkMobileQuickPaths(browser);
    await require('./home-forensic-header-smoke.cjs')(browser);
    await checkBillDiagnosis(browser);
    for (const profile of ['Desktop Chrome','iPhone 14']) {
      const context=await browser.newContext({...devices[profile],serviceWorkers:'block'});
      try {
        await context.addInitScript(()=>{
          window.wbMockKakaoOpen=[];
          Object.defineProperty(navigator,'share',{value:undefined});
          window.open=url=>{window.wbMockKakaoOpen.push(url);return null;};
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('test denied');}}});
        });
        const {quoteRequests,blockedForms,directNavigations,setMobileAvailable}=await wireFixtures(context);
        const page=await context.newPage();
        page.setDefaultTimeout(15000);
        const journeys=[
          ['S26 견적·상담·공유',()=>checkS26(page,quoteRequests,setMobileAvailable)],
          ['효도폰 가족 공유',()=>checkFamilyShare(page,quoteRequests,setMobileAvailable)],
          ['A18 월요금·조회 실패',()=>checkMonthlyHandsetCards(page,quoteRequests,setMobileAvailable)],
          ['기종 기본 요금제',()=>checkBudgetDefaults(page)],
          ['공신폰 단일 상담 버튼',()=>checkStudyphoneSingleConsult(page)],
          ['알뜰폰 데이터 필터',()=>checkLowData(page)],
          ['알뜰폰 데이터 구간',()=>checkMvnoDataBuckets(page)],
          ['알뜰폰 상품 개별 링크',()=>checkOtherPlanShare(page)],
          ['간편 알뜰폰 데이터 구간',()=>checkOtherDataBuckets(page)],
          ['상품 비교·이력',()=>checkGrowth(page)],
          ['공식 가입 링크 (비제출)',()=>checkDirectEnrollment(page,directNavigations)],
          ['검색 견적 연결',()=>checkSearchDeepLink(page)],
          ['렌탈 비교·신청 화면',()=>checkRentInstall(page)]
        ];
        for(const [label,run] of journeys){
          try{await run();}
          catch(error){
            // Report the failing path only; this is local fixture traffic,
            // and no customer form values, credentials or response bodies are logged.
            console.error('CUSTOMER_JOURNEY_FAILED '+JSON.stringify({profile,journey:label,path:new URL(page.url()).pathname}));
            throw error;
          }
        }
        assert.deepEqual(blockedForms,[],'화면 검사가 신청 POST를 시도해서는 안 됩니다.');
        console.log(profile+': S26 pilot/plan comparison/search/quote/visit return, family share, Deokcheon under-5GB MVNO, and rental install passed.');
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
