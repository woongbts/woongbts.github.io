'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const catalog = require('../direct/catalog.json');
const origin = 'http://127.0.0.1:4173';

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.WB_CHROMIUM?{executablePath:process.env.WB_CHROMIUM}:{})});
  try{
    for(const width of [320,375,390,1280]){
      const context=await browser.newContext({viewport:{width,height:812},isMobile:width<=640,hasTouch:width<=640,deviceScaleFactor:1});
      try{
        // No real carrier application or external analytics calls.
        await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
        const page=await context.newPage();
        await page.goto(origin+'/direct/',{waitUntil:'domcontentloaded'});
        await page.locator('#direct-results').waitFor({state:'visible'});
        assert.equal(await page.locator('a[href^="tel:" i]').count(),0,'Direct must have no telephone action');
        assert.equal(await page.locator('meta[name="format-detection"]').getAttribute('content'),'telephone=no');
        const text=await page.locator('body').innerText();
        assert.equal((text.match(/051[- ]?343[- ]?7677/g)||[]).length,1,'business identity disclosure only');
        const disclosure=page.locator('footer .business-info div').filter({hasText:'사업자 정보 전화번호'});
        assert.equal(await disclosure.locator('dd').innerText(),'051-343-7677');
        assert.equal(await disclosure.locator('a').count(),0);
        assert.doesNotMatch(await page.locator('main').innerText(),/전화 상담\s*051|051[- ]?343[- ]?7677/);
        assert.match(await page.locator('.hero p').innerText(),/전화 상담 없이/);
        assert.equal(await page.locator('.hero a.btn').getAttribute('href'),'#plans-section');
        assert.equal(await page.locator('.direct-consult-links > a').count(),3);
        assert.match(await page.locator('.direct-consult-links .direct-kakao').innerText(),/선택/);
        const bar=page.locator('.direct-mobile-bar');
        assert.equal(await bar.isVisible(),width<=640);
        assert.equal(await bar.locator('a').count(),2);
        assert.equal(await bar.locator('.direct-bar-plans').getAttribute('href'),'#direct-filters');
        assert.match(await bar.locator('.direct-bar-kakao').textContent(),/선택/);
        const layout=await page.evaluate(()=>{
          const selectors=['.hero .btn','.direct-consult-links > a','.direct-mobile-bar a'];
          const nodes=selectors.flatMap(s=>[...document.querySelectorAll(s)]).filter(e=>e.getClientRects().length);
          return nodes.every(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.height>=44&&e.scrollWidth<=e.clientWidth+2;});
        });
        assert(layout,'Direct CTA clipping at '+width+'px');
        const cards=page.locator('#plans .plan');
        assert.equal(await cards.count(),catalog.count);
        assert.equal(await cards.getByRole('link',{name:'온라인 가입신청',exact:true}).count(),catalog.count);
        assert.equal(await cards.locator('.direct-share-btn').count(),catalog.count);
        const first=cards.first().locator('a.outbound');
        const id=await first.getAttribute('data-plan');
        const product=catalog.plans.find(p=>'eyagi-'+p.id===id);
        assert(product);
        const url=new URL(await first.getAttribute('href'));
        assert.equal(url.origin,'https://www.eyagi.co.kr');
        assert.equal(url.pathname,'/ReJoin/userType.php');
        assert.deepEqual(Object.fromEntries(url.searchParams),{offset_type:'02',comm_code:product.comm_code,mno_gubun:product.mno_gubun,agent_code:'GHS0251'});
        console.log('Direct online-only PASS '+width+'px: only business disclosure, no phone CTA, current card/application links');
      }finally{await context.close();}
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
