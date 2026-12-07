'use strict';
const assert = require('node:assert/strict');
const {chromium,devices} = require('playwright');

const origin = 'http://127.0.0.1:4173';
const provider = {id:'FREETKT',name:'프리티 KT',network:'KT'};
const mvno = {
  meta:{},providers:[provider],groups:[],recommendations:{},
  plans:[
    ['FREETKT-TEST-LIGHT','테스트 500MB','500MB',3900],
    ['FREETKT-TEST-THROTTLE','테스트 3GB','3GB+1Mbps 무제한',6500],
    ['FREETKT-TEST-BORDER','테스트 5GB','5GB',10900],
    ['FREETKT-TEST-DAILY','테스트 매일 2GB','매일 2GB',18000],
    ['FREETKT-TEST-UNLIMITED','테스트 무제한','무제한',25000]
  ].map(([id,name,data,monthly_fee])=>({id,name,data,monthly_fee,provider_id:provider.id,network:'KT',voice:'100분',sms:'100건'}))
};
const quotedMonthly = 88765;
const quote = {known:true,monthly:quotedMonthly,planFee:55000,price:900000,support:300000,principal:600000,service:55000,contractDiscount:13750,inst:{monthly:33765,fee:8000}};

async function wireFixtures(context) {
  const quoteRequests = [], blockedForms = [];
  let mobileAvailable=true;
  await context.route('**/*', route => {
    const req=route.request(), url=new URL(req.url());
    if (url.origin===origin) return route.continue();
    const cors={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type'};
    if (req.method()==='OPTIONS') return route.fulfill({status:204,headers:cors});
    if (url.hostname==='woongbi-quote-api.woongbts.workers.dev') {
      let data;
      if (url.pathname==='/quote/mobile') {
        quoteRequests.push(req.postDataJSON());
        if(!mobileAvailable)return route.fulfill({status:503,json:{ok:false},headers:cors});
        data={ok:true,quote};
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
  return {quoteRequests,blockedForms,setMobileAvailable:value=>{mobileAvailable=value;}};
}

async function checkS26(page, quoteRequests, setMobileAvailable) {
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#wb-search-open').click();
  await page.locator('#wb-search-input').fill('S26');
  const result=page.locator('#wb-search-results .wb-search-item')
    .filter({has:page.locator('strong').filter({hasText:/^(?:갤럭시 )?S26(?: 5G)?$/i})}).first();
  const carrier=result.locator('a.wb-search-carrier').first();
  await carrier.waitFor({state:'visible'});
  const link=new URL(await carrier.getAttribute('href'),origin);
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
  setMobileAvailable(true);
  await recovery.getByRole('button',{name:'같은 조건으로 다시 계산'}).click();
  await page.waitForFunction(amount=>document.getElementById('monthly-total')?.textContent.trim()===amount,quotedMonthly.toLocaleString('ko-KR')+'원');
  assert(await recovery.isHidden());
  assert(quoteRequests.some(q=>q.device_id===device&&q.plan_id===plan),'선택한 S26 견적 조건이 서버 요청에 전달되지 않았습니다.');
}

async function checkLowData(page) {
  await page.goto(origin+'/deokcheon-mvno.html',{waitUntil:'domcontentloaded'});
  await page.getByRole('link',{name:/5GB 미만 요금제 보기/}).click();
  await page.locator('#mvno-plan-picker-backdrop').waitFor({state:'visible'});
  const filter=page.locator('[data-mvno-filter-group="data"][data-mvno-filter-value="lt5"]');
  assert.equal(await filter.getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#mvno-provider').inputValue(),'all');
  const cards=await page.locator('#mvno-plan-picker-list .plan-option-card strong').allTextContents();
  assert.deepEqual(cards.sort(),['테스트 3GB','테스트 500MB'].sort(),'5GB 이상·일 단위·기본 데이터가 없는 상품을 제외해야 합니다.');
}

async function checkRentInstall(page) {
  await page.goto(origin+'/rental/#products',{waitUntil:'domcontentloaded'});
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

async function main() {
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  try {
    for (const profile of ['Desktop Chrome','iPhone 14']) {
      const context=await browser.newContext({...devices[profile],serviceWorkers:'block'});
      try {
        await context.addInitScript(()=>{
          window.wbMockKakaoOpen=[];
          window.open=url=>{window.wbMockKakaoOpen.push(url);return null;};
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('test denied');}}});
        });
        const {quoteRequests,blockedForms,setMobileAvailable}=await wireFixtures(context);
        const page=await context.newPage();
        page.setDefaultTimeout(15000);
        await checkS26(page,quoteRequests,setMobileAvailable);
        await checkLowData(page);
        await checkRentInstall(page);
        assert.deepEqual(blockedForms,[],'화면 검사가 신청 POST를 시도해서는 안 됩니다.');
        console.log(profile+': S26 quotation, Deokcheon under-5GB MVNO, rental comparison to install dialog passed.');
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
