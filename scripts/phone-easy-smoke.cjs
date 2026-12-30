'use strict';
const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({...devices['iPhone 14'],serviceWorkers:'block'});
 const page=await context.newPage();
 page.setDefaultTimeout(12000);
 page.on('pageerror',e=>console.log('PAGE_EXCEPTION',e.message));
 const origin='http://127.0.0.1:4173';
 const fake={ok:true,items:[{
  d:{id:'test-device',name:'갤럭시 A17',carrier:'KT',model_code:'SM-A175'},
  p:{id:'test-plan',name:'시니어 테스트 요금제',monthly_fee:33000,data:'5GB',voice:'무제한'},
  joinLabel:'번호이동',welfare:'none',lane:'가격 부담 적음',reasons:['저렴한 월요금'],
  best:{known:true,method:'support',monthly:38000,support:100000,inst:{monthly:5000},service:33000,total24:912000},
  support:{known:true,method:'support',monthly:38000,support:100000,inst:{monthly:5000},service:33000,total24:912000},
  contract:{known:true,method:'contract',monthly:39900,contractDiscount:11000,inst:{monthly:14000},service:25900,total24:957600}
 }]};
 await page.route('https://woongbi-quote-api.woongbts.workers.dev/recommend/purpose',route=>{
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'}});
   const category=JSON.parse(route.request().postData()||'{}').category;
   return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({...fake,description:category+' 테스트 추천'})});
 });
 // Premium recommendations recheck quotes from the server.
 // Mock both verified methods so this offline guided test can prove the submitted price.
 await page.route('https://woongbi-quote-api.woongbts.workers.dev/quote/mobile',route=>{
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'}});
   const input=JSON.parse(route.request().postData()||'{}');
   const quote=input.method==='contract'?fake.items[0].contract:fake.items[0].support;
   return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({ok:true,quote})});
 });
 await page.route('https://woongbi-consent.woongbts.workers.dev/api/store-application-policy',route=>{
  return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({ok:true,policy:{version:'EASY-SMOKE',purpose:'상담 접수',items:{required:'성함·전화번호'},retention:'90일',refusal:'동의 거부 가능'}})});
 });
 await page.route('https://woongbi-consent.woongbts.workers.dev/api/recommendation-signals',route=>route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({ok:true,signals:{store:[]}})}));
 let sent=null;
 await page.route('https://woongbi-consent.woongbts.workers.dev/api/store-application',route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'}});
  sent=JSON.parse(route.request().postData());
  return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({ok:true,receipt:{id:'test-123456',lookup_token:'fake-token'}})});
 });
 for(const purpose of ['senior','kids','value','premium']){
   await page.goto(origin+'/rates.html?tab=mobile&purpose='+purpose+'&src=home-easy',{waitUntil:'load'});
   await page.waitForFunction(key=>Boolean(document.querySelector('[data-purpose-category="'+key+'"].active') && !document.getElementById('purpose-recommend').hidden),purpose,{timeout:16000});
   assert.equal(await page.locator('#mobile-easy-intro').count(),1,'guide present');
   const entry=page.locator('#mobile-easy-intro');
   const primary=entry.locator('.wb-mobile-entry-primary > button');
   assert.equal(await primary.count(),2,'two primary entry buttons');
   assert.deepEqual(await primary.evaluateAll(buttons=>buttons.map(b=>b.dataset.mobileMode)),['direct','quick']);
   assert.match(await primary.nth(0).innerText(),/기종으로 찾기/);
   assert.match(await primary.nth(1).innerText(),/월 예산으로 찾기/);
   assert(await primary.nth(0).isVisible()&&await primary.nth(1).isVisible(),'both entry buttons are visible');
   const recommendation=entry.locator('.wb-mobile-entry-secondary[data-mobile-mode="purpose"]');
   assert(await recommendation.isVisible(),'purpose recommendations remain accessible');
   assert.equal(await recommendation.getAttribute('aria-pressed'),'true','explicit purpose deep link selects recommendation mode');
   assert(await page.locator('#direct-mobile-grid').isHidden()&&await page.locator('#quick-recommend').isHidden(),'only the linked recommendation mode is visible');
   await page.waitForSelector('#purpose-results .purpose-card',{timeout:16000});
   assert.equal(await page.locator('#customer-purpose-options').getAttribute('open'),null,'default conditions folded while results are visible');
   await page.locator('#customer-purpose-options>summary').click();
   const btn=page.locator('#mobile-easy-see-results');
   await btn.click();
   const cards=page.locator('#purpose-results .purpose-card');
   const count=await cards.count();
   assert.ok(count>0,'recommendations present');
   for(let i=0;i<count;i++)assert.equal(await cards.nth(i).locator('.store-apply-btn').count(),1,'one application action per result');
   if(purpose==='value'){
    await page.waitForSelector('#purpose-results .purpose-card[data-device-id="SKT-XD-3065"]',{timeout:16000});
    const recommended=await page.locator('#purpose-results .purpose-card[data-device-id="SKT-XD-3065"]').first().innerText();
    assert.match(recommended,/갤럭시 A18 LTE/,'SKT value category must recommend A18');
    assert.match(recommended,/T플랜 세이브/,'A18 recommendation must show the verified 33k plan');
    const layout=await page.evaluate(()=>{
      const a=document.getElementById('purpose-carrier').getBoundingClientRect();
      const b=document.getElementById('purpose-join').getBoundingClientRect();
      return {carrierY:a.y,joinY:b.y,carrierH:a.height,joinH:b.height};
    });
    assert.ok(Math.abs(layout.carrierY-layout.joinY)<=4,'carrier and join select boxes must align on mobile: '+JSON.stringify(layout));
    assert.ok(Math.abs(layout.carrierH-layout.joinH)<=4,'carrier and join controls must share height: '+JSON.stringify(layout));
    console.log('A18_VALUE_AND_MOBILE_ALIGNMENT_OK',layout);
  }
  console.log('PURPOSE_OK',purpose);
 }
 await page.locator('#purpose-results .store-apply-btn').first().click();
 await page.locator('#store-application-dialog[open]').waitFor();
 assert.equal(await page.locator('#store-application-inquiry').count(),1);
 assert.equal(await page.locator('.store-inquiry-optional:not([open])').count(),1);
 assert.equal(await page.locator('#store-application-name').isVisible(),true);
 assert.equal(await page.locator('#store-application-phone').isVisible(),true);
 await page.locator('#store-application-name').fill('테스트고객');
 await page.locator('#store-application-phone').fill('01012345678');
 await page.locator('#store-application-consent').check();
 await page.waitForTimeout(750);
 await page.locator('#store-application-submit').click();
 await page.locator('#store-application-success[open]').waitFor({timeout:9000});
 assert.equal(sent.category,'mobile');
 assert.equal(sent.product_name,'갤럭시 A17');
 assert.equal(sent.monthly,38000);
 assert.match(sent.detail,/공시지원금/);
 assert.match(sent.product_id,/test-device:test-plan/);
 console.log('PHONE_GUIDED_SMOKE_PASSED — 4 categories, quote context, consent form, mock receipt');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
