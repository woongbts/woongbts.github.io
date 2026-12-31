const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.BASE_URL || 'http://127.0.0.1:4173';
(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    for (const width of [375,1280]) {
      const context = await browser.newContext({viewport:{width,height:850},permissions:['clipboard-read','clipboard-write']});
      const page = await context.newPage();
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const target = origin + '/rental/product/chp-7220n/?mgmt=self&term=60';
      await page.goto(target,{waitUntil:'domcontentloaded'});
      const panel = page.locator('#rental-trade-in');
      await panel.waitFor({state:'visible',timeout:20000});
      const row = panel.getByText('타사보상 월 29,610원',{exact:true}).locator('..');
      assert(await row.isVisible());
      assert((await row.innerText()).includes('9,610원'));
      assert.equal(await page.locator('#monthly-fee').innerText(),'32,900원');
      await row.getByRole('button',{name:'타사보상 요금 링크 복사'}).click();
      await row.getByText('링크 복사 완료',{exact:true}).waitFor();
      const link = await page.evaluate(()=>navigator.clipboard.readText());
      const url = new URL(link);
      assert.equal(url.searchParams.get('trade'),'1');
      assert.equal(url.searchParams.get('mgmt'),'self');
      assert.equal(url.searchParams.get('term'),'60');
      assert(url.searchParams.get('tradeRow').includes('29610'));
      await page.goto(link,{waitUntil:'domcontentloaded'});
      await panel.getByText('공유받은 타사보상 요금',{exact:true}).waitFor();
      assert.equal(await panel.locator('b').first().innerText(),'타사보상 월 29,610원');
      const fit = await panel.evaluate(el=>({width:el.getBoundingClientRect().width,client:el.clientWidth,scroll:el.scrollWidth}));
      assert(fit.width<=width+1&&fit.scroll<=fit.client+1, JSON.stringify(fit));
      console.log('Rental trade-in PASS',width,'exact shared option, regular price unchanged, no overflow');
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
