const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.BASE_URL || 'http://127.0.0.1:4173';
(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    for (const width of [375,1280]) {
      const context = await browser.newContext({viewport:{width,height:850},permissions:['clipboard-read','clipboard-write']});
      await context.route('https://pf.kakao.com/**', route=>route.fulfill({status:200,contentType:'text/plain',body:'mock kakao consultation'}));
      const page = await context.newPage();
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      await page.goto(origin+'/rental/product/chp-7220n/?mgmt=self&term=60',{waitUntil:'domcontentloaded'});
      const panel = page.locator('#rental-trade-in');
      await panel.waitFor({state:'visible',timeout:20000});
      const row=panel.locator('[data-trade-row]').filter({hasText:'29,610원'});
      assert(await row.isVisible());
      const quoteText=await row.innerText();
      for(const expected of ['235,000원','1~12개월 월 9,610원','13~60개월 월 29,610원','1,776,600원','1,536,600원','사은품 별도','카드 할인 미적용'])assert(quoteText.includes(expected),expected);
      const panelText=await panel.innerText();
      for(const expected of ['1주일 이내','12개월 이내 미납·정지 또는 해지','자가보유(완납)','KC 검사필증'])assert(panelText.includes(expected),expected);
      const currentMonth=new Date(Date.now()+9*60*60*1000).toISOString().slice(0,7);
      const policyMonth=panelText.match(/(\d{4}-\d{2}) 정책 기준/)[1];
      assert.equal(await panel.locator('#rental-trade-month-warning').count(),Number(currentMonth!==policyMonth));
      async function verifyChat(link){
        const popupPromise=page.waitForEvent('popup');
        await link.click();
        const popup=await popupPromise;
        await popup.close();await page.bringToFront();
        await page.waitForFunction(async()=>{try{return (await navigator.clipboard.readText()).includes('[웅비렌탈 타사보상 상담]')}catch{return false}});
        const message=await page.evaluate(()=>navigator.clipboard.readText());
        for(const expected of ['CHP-7220N','자가관리','60개월','29,610원','235,000원','tradeRow='])assert(message.includes(expected),expected);
      }
      // Exercise exact quote handoff from the unselected list too.
      await verifyChat(row.getByRole('link',{name:'이 조건 카톡 상담'}));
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
      await page.evaluate(()=>navigator.clipboard.writeText(''));
      await verifyChat(panel.getByRole('link',{name:'타사보상 상담하기'}));
      await page.evaluate(()=>navigator.clipboard.writeText(''));
      await verifyChat(sticky.getByRole('link',{name:'카톡 상담'}));
      for(const locator of [panel,sticky]){const fit=await locator.evaluate(el=>({width:el.getBoundingClientRect().width,client:el.clientWidth,scroll:el.scrollWidth}));assert(fit.width<=width+1&&fit.scroll<=fit.client+1,JSON.stringify(fit));}
      await panel.getByRole('button',{name:'다른 약정기간·관리방식 비교'}).click();
      await panel.getByRole('button',{name:'72개월',exact:true}).click();
      await row72.getByRole('button',{name:'이 조건 선택'}).click();
      assert((await sticky.innerText()).includes('27,810원'));assert((await sticky.innerText()).includes('265,000원'));
      await panel.getByRole('button',{name:'일반 렌탈 조건 보기'}).click();
      assert(await page.locator('.sticky-quote:not(#rental-trade-sticky)').isVisible());assert.equal(await page.locator('#monthly-fee').innerText(),'32,900원');
      // Force a mismatched month independently from the actual policy month; no data-file changes.
      await page.route('**/rental/data/trade-in-policy.json',async route=>{
        const response=await route.fetch();const json=await response.json();json.policyMonth='2000-01';
        await route.fulfill({response,json});
      });
      await page.reload({waitUntil:'domcontentloaded'});
      await panel.locator('#rental-trade-month-warning').waitFor({state:'visible'});
      assert((await panel.locator('#rental-trade-month-warning').innerText()).includes('상담 시 최신 조건 재확인'));
      console.log('Rental trade-in gifts PASS',width,'exact gift, totals, eligibility, payout and return, chat clipboard, month warning, term change, isolated sticky, shared link, regular quote preserved');
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
