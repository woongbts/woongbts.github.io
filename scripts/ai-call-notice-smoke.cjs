'use strict';
const assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173';

async function dismissTelecomNotice(page) {
  const notice=page.locator('#telecom-ai-call-notice');
  if(await notice.isVisible()) await notice.locator('[data-hide-today]').click();
}

async function checkAICallNotices(browser) {
  for(const width of [320,375,390,1280]){
    const context=await browser.newContext({viewport:{width,height:width===320?568:844},serviceWorkers:'block'});
    try{
      await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort('blockedbyclient'));
      const page=await context.newPage();
      for(const [path,brand] of [['/','telecom'],['/forensic/','forensic']]){
        const selector='#'+brand+'-ai-call-notice';
        const key='woongbi-'+brand+'-ai-call-notice-v1';
        const notice=page.locator(selector);
        await page.goto(origin+path,{waitUntil:'domcontentloaded'});
        await notice.waitFor({state:'visible'});
        assert.match(await notice.innerText(),/별도 안내 없이 통화를 종료합니다/);
        assert.match(await notice.innerText(),/직접 전화·카카오톡/);
        const layout=await notice.evaluate(el=>{
          const r=el.getBoundingClientRect();
          return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,viewport:innerWidth,height:innerHeight,scroll:el.scrollWidth,client:el.clientWidth,buttons:[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect().height)};
        });
        assert(layout.left>=0&&layout.right<=layout.viewport&&layout.width<=330&&layout.top>=0&&layout.bottom<=layout.height&&layout.scroll<=layout.client+1&&layout.buttons.every(h=>h>=44),JSON.stringify(layout));
        assert.equal(await notice.getAttribute('aria-labelledby'),brand+'-ai-call-notice-title');
        await notice.locator('[data-close]').click();
        assert(await notice.isHidden());
        await page.reload({waitUntil:'domcontentloaded'});
        await notice.waitFor({state:'visible'});
        await notice.locator('[data-hide-today]').click();
        assert(await notice.isHidden());
        assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),await page.evaluate(()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())));
        await page.reload({waitUntil:'domcontentloaded'});
        assert(await notice.isHidden(),'same-day dismissal persists');
        await page.evaluate(k=>localStorage.setItem(k,'2000-01-01'),key);
        await page.reload({waitUntil:'domcontentloaded'});
        await notice.waitFor({state:'visible'});
        await notice.locator('[data-hide-today]').click();
        console.log('AI call notice PASS',brand,width+'px');
      }
    } finally { await context.close(); }
  }
}
module.exports={dismissTelecomNotice,checkAICallNotices};
if(require.main===module){
  const {chromium}=require('playwright');
  (async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});try{await checkAICallNotices(browser)}finally{await browser.close()}})().catch(error=>{console.error(error);process.exitCode=1});
}
