'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const root = 'http://127.0.0.1:4173';
const agent = 'https://agent.freet.co.kr/self/custSel?usimType=U&storeAgentIdKey=PS2200532';

async function main() {
  const code = fs.readFileSync('assets/freet-enrollment.js','utf8');
  const html = fs.readFileSync('rates.html','utf8');
  assert.ok(!code.includes('storeAgentIdKey'), 'partner destination should be on the branded landing page');
  assert.ok(!html.includes('storeAgentIdKey'), 'calculator should only link internally');
  assert.ok(html.includes('freet-postpaid-feature') && html.includes('prepaid-freet-list') && html.includes('prepaid-eyagi-list'));
  assert.ok(html.includes('선불폰은 매장 방문 개통으로 안내합니다.'));
  assert.ok(fs.readFileSync('freet/apply/index.html','utf8').includes(agent.replace('&','&amp;')));

  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block'});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://woongbi-quote-api.woongbts.workers.dev/catalog/mvno',route => {
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*'}});
      const plans=[
        {id:'FREETKT-202611-7G',provider_id:'FREETKT',name:'데이터안심7G+',network:'KT',monthly_fee:19800,special_monthly_fee:19800,regular_monthly_fee:29700,voice:'기본제공(300분)',sms:'기본제공',data:'7GB+1Mbps 무제한',source_reviewed_at:'2026-11-04'},
        {id:'FREETKT-202611-15G',provider_id:'FREETKT',name:'데이터안심15G+1M',network:'KT',monthly_fee:25300,special_monthly_fee:25300,regular_monthly_fee:39600,voice:'기본제공(300분)',sms:'기본제공',data:'15GB+1Mbps 무제한',source_reviewed_at:'2026-11-04'},
        {id:'FREETSKT-2031',provider_id:'FREETSKT',name:'S(유)데이터안심100분15G+',network:'SKT',monthly_fee:29700,special_monthly_fee:29700,regular_monthly_fee:41800,voice:'100분',sms:'100건',data:'15GB+3Mbps 무제한',source_reviewed_at:'2026-11-04'},
        {id:'FREETSKT-202611-11G',provider_id:'FREETSKT',name:'USIM데이터중심11G',network:'SKT',monthly_fee:37290,special_monthly_fee:37290,regular_monthly_fee:49390,voice:'기본제공(300분)',sms:'기본제공',data:'11GB+매일 2GB+3Mbps 무제한',source_reviewed_at:'2026-11-04'},
        {id:'FREETLG-1425',provider_id:'FREETLG',name:'L(유)데이터안심11G+',network:'LGU+',monthly_fee:43890,special_monthly_fee:43890,regular_monthly_fee:49390,voice:'기본제공(300분)',sms:'기본제공',data:'11GB+매일 2GB+3Mbps 무제한',source_reviewed_at:'2026-11-04'},
        {id:'OTHER-1',provider_id:'OTHER',name:'다른 통신사 상품',network:'KT',monthly_fee:10000,data:'2GB'}
      ];
      const catalog={meta:{updated_at:'2026-11-04'},providers:[
        {id:'FREETSKT',name:'FREET(SKT)',network:'SKT'},{id:'FREETKT',name:'FREET(KT)',network:'KT'},
        {id:'FREETLG',name:'FREET(LGU+)',network:'LGU+'},{id:'OTHER',name:'다른 통신사',network:'KT'}
      ],plans,groups:[],recommendations:{}};
      return route.fulfill({status:200,contentType:'application/json',
        headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({ok:true,catalog})});
    });
    await page.route('https://woongbi-consent.woongbts.workers.dev/**',async route=>{
      const req=route.request();
      const headers={'access-control-allow-origin':root,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      if(req.method()==='POST'&&new URL(req.url()).pathname==='/api/store-application')throw Error('Unexpected real application attempt');
      return route.fulfill({json:{ok:true,policy:{version:'SMOKE',purpose:'상담 신청',items:{required:'성명, 연락처'},retention:'90일',refusal:'거절 가능'},signals:{store:[]}},headers});
    });
    await page.goto(root+'/rates.html?tab=mvno#freet-postpaid-feature',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => document.querySelectorAll('#freet-postpaid-list .freet-plan-card').length===5,{timeout:30000});
    const cards=await page.locator('#freet-postpaid-list .freet-plan-card').allTextContents();
    assert.equal(await page.locator('#freet-postpaid-list .mvno-qos-line').count(),5);
    assert.equal(await page.locator('#freet-postpaid-list .freet-readable-data').first().innerText(),'7GB');
    assert.match(await page.locator('#freet-postpaid-list .mvno-qos-line').first().innerText(),/소진 후 최대 1Mbps/);
    assert.ok(cards.some(x=>x.includes('SKT'))&&cards.some(x=>x.includes('KT'))&&cards.some(x=>x.includes('LG U+')),cards.join('; '));
    assert.equal(await page.locator('#freet-postpaid-list a.freet-apply-link').count(),5);
    assert.match(await page.locator('#freet-postpaid-list a.freet-apply-link').first().getAttribute('href'),/^\/freet\/apply\/\?type=postpaid&plan=FREET/);
    await page.locator('#freet-postpaid-disclosure').evaluate(el=>el.open=true);
    assert.ok(await page.locator('#freet-postpaid-list a.freet-apply-link').first().isVisible());
    await page.locator('[data-mvno-mode="all"]').click();
    await page.locator('#mvno-provider').selectOption('FREETKT');
    await page.locator('#mvno-plan').selectOption('FREETKT-202611-7G');
    assert.match(await page.locator('#mvno-detail').innerText(),/QoS: 소진 후 최대 1Mbps/);
    await page.locator('#mvno-plan-picker-open').click();
    assert.match(await page.locator('#mvno-plan-picker-list [data-plan-id="FREETKT-202611-7G"]').innerText(),/QoS 소진 후 최대 1Mbps/);
    await page.locator('#mvno-plan-picker-close').click();
    assert.equal(await page.locator('#freet-postpaid-selected-link').getAttribute('href'),'/freet/apply/?type=postpaid&plan=FREETKT-202611-7G');
    assert.match(await page.locator('#mvno-enrollment-channel').innerText(),/온라인 개통신청/);
    await page.locator('#mvno-provider').selectOption('OTHER');
    assert.match(await page.locator('#mvno-enrollment-channel').innerText(),/매장 방문 개통/);
    assert.ok(await page.locator('#freet-postpaid-selected').isHidden());
    await page.locator('#freet-show-recommendations').click();
    assert.ok(await page.locator('#freet-postpaid-feature').isVisible());
    await page.locator('#eyagi-postpaid-disclosure').evaluate(el=>el.open=true);
    const eyagi=page.locator('#eyagi-postpaid-list .eyagi-plan-card');
    await eyagi.first().waitFor({state:'visible'});
    assert.equal(await eyagi.first().locator('.mvno-qos-line').count(),0);
    assert.match(await eyagi.first().locator('a').getAttribute('href'),/^https:\/\/www\.eyagi\.co\.kr\/shop\/agent\//);
    await page.locator('[data-eyagi-network="LGU+"]').click();
    assert.equal(await page.locator('#eyagi-postpaid-list .eyagi-plan-card[data-network="SKT"]').count(),0);
    assert((await eyagi.evaluateAll(cards=>cards.every(c=>c.dataset.network==='LGU+'))));
    assert.match(await eyagi.first().locator('.mvno-qos-line').innerText(),/소진 후 최대 1Mbps/);
    await page.locator('#mvno-other-disclosure > summary').click();
    const otherCard=page.locator('#mvno-other-results .mvno-other-card').first();
    const otherConsult=otherCard.locator('button.mvno-other-plan-apply');
    await otherConsult.waitFor({state:'visible',timeout:15000});
    assert.equal(await otherConsult.innerText(),'상담신청');
    const otherVisit=otherCard.locator('a.mvno-other-plan-visit');
    assert.equal(await otherVisit.innerText(),'방문예약');
    assert.equal(await otherVisit.getAttribute('href'),'https://booking.naver.com/booking/6/bizes/281910/items/3498000');
    assert.equal(await otherVisit.getAttribute('target'),'_blank');
    assert.equal(await otherVisit.getAttribute('rel'),'noopener noreferrer');
    const otherPhone=otherCard.locator('a.mvno-other-plan-consult');
    assert.equal(await otherPhone.innerText(),'전화상담');
    assert.equal(await otherPhone.getAttribute('href'),'tel:0513437677');
    assert.equal(await page.locator('#mvno-other-results a.mvno-other-plan-apply').count(),0);
    await otherConsult.click();
    const otherDialog=page.locator('#store-application-dialog[open]');
    await otherDialog.waitFor({state:'visible'});
    assert.equal(await otherDialog.getAttribute('data-application-category'),'mvno');
    await otherDialog.locator('#store-application-close').click();
    await otherDialog.waitFor({state:'hidden'});
    console.log('POSTPAID_FREET_AND_EYAGI_OK');

    await page.locator('[data-tab="prepaid"]').click();
    const catalog=JSON.parse(fs.readFileSync('data/prepaid.json','utf8'));
    for(const brand of ['freet','eyagi']){
      const plans=catalog.plans.filter(p=>p.online_partner===brand&&p.prepaid_kind==='fixed');
      assert.equal(plans.length,17);
      const section=page.locator('#prepaid-'+brand+'-feature');
      const cards=section.locator('.prepaid-online-card');
      await cards.first().waitFor({state:'visible'});
      assert.equal(await cards.count(),6);
      assert.equal(await section.locator('a.freet-apply-link').count(),0);
      assert.match(await section.locator('[data-prepaid-count]').innerText(),/17개 요금제/);
      while(await section.locator('[data-prepaid-more]').isVisible())await section.locator('[data-prepaid-more]').click();
      assert.equal(await cards.count(),plans.length);
      assert.equal(await section.locator('.mvno-qos-line').count(),plans.filter(p=>/\d+(?:\.\d+)?\s*(Kbps|Mbps)/i.test(String(p.data))).length);
      for(let i=0;i<plans.length;i++){const speed=String(plans[i].data).match(/(\d+(?:\.\d+)?)\s*(Kbps|Mbps)/i);if(speed)assert((await cards.nth(i).locator('.mvno-qos-line').innerText()).includes(speed[1]+speed[2]));else assert.equal(await cards.nth(i).locator('.mvno-qos-line').count(),0);}
      for(let i=0;i<plans.length;i++){
        assert.equal(await cards.nth(i).locator('.prepaid-online-name').innerText(),plans[i].name);
        assert.match(await cards.nth(i).locator('.prepaid-online-price strong').innerText(),new RegExp(plans[i].monthly_fee.toLocaleString('ko-KR')+'원'));
      }
      await section.locator('[data-prepaid-network="KT"]').click();
      await section.locator('select').selectOption('price');
      const sorted=plans.filter(p=>p.network==='KT').sort((a,b)=>a.monthly_fee-b.monthly_fee);
      assert.equal(await cards.count(),Math.min(6,sorted.length));
      assert.equal(await cards.first().locator('.prepaid-online-name').innerText(),sorted[0].name);
      assert(await cards.evaluateAll(items=>items.every(c=>c.dataset.network==='KT')));
      const cardActions=cards.first().locator('.prepaid-online-actions');
      const cardConsult=cardActions.locator('button.prepaid-online-apply');
      assert.equal(await cardConsult.innerText(),'상담신청');
      const cardVisit=cardActions.locator('a.prepaid-online-visit');
      assert.equal(await cardVisit.innerText(),'방문예약');
      assert.equal(await cardVisit.getAttribute('href'),'https://booking.naver.com/booking/6/bizes/281910/items/3498000');
      assert.equal(await cardVisit.getAttribute('target'),'_blank');
      assert.equal(await cardVisit.getAttribute('rel'),'noopener noreferrer');
      const cardPhone=cardActions.locator('a.prepaid-online-phone');
      assert.equal(await cardPhone.innerText(),'전화상담');
      assert.equal(await cardPhone.getAttribute('href'),'tel:0513437677');
      await cardConsult.click();
      const dialog=page.locator('#store-application-dialog[open]');
      await dialog.waitFor({state:'visible'});
      assert.equal(await dialog.getAttribute('data-application-category'),'prepaid');
      assert.equal(await dialog.locator('#store-application-title').innerText(),sorted[0].name);
      assert.match(await dialog.locator('#store-application-summary').innerText(),new RegExp('30일 기본료 '+sorted[0].monthly_fee.toLocaleString('ko-KR')+'원'));
      assert.match(await dialog.locator('#store-application-intro-description').innerText(),/신청만으로 개통되지 않습니다/);
      await dialog.locator('#store-application-close').click();
      await dialog.waitFor({state:'hidden'});
      const headActions=section.locator('.prepaid-online-head .prepaid-online-actions');
      const headConsult=headActions.locator('button.prepaid-online-apply');
      assert.equal(await headConsult.innerText(),'상담신청');
      const headVisit=headActions.locator('a.prepaid-online-visit');
      assert.equal(await headVisit.innerText(),'방문예약');
      assert.equal(await headVisit.getAttribute('href'),'https://booking.naver.com/booking/6/bizes/281910/items/3498000');
      assert.equal(await headVisit.getAttribute('target'),'_blank');
      assert.equal(await headVisit.getAttribute('rel'),'noopener noreferrer');
      const headPhone=headActions.locator('a.prepaid-online-phone');
      assert.equal(await headPhone.innerText(),'전화상담');
      assert.equal(await headPhone.getAttribute('href'),'tel:0513437677');
      assert.equal(await section.locator('a.prepaid-online-apply').count(),0);
      await headConsult.click();
      const headDialog=page.locator('#store-application-dialog[open]');
      await headDialog.waitFor({state:'visible'});
      assert.equal(await headDialog.getAttribute('data-application-category'),'prepaid');
      assert.match(await headDialog.locator('#store-application-title').innerText(),brand==='freet'?/프리티/:/이야기모바일/);
      await headDialog.locator('#store-application-close').click();
      await headDialog.waitFor({state:'hidden'});
    }
    console.log('PREPAID_THREE_ACTIONS_OK: 34 plans, carrier filters, price order, 상담신청/방문예약/전화상담');

    await page.goto(root+'/freet/apply/?type=prepaid&plan=PRE-FREETKT-1429',{waitUntil:'domcontentloaded'});
    await page.waitForURL(url=>url.pathname==='/rates.html'&&url.searchParams.get('tab')==='prepaid'&&url.searchParams.get('pp')==='PRE-FREETKT-1429');
    assert.equal(await page.locator('[data-panel="prepaid"] #prepaid-partners').count(),1);
    await page.goto(root+'/freet/apply/?type=postpaid',{waitUntil:'domcontentloaded'});
    assert.match(await page.locator('h1').innerText(),/후불 알뜰폰/);
    assert.ok(await page.locator('#prepaid-retention').isHidden());
    assert.equal(await page.locator('#freet-official-apply').getAttribute('href'),agent);
    assert.equal(await page.locator('.process').getAttribute('open'), null);
    assert.ok(await page.locator('#postpaid-retention').isVisible());
    assert.match(await page.locator('#apply-lead').innerText(), /미리 고르지 않아도/);
    await page.goto(root+'/freet/apply/?type=postpaid&plan=FREETKT-202611-7G',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#chosen-content')?.hidden===false);
    assert.match(await page.locator('#chosen-name').innerText(), /KT망.*데이터안심7G/);
    assert.match(await page.locator('#chosen-facts').innerText(), /19,800원/);
    assert.match(await page.locator('#chosen-facts').innerText(), /QoS: 소진 후 최대 1Mbps/);
    await page.context().grantPermissions(['clipboard-read','clipboard-write']);
    await page.locator('#copy-plan').click();
    assert.match(await page.evaluate(()=>navigator.clipboard.readText()), /KT망.*데이터안심7G/);
    await page.goto(root+'/freet/apply/?type=postpaid&plan=UNKNOWN',{waitUntil:'domcontentloaded'});
    assert.ok(await page.locator('#chosen-content').isHidden());
    assert.match(await page.locator('#chosen-status').innerText(), /確認|확인하지 못했습니다/);
    await page.goto(root+'/',{waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('nav.home-direct-grid a.tone-mvno').getAttribute('href'), '/rates.html?tab=mvno&src=home-quick');
    console.log('BRANDED_PARTNER_FLOW_OK');
    if(errors.length) console.warn('Other page script errors observed:',errors.slice(0,4));
  } finally {
    await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exit(1)});
