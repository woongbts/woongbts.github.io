'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const plans=require('../data/plans.json').mobile_plans;
const origin='http://127.0.0.1:4173';
const device='SKT-XD-3033',plan='SKT-XP-2926';
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.WB_CHROMIUM?{executablePath:process.env.WB_CHROMIUM}:{}),args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const requests=[];let blocked=0;
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===origin)return route.continue();
   const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(u.hostname==='woongbi-quote-api.woongbts.workers.dev'&&u.pathname==='/quote/mobile'){
    const s=req.postDataJSON();requests.push(s);const p=plans.find(p=>p.id===s.plan_id);if(!p)return route.fulfill({headers,json:{ok:true,quote:{known:false}}});
    const principal=s.device_id.startsWith('SKT')?600000:s.device_id.startsWith('KT')?650000:700000;
    const service=s.method==='contract'?Math.round(p.monthly_fee*.75):p.monthly_fee,fee=36000,monthly=Math.ceil((principal+fee)/s.months)+service;
    return route.fulfill({headers,json:{ok:true,quote:{known:true,planFee:p.monthly_fee,price:1403600,support:1403600-principal,principal,service,monthly,inst:{monthly:monthly-service,fee},total24:s.months===24?principal+fee+service*24:null}}});
   }
   if(req.method()==='POST'&&/application/.test(u.pathname))blocked++;
   return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',e=>console.error('PAGE',e.message));
  const url=origin+'/rates.html?'+new URLSearchParams({tab:'mobile',mode:'direct',c:'SKT',j:'번호이동',d:device,p:plan,m:'support',mo:'24'});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const root=page.locator('#wb-term-comparison');await root.waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelectorAll('#wb-term-carriers .wb-term-carrier dl').length===3,{},{timeout:25000});
  const own=root.locator('[data-carrier="SKT"]');assert.match(await own.textContent(),/라이트 69.*69,000원.*라이트 45.*45,000원/);assert.match(await own.textContent(),/600,000원.*95,500원.*71,500원.*1,860,000원/);
  assert.match(await page.locator('#wb-term-summary').textContent(),/2,292,000원.*1,860,000원.*432,000원/);
  assert.match(await page.locator('#mobile-total-24').textContent(),/2,292,000원/);
  assert.match(await page.locator('#wb-interest-average').textContent(),/1,500원/);
  assert.equal(await page.locator('#mobile-form [data-store-mobile-apply],#mobile-form .store-visit-btn').count(),0);
  assert.equal(await page.locator('#mobile-quote-choice [data-rate-quote-action="kakao"]').count(),1);
  assert.equal(await page.locator('#mobile-quote-choice [data-rate-quote-action="visit"]').count(),1);
  const help=page.locator('#mobile-result > .monthly-total-help'),trust=page.locator('#mobile-quote-choice .wb-quote-trust');
  await trust.waitFor({state:'visible'});
  const storeSupport=page.locator('#mobile-result > #wb-store-support-highlight');
  await storeSupport.waitFor({state:'visible'});
  assert.equal(await storeSupport.locator('.wb-store-support-label').textContent(),'매장 추가지원금');
  assert.equal(await storeSupport.locator('.wb-store-support-value').textContent(),'매장 문의','do not claim an unverified discount amount');
  assert.equal(await storeSupport.locator('p').textContent(),'공식 기준가에서 추가 할인 여지가 있어요. 부가서비스·제휴카드 강요 없이 오늘 가능 금액을 확인해 드립니다.');
  assert(await storeSupport.evaluate(e=>e.parentElement.querySelector('#monthly-total').compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING),'store inquiry follows the quoted monthly amount');
  assert(await storeSupport.evaluate(e=>e.compareDocumentPosition(e.parentElement.querySelector('.result-breakdown'))&Node.DOCUMENT_POSITION_FOLLOWING),'store inquiry precedes the breakdown');
  assert.match(await help.textContent(),/공식 기준가.*비교 기준 상한선.*더 낮아질 수 있습니다.*차액정산 면제 조건 충족 시/);
  assert.match(await page.locator('#mobile-quote-choice > p').textContent(),/성지 미끼 조건 없이 실제 총액/);
  assert.deepEqual(await trust.locator('li').allTextContents(),[
    '부가서비스·제휴카드 강요 0원 · 기기 반납 조건 없음',
    '개통 후 6개월(181일 기준) 요금제 하향 타이밍 안내',
    '1인 대표 직접 개통 · 데이터·카톡 이전 · 만덕 한자리 7년째'
  ]);
  assert.equal(await trust.evaluate(e=>e.nextElementSibling?.classList.contains('rate-quote-choice-links')),true,'trust block directly before consultation CTA');
  const reason=page.locator('#mobile-quote-choice .wb-quote-kakao-reason');
  assert.equal(await reason.textContent(),'재고 · 오늘 추가할인 · 결합 여부를 한 번에 확인해 드려요.');
  assert(await reason.evaluate(e=>e.previousElementSibling?.classList.contains('rate-quote-choice-links')));
  await page.locator('#mobile-quote-apply').waitFor({state:'visible'});
  assert.match(await page.evaluate(()=>window.WoongbiTermComparison.quoteLine()),/71,500원.*1,860,000원/);
  const matches=await page.locator('#wb-term-carriers .wb-term-carrier').evaluateAll(nodes=>nodes.map(e=>({carrier:e.dataset.carrier,txt:e.innerText})));console.log('375px cards',matches);
  for(const width of [320,375,390,1280]){
    await page.setViewportSize({width,height:812});
    const layout=await root.evaluate(e=>{const elems=[e,...e.querySelectorAll('article,dt,dd')];const w=innerWidth;return {fits:elems.every(n=>{const r=n.getBoundingClientRect();return r.left>=-1&&r.right<=w+1&&n.scrollWidth<=n.clientWidth+2}),tops:[...e.querySelectorAll('article')].map(n=>n.getBoundingClientRect().top)}});
    assert(layout.fits,`comparison overflow on ${width}px`);if(width===1280)assert.equal(new Set(layout.tops).size,1,'3 columns on desktop');
    const trustLayout=await trust.evaluate(e=>{
      const box=e.getBoundingClientRect();
      return {fits:[e,...e.querySelectorAll('li,span')].every(n=>{
        const r=n.getBoundingClientRect();return r.width>0&&r.left>=box.left-1&&r.right<=box.right+1&&r.left>=-1&&r.right<=innerWidth+1&&n.scrollWidth<=n.clientWidth+2;
      }), wrapping:[...e.querySelectorAll('li span')].map(n=>{
        const range=document.createRange();range.selectNodeContents(n);const rects=[...range.getClientRects()];
        return {lines:rects.length,allWithin:rects.every(r=>r.left>=box.left-1&&r.right<=box.right+1)};
      }),beforeCTA:box.bottom<=e.nextElementSibling.getBoundingClientRect().top+1};
    });
    assert(trustLayout.fits&&trustLayout.beforeCTA&&trustLayout.wrapping.every(r=>r.lines>0&&r.allWithin),`trust badge wrapping at ${width}px: ${JSON.stringify(trustLayout)}`);
    const storeLayout=await storeSupport.evaluate(e=>{const box=e.getBoundingClientRect(),value=e.querySelector('.wb-store-support-value');return {fits:[e,...e.querySelectorAll('.wb-store-support-row,.wb-store-support-label,.wb-store-support-value,p')].every(n=>{const r=n.getBoundingClientRect();return r.width>0&&r.left>=box.left-1&&r.right<=box.right+1&&r.left>=-1&&r.right<=innerWidth+1&&n.scrollWidth<=n.clientWidth+2}),font:parseFloat(getComputedStyle(value).fontSize),value:value.innerText}});
    assert(storeLayout.fits&&storeLayout.font>=19&&storeLayout.value==='매장 문의','store support inquiry visible, emphasized and fitted at '+width+'px: '+JSON.stringify(storeLayout));
    console.log(width+'px store support inquiry PASS',JSON.stringify(storeLayout));
    const reasonFits=await reason.evaluate(e=>{const r=e.getBoundingClientRect(),p=e.previousElementSibling.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1&&r.top>=p.bottom-1&&e.scrollWidth<=e.clientWidth+2});
    assert(reasonFits,'quote explanation fits below CTA at '+width+'px');
    if(width===375)console.log('375px trust badges PASS',JSON.stringify(trustLayout));
  }
  await page.setViewportSize({width:375,height:812});
  await page.locator('#mobile-quote-apply').click();await page.locator('#store-application-dialog[open]').waitFor();await page.locator('#store-application-close').click();
  await page.locator('#discount-method').selectOption('contract');await page.waitForFunction(()=>document.getElementById('wb-term-status')?.textContent.includes('별도의 비교'));assert.equal(await page.evaluate(()=>window.WoongbiTermComparison.quoteLine()),'');
  const term=page.locator('#installment-months');const alternative=await term.locator('option').evaluateAll(o=>o.find(x=>x.value&&x.value!=='24')?.value);assert(alternative);await term.selectOption(alternative);await root.waitFor({state:'hidden'});
  assert.equal(blocked,0,'no real application requests');assert(requests.some(q=>q.device_id==='KT-XD-3034'&&q.method==='support'));assert(requests.some(q=>q.device_id==='LG-XD-3035'&&q.method==='support'));
  console.log('PASS: exact 24-month server totals, 3 matching variants, 320/375/390/1280px, CTA and mode guard');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
