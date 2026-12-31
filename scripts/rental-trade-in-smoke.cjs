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
      await page.goto(origin+'/rental/product/chp-7220n/?mgmt=self&term=60',{waitUntil:'domcontentloaded'});
      const panel = page.locator('#rental-trade-in');
      await panel.waitFor({state:'visible',timeout:20000});
      const row=panel.locator('[data-trade-row]').filter({hasText:'29,610원'});
      assert(await row.isVisible());assert((await row.innerText()).includes('235,000원'));assert((await row.innerText()).includes('9,610원'));
      assert((await panel.locator('[data-trade-row]').filter({hasText:'32,310원'}).innerText()).includes('250,000원'));
      assert.equal(await page.locator('#monthly-fee').innerText(),'32,900원');
      await panel.getByRole('button',{name:'72개월',exact:true}).click();
      const row72=panel.locator('[data-trade-row]').filter({hasText:'27,810원'});
      assert(await row72.isVisible());assert((await row72.innerText()).includes('265,000원'));
      await panel.getByRole('button',{name:'60개월',exact:true}).click();
      await row.getByRole('button',{name:'요금·현금사은품 링크 복사'}).click();
      await row.getByText('링크 복사 완료',{exact:true}).waitFor();
      const link=await page.evaluate(()=>navigator.clipboard.readText());const url=new URL(link);
      assert.equal(url.searchParams.get('trade'),'1');assert.equal(url.searchParams.get('mgmt'),'self');assert.equal(url.searchParams.get('term'),'60');assert(url.searchParams.get('tradeRow').includes('29610'));
      await page.goto(link,{waitUntil:'domcontentloaded'});
      await panel.getByText('공유받은 타사보상 견적',{exact:true}).waitFor();
      assert.equal(await panel.locator('[data-trade-row]').count(),1);
      assert((await panel.locator('[data-trade-row]').innerText()).includes('235,000원'));
      const sticky=page.locator('#rental-trade-sticky');
      assert(await sticky.isVisible());assert((await sticky.innerText()).includes('29,610원'));assert((await sticky.innerText()).includes('235,000원'));
      assert(!(await page.locator('.sticky-quote:not(#rental-trade-sticky)').isVisible()));
      assert(!(await page.locator('#rental-apply-open').isVisible()));
      for(const locator of [panel,sticky]){const fit=await locator.evaluate(el=>({width:el.getBoundingClientRect().width,client:el.clientWidth,scroll:el.scrollWidth}));assert(fit.width<=width+1&&fit.scroll<=fit.client+1,JSON.stringify(fit));}
      await panel.getByRole('button',{name:'다른 약정기간·관리방식 비교'}).click();
      await panel.getByRole('button',{name:'72개월',exact:true}).click();
      await row72.getByRole('button',{name:'이 조건 선택'}).click();
      assert((await sticky.innerText()).includes('27,810원'));assert((await sticky.innerText()).includes('265,000원'));
      await panel.getByRole('button',{name:'일반 렌탈 조건 보기'}).click();
      assert(await page.locator('.sticky-quote:not(#rental-trade-sticky)').isVisible());assert.equal(await page.locator('#monthly-fee').innerText(),'32,900원');
      console.log('Rental trade-in gifts PASS',width,'exact cash gift, term change, isolated sticky, shared link, regular quote preserved');
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
