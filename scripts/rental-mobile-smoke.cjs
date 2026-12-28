const { chromium, devices } = require('playwright');
const fs = require('node:fs');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

(async () => {
  const browser = await chromium.launch({headless:true});
  const context = await browser.newContext({...devices['iPhone 14']});
  const page = await context.newPage();
  let fullCatalogRequests = 0;
  let submittedRentalBody = null;
  page.on('request', req => {
    if (/\/rental\/data\/products\.json(?:\?|$)/.test(req.url())) fullCatalogRequests += 1;
  });
  await page.route('https://woongbi-consent.woongbts.workers.dev/api/rental-application-policy', async route => {
    const origin='http://127.0.0.1:4173';
    if(route.request().method()==='OPTIONS') return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type'}});
    return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify({ok:true,policy:{
      version:'WB-RENTAL-APPLICATION-TEST',purpose:'렌탈 신청 접수 및 계약 진행',
      items:{required:'성명, 연락처, 설치주소',optional:'이메일, 문의사항'},retention:'최대 90일',refusal:'온라인 신청은 필수정보가 필요합니다.',
      payment_notice:'계좌번호·카드번호 전체는 수집하지 않습니다.',
      third_party:{purpose:'렌탈 계약 진행',items:'신청정보',retention:'처리 목적 달성 시까지',refusal:'동의하지 않으면 온라인 신청이 어렵습니다.'}
    }})});
  });
  await page.route('https://woongbi-consent.woongbts.workers.dev/api/rental-application', async route => {
    const origin='http://127.0.0.1:4173';
    if(route.request().method()==='OPTIONS') return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type'}});
    try { submittedRentalBody = JSON.parse(route.request().postData() || '{}'); } catch (_) { submittedRentalBody = null; }
    return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify({ok:true,receipt:{id:'00000000-test',submitted_at:new Date().toISOString(),status:'접수완료'}})});
  });
  await page.addInitScript(() => {
    try {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async text => sessionStorage.setItem('wb_test_clipboard', String(text)) }
      });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async data => sessionStorage.setItem('wb_test_share', JSON.stringify(data || {}))
      });
    } catch (_) {}
  });

  await page.goto('http://127.0.0.1:4173/rental/?utm_source=naver&utm_campaign=smoke-test', {waitUntil:'domcontentloaded'});
  // Regression: the compact AI proxy-call notice must open again on the rental homepage.
  const notice=page.locator('#rental-ai-call-notice');
  await notice.waitFor({state:'visible'});
  assert((await notice.innerText()).includes('AI 대리 전화로 확인되는 경우 별도 안내 없이 통화를 종료합니다.'), 'AI 대리 전화 안내 문구가 없습니다.');
  const noticeFit=await notice.evaluate(el=>{
    const box=el.getBoundingClientRect();
    const buttons=[...el.querySelectorAll('button')];
    return box.width<=330 && box.left>=0 && box.right<=innerWidth && box.top>=0 && box.bottom<=innerHeight &&
      el.scrollWidth<=el.clientWidth+1 && buttons.every(b=>b.getBoundingClientRect().height>=44 && b.scrollWidth<=b.clientWidth+1);
  });
  assert(noticeFit,'AI 전화 안내가 모바일 화면을 벗어납니다.');
  await notice.locator('[data-close]').click();
  assert(!await notice.isVisible(),'일반 닫기 버튼이 작동하지 않습니다.');
  await page.reload({waitUntil:'domcontentloaded'});
  await notice.waitFor({state:'visible'});
  await notice.locator('[data-hide-today]').click();
  assert(!await notice.isVisible(),'오늘 하루 보지 않기가 작동하지 않습니다.');
  await page.reload({waitUntil:'domcontentloaded'});
  assert(!await notice.isVisible(),'하루 숨김이 새로고침 뒤 유지되지 않습니다.');
  await page.evaluate(()=>localStorage.setItem('woongbi-rental-ai-call-notice-v1','2000-01-01'));
  await page.reload({waitUntil:'domcontentloaded'});
  await notice.waitFor({state:'visible'});
  await notice.locator('[data-hide-today]').click();
  console.log('Rental proxy-call notice PASS: close, same-day dismissal, expired dismissal, compact iPhone layout');
  await page.waitForSelector('.recommend-card', {timeout:15000});

  assert(fullCatalogRequests === 0, '첫 화면에서 전체 products.json을 미리 불러오고 있습니다.');
  const policyText = await page.locator('[data-policy-month]').first().textContent();
  assert(/\d{4}년 \d{1,2}월 기준/.test(policyText || ''), '정책 기준월 자동 표시가 동작하지 않습니다.');
  const featuredPolicy = JSON.parse(fs.readFileSync('rental/data/featured.json','utf8'));
  if(featuredPolicy.policyStatus==='partial') {
    const [year,month] = featuredPolicy.policyMonth.split('-');
    assert(policyText.includes(year+'년 '+Number(month)+'월 기준') && policyText.includes('일부 조건만 갱신'),
      '부분 갱신 자료를 전체 최신 정책으로 표시하면 안 됩니다.');
  }
  const acquisition = await page.evaluate(() => window.woongbiSiteAnalyticsContext?.());
  assert(acquisition?.source === 'naver-search' && acquisition?.campaign === 'smoke-test', '렌탈 유입경로 추적이 동작하지 않습니다.');
  const mattressTile = await page.locator('[data-category-link="매트리스·프레임"]').count();
  assert(mattressTile === 1, '매트리스·프레임 카테고리가 없습니다.');

  const duplicateIds = await page.locator('#recommendations').count();
  assert(duplicateIds === 1, '추천상품 섹션 ID가 중복되었습니다.');

  const homeOverflow = await page.evaluate(() => {
    window.scrollTo(9999, 0);
    const x = window.scrollX;
    window.scrollTo(0, 0);
    return {x, body:document.body.scrollWidth, viewport:document.documentElement.clientWidth};
  });
  assert(homeOverflow.x === 0, '홈 화면이 페이지 전체 단위로 가로 스크롤됩니다.');
  assert(await page.locator('#rental-guides').count() === 1, '렌탈 카테고리 가이드 섹션이 없습니다.');
  assert(await page.locator('#trust').count() === 1, '웅비렌탈 안심 상담 섹션이 없습니다.');
  const guideHref = await page.locator('#rental-guides a[href="water-purifier/"]').getAttribute('href');
  assert(guideHref === 'water-purifier/', '정수기 SEO 가이드 링크가 올바르지 않습니다.');
  assert(await page.locator('.rental-card-guide-box a[href="cards/"]').count() === 1, '메인 제휴카드 비교 링크가 없습니다.');
  await page.waitForTimeout(80);
  assert(await page.locator('#recommend-progress').count() === 1, '모바일 추천상품 진행 표시가 없습니다.');
  const recommendLayout = await page.evaluate(() => {
    const grid=document.getElementById('recommend-grid'), card=grid?.querySelector('.recommend-card');
    const progress=document.getElementById('recommend-progress');
    return {
      count:grid?.querySelectorAll('.recommend-card').length||0,
      gridWidth:grid?.getBoundingClientRect().width||0,
      cardWidth:card?.getBoundingClientRect().width||0,
      display:grid?getComputedStyle(grid).display:'',
      progressDisplay:progress?getComputedStyle(progress).display:''
    };
  });
  assert(recommendLayout.count >= 4 && recommendLayout.display === 'grid',
    '실제 추천상품 4개가 모바일 그리드에 표시되지 않습니다.');
  assert(recommendLayout.cardWidth >= recommendLayout.gridWidth * 0.40 &&
         recommendLayout.cardWidth <= recommendLayout.gridWidth * 0.57 &&
         recommendLayout.progressDisplay === 'none',
    '모바일에서 추천상품이 한 장씩이 아닌 두 열로 보이도록 수정해야 합니다.');

  // First-screen search should open the actual catalog without making up prices.
  const quickPage = await context.newPage();
  await quickPage.goto('http://127.0.0.1:4173/rental/',{waitUntil:'domcontentloaded'});
  await quickPage.locator('#rental-fast-find-input').fill('아이콘3');
  await quickPage.locator('#rental-fast-find-form button[type="submit"]').click();
  await quickPage.waitForSelector('#catalog-panel:not([hidden]) .catalog-card',{timeout:20000});
  assert(await quickPage.locator('#catalog-search').inputValue() === '아이콘3',
    '홈 화면 상품검색이 기존 카탈로그 검색어와 연결되지 않습니다.');
  const firstQuickCard = await quickPage.locator('#product-grid .catalog-card').first().textContent();
  assert(firstQuickCard.includes('아이콘3'),'홈 검색 결과에 실제 상품이 표시되지 않습니다.');
  await quickPage.close();
  const coloredActions = await page.evaluate(() => {
    const recommended=document.querySelector('.recommend-card .recommend-link');
    const compare=document.querySelector('.recommend-card .compare-toggle.small');
    const category=document.querySelector('.appliance-grid .appliance-category');
    const note=document.querySelector('.appliance-grid .appliance-category small');
    const pick=el=>el && ({height:el.getBoundingClientRect().height,background:getComputedStyle(el).backgroundColor,fontSize:parseFloat(getComputedStyle(el).fontSize),fontWeight:parseInt(getComputedStyle(el).fontWeight,10)});
    return {recommended:pick(recommended),compare:pick(compare),category:pick(category),note:pick(note)};
  });
  assert(coloredActions.recommended?.height>=44 && coloredActions.recommended.background!=='rgba(0, 0, 0, 0)', '추천상품 조건 보기 버튼의 색상/터치 영역이 부족합니다.');
  assert(coloredActions.compare?.height>=44, '추천상품 비교담기 버튼이 작습니다.');
  assert(coloredActions.category?.height>=140 && coloredActions.note?.fontSize>=13.9, '11개 렌탈 카테고리 설명을 충분히 키우지 못했습니다.');


  // Main rental chat reuses the existing AI endpoint without billing a test request.
  let rentalChatRequest = null;
  await page.route('https://woongb-ai.woongbts.workers.dev/', async route => {
    const headers={'access-control-allow-origin':'http://127.0.0.1:4173','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    rentalChatRequest=route.request().postDataJSON();
    return route.fulfill({headers,json:{answer:'셀프관리는 필터를 직접 교체하는 방식이에요.'}});
  });
  const rentalChatBtn=page.locator('#rental-ai-chat-open');
  const chatBox=await rentalChatBtn.boundingBox();
  const recommendBox=await page.locator('.hero [data-ai-recommend-open]').boundingBox();
  assert(chatBox && recommendBox && chatBox.x>=recommendBox.x+recommendBox.width-1 &&
    Math.abs(chatBox.y-recommendBox.y)<3 && chatBox.height>=44, 'AI 상담 버튼이 제품 추천받기 오른쪽에 나란히 보이지 않습니다.');
  await rentalChatBtn.click();
  const rentalPanel=page.getByRole('dialog',{name:'웅비렌탈 AI 상담'});
  await rentalPanel.waitFor();
  assert(!rentalChatRequest, '상담창을 여는 것만으로 질문이 전송됐습니다.');
  const policyButton=rentalPanel.getByRole('button',{name:'사은품 지급기준',exact:true});
  const policyBox=await policyButton.boundingBox();
  const cancelBox=await rentalPanel.getByRole('button',{name:'약정·해지 조건',exact:true}).boundingBox();
  assert(policyBox && cancelBox && policyBox.x>=cancelBox.x+cancelBox.width-1 &&
    Math.abs(policyBox.y-cancelBox.y)<3,'사은품 지급기준 버튼이 하단 오른쪽에 표시되지 않습니다.');
  await policyButton.click();
  await rentalPanel.getByText('설치 완료 후 1주일 이내에 사은품 금액이 입금돼요.').waitFor();
  await rentalPanel.getByText('설치 후 12개월 이내에 해지하면 받은 사은품 금액을 반환해야 해요.').waitFor();
  assert(!rentalChatRequest,'고정 사은품 정책 안내에 AI 요청이 발생했습니다.');
  await rentalPanel.getByRole('button',{name:'셀프관리와 방문관리'}).click();
  await rentalPanel.getByText('셀프관리는 필터를 직접 교체하는 방식이에요.').waitFor();
  assert(rentalChatRequest?.context?.active_tab==='rental','AI 상담에 렌탈 맥락이 전달되지 않았습니다.');
  assert(rentalChatRequest?.question?.startsWith('웅비렌탈의 가전 렌탈 상담만'),'렌탈 질문의 답변 범위가 설정되지 않았습니다.');
  rentalChatRequest=null;
  await rentalPanel.getByRole('textbox').fill('사은품 제일 많이 주는게 뭐예요?');
  await rentalPanel.getByRole('button',{name:'전송'}).click();
  await rentalPanel.getByRole('button',{name:'정수기',exact:true}).click();
  const giftRows=rentalPanel.locator('.wb-ai-gift-results li');
  await giftRows.first().waitFor();
  assert(await giftRows.count()===3,'사은품 조회 결과 3개가 표시되지 않습니다.');
  const optionHref=await giftRows.first().locator('a').getAttribute('href');
  const optionUrl=new URL(optionHref,'http://127.0.0.1:4173');
  assert(optionUrl.pathname.startsWith('/rental/product/')&&optionUrl.searchParams.has('mgmt')&&optionUrl.searchParams.has('term'),'상품 링크에 선택한 관리·약정 조건이 없습니다.');
  assert(!rentalChatRequest,'사은품 조회가 외부 AI 요청을 사용했습니다.');
  await page.keyboard.press('Escape');
  await rentalPanel.waitFor({state:'hidden'});

  // AI 추천: 필수조건, 정책 기준, 비교담기, 카카오 상담, 신청 링크를 모바일에서 검증합니다.
  await page.locator('[data-ai-recommend-open]').first().click();
  await page.waitForSelector('#ai-recommend-dialog[open]');
  await page.waitForFunction(() => document.querySelector('#ai-category')?.value === '정수기');
  assert(await page.locator('[data-ai-step="1"]:not([hidden])').count() === 1, 'AI 추천 1단계가 보이지 않습니다.');
  await page.locator('[data-ai-next="2"]').click();
  assert(await page.locator('[data-ai-step="2"]:not([hidden])').count() === 1, 'AI 추천 기준 선택 화면이 보이지 않습니다.');
  assert(await page.locator('input[name="ai-priority"]').count() === 3, '월요금·사은품·균형형 추천이 준비되지 않았습니다.');
  await page.locator('input[name="ai-priority"][value="monthly"]').check();
  await page.locator('#ai-management').selectOption('self');
  await page.locator('[data-ai-next="3"]').click();
  assert(await page.locator('[data-ai-step="3"]:not([hidden])').count() === 1, 'AI 추천 3단계에 도달하지 못합니다.');
  await page.locator('.ai-advanced-details').evaluate(el => { el.open = true; });
  await page.locator('#ai-budget').selectOption('40000');
  await page.locator('#ai-budget-strict').check();
  await page.locator('#ai-management-strict').check();
  await page.locator('[data-ai-must-feature="direct"]').check();
  await page.locator('#ai-recommend-form').evaluate(form => form.requestSubmit());
  await page.waitForSelector('.ai-result-card');
  const firstAiLabel = await page.locator('.ai-result-rank b').first().textContent();
  assert(firstAiLabel.includes('월요금 부담 적게'), '고른 기준이 추천 결과 첫 화면에 반영되지 않았습니다.');
  const aiSummary = await page.locator('.ai-result-summary strong').textContent();
  assert(aiSummary && /월\s[\d,]+원/.test(aiSummary), 'AI 1위 한줄 요약에 월요금 근거가 없습니다.');
  const aiPolicy = await page.locator('.ai-result-head span').textContent();
  assert(/\d{4}년 \d{1,2}월 정책 기준/.test(aiPolicy || ''), 'AI 추천 결과에 정책 기준월이 없습니다.');
  const applyHref = await page.locator('.ai-apply-link').first().getAttribute('href');
  assert(applyHref && /\/rental\/product\/[^/]+\/\?/.test(applyHref) && /mgmt=/.test(applyHref) && /term=/.test(applyHref) && /apply=1/.test(applyHref), 'AI 추천 신청 링크가 선택 조건을 이어주지 못합니다.');
  await page.locator('[data-ai-compare]').first().click();
  assert(await page.locator('[data-ai-compare].active').count() >= 1, 'AI 추천 결과 비교담기가 동작하지 않습니다.');
  await page.locator('[data-ai-quote]').first().click();
  await page.waitForSelector('#ai-quote-dialog[open]');
  const quoteText = await page.locator('#ai-quote-content').textContent();
  assert(quoteText.includes('한눈견적') && quoteText.includes('월 렌탈료') && quoteText.includes('12개월 이내'), '한눈견적 카드 내용이 올바르지 않습니다.');
  await page.locator('[data-ai-quote-copy]').first().click();
  await page.waitForTimeout(50);
  const quoteCopied = await page.evaluate(() => sessionStorage.getItem('wb_test_clipboard') || '');
  assert(quoteCopied.includes('[웅비렌탈 한눈견적]') && quoteCopied.includes('고객사은품:'), '한눈견적 복사가 동작하지 않습니다.');
  await page.locator('.ai-quote-close').click();

  await page.locator('[data-ai-share]').click();
  await page.waitForTimeout(50);
  const sharedData = await page.evaluate(() => JSON.parse(sessionStorage.getItem('wb_test_share') || '{}'));
  assert(sharedData.url && /[?&]ai=1/.test(sharedData.url) && /[?&]cat=/.test(sharedData.url) && /[?&]priority=monthly/.test(sharedData.url), 'AI 추천 공유 링크가 선택 기준을 포함하지 않습니다.');

  await page.locator('[data-ai-feedback="up"]').click();
  assert(await page.locator('[data-ai-feedback="up"].active').count() === 1, 'AI 추천 피드백이 반영되지 않습니다.');
  await page.locator('[data-ai-kakao]').evaluate(el => el.addEventListener('click', e => e.preventDefault()));
  await page.locator('[data-ai-kakao]').click();
  await page.waitForTimeout(80);
  const aiCopied = await page.evaluate(() => sessionStorage.getItem('wb_test_clipboard') || '');
  assert(aiCopied.includes('[웅비렌탈 AI 추천 상담]') && aiCopied.includes('추천 결과'), 'AI 추천 카카오 상담 복사가 동작하지 않습니다.');
  const aiEvents = await page.evaluate(() => JSON.parse(localStorage.getItem('wb_conversion_events_v1') || '[]').map(x => x.type));
  assert(aiEvents.includes('rental_ai_open') && aiEvents.includes('rental_ai_recommend') && aiEvents.includes('rental_ai_compare') && aiEvents.includes('rental_ai_kakao') && aiEvents.includes('rental_ai_share') && aiEvents.includes('rental_ai_feedback') && aiEvents.includes('rental_quote_open') && aiEvents.includes('rental_quote_share'), 'AI 전환 이벤트 기록이 누락되었습니다.');
  await page.locator('#ai-recommend-close').click();
  await page.evaluate(() => {
    localStorage.removeItem('wb_rental_compare_v1');
    document.getElementById('compare-bar')?.remove();
  });
  const sharedUrl = await page.evaluate(() => JSON.parse(sessionStorage.getItem('wb_test_share') || '{}').url || '');
  await page.goto(sharedUrl, {waitUntil:'domcontentloaded'});
  await page.waitForSelector('#ai-recommend-dialog[open]');
  await page.waitForSelector('.ai-result-card');
  const sharedStatus = await page.locator('#ai-recommend-status').textContent();
  assert(sharedStatus.includes('공유된 추천 조건'), '공유된 AI 추천 링크가 같은 조건으로 복원되지 않습니다.');
  await page.locator('#ai-recommend-close').click();

  await page.goto('http://127.0.0.1:4173/rental/water-purifier/', {waitUntil:'domcontentloaded'});
  const categoryCanonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  assert(categoryCanonical === 'https://woongbts.kr/rental/water-purifier/', '정수기 카테고리 canonical이 올바르지 않습니다.');
  assert(await page.locator('.category-product').count() >= 1, '정수기 카테고리 SEO 페이지에 상품이 없습니다.');
  const categoryAiHref = await page.locator('.category-hero-actions .primary').getAttribute('href');
  assert(categoryAiHref && categoryAiHref.includes('ai=1') && categoryAiHref.includes('cat='), '카테고리 페이지 AI 추천 연결이 없습니다.');

  await page.goto('http://127.0.0.1:4173/rental/cards/', {waitUntil:'domcontentloaded'});
  await page.waitForSelector('.affiliate-card');
  const cardPathBefore = new URL(page.url()).pathname;
  await page.locator('#card-compare-jump').click();
  // Allow the intended smooth scroll to finish; taller readable type makes the
  // scroll distance longer than an arbitrary 180ms delay.
  await page.waitForFunction(() => document.querySelector('#affiliate-cards')?.getBoundingClientRect().top < 220, null, {timeout:4500});
  const cardPathAfter = new URL(page.url()).pathname;
  assert(cardPathBefore === '/rental/cards/' && cardPathAfter === '/rental/cards/', '카드 비교하기 클릭 시 렌탈 홈으로 이동합니다.');
  const cardTargetTop = await page.locator('#affiliate-cards').evaluate(el => el.getBoundingClientRect().top);
  assert(cardTargetTop < 220, '카드 비교하기 클릭 시 제휴카드 목록으로 이동하지 않습니다.');
  assert(await page.locator('#card-provider-tabs button').count() >= 8, '제휴카드 렌탈사 탭이 충분히 표시되지 않습니다.');
  const cardPageText = await page.locator('#affiliate-cards').textContent();
  assert(cardPageText.includes('코웨이') && cardPageText.includes('전월') && cardPageText.includes('할인'), '제휴카드 비교 정보가 표시되지 않습니다.');
  await page.locator('.card-detail').first().evaluate(el => { el.open = true; });
  const cardDetailPageText = await page.locator('.card-detail').first().textContent();
  assert(cardDetailPageText.includes('발급') || cardDetailPageText.includes('프로모션'), '제휴카드 비교 페이지에 상세 발급조건이 없습니다.');

  await page.goto('http://127.0.0.1:4173/rental/', {waitUntil:'domcontentloaded'});
  await page.waitForSelector('.recommend-card', {timeout:15000});
  await page.locator('[data-recommend-sort="monthly"]').click();
  assert(await page.locator('[data-recommend-sort="monthly"]').getAttribute('aria-pressed') === 'true', '월요금 정렬 버튼이 동작하지 않습니다.');
  await page.locator('[data-recommend-sort="gift"]').click();
  assert(await page.locator('[data-recommend-sort="gift"]').getAttribute('aria-pressed') === 'true', '사은품 정렬 버튼이 동작하지 않습니다.');
  await page.locator('[data-recommend-sort="recommend"]').click();
  assert(await page.locator('.recommend-preference').count() === 0, '고객 선호 순위 라벨이 추천상품에 노출됩니다.');

  await page.locator('#catalog-toggle').click();
  await page.waitForSelector('.catalog-card');
  // Regression: display:none + loading=lazy once left rental cards stuck on a W placeholder on iOS.
  await page.waitForFunction(() => {
    const images=[...document.querySelectorAll('#product-grid .catalog-card .catalog-product-image')].slice(0,3);
    return images.length===3 && images.every(img => img.naturalWidth>0 && img.classList.contains('is-ready') && getComputedStyle(img).display!=='none');
  }, null, {timeout:20000});
  assert(fullCatalogRequests >= 1, '전체 상품 열기 후 products.json이 로드되지 않았습니다.');

  await page.locator('[data-category-link="매트리스·프레임"]').click();
  await page.waitForFunction(() => document.querySelector('#category-filter')?.value === '매트리스·프레임');
  await page.waitForTimeout(80);
  const cowayMattress = await page.locator('.catalog-card').filter({hasText:'BEREX'}).count();
  assert(cowayMattress >= 1, '코웨이 BEREX 매트리스가 매트리스 카테고리에 표시되지 않습니다.');

  const compareButtons = page.locator('.catalog-card [data-compare-product]');
  const compareCount = await compareButtons.count();
  assert(compareCount >= 2, '차이 비교 테스트에 필요한 상품이 2개 미만입니다.');
  await compareButtons.nth(0).click();
  await compareButtons.nth(1).click();
  assert(await page.locator('#compare-bar').count() === 1, '상품 비교담기 바가 표시되지 않습니다.');
  await page.locator('#open-compare').click();
  assert(await page.locator('#compare-modal.open').count() === 1, '상품 비교 모달이 열리지 않습니다.');
  assert(await page.locator('#compare-diff-toggle').count() === 1, '차이만 보기 비교 기능이 없습니다.');
  assert(await page.locator('.compare-strengths article').count() >= 2, '상품별 자동 비교결론이 표시되지 않습니다.');
  const strengthText = await page.locator('.compare-strengths').textContent();
  const selectedCompareLabel=await page.locator('#compare-condition option:checked').textContent();
  assert(/월요금 최저|사은품 최대/.test(strengthText || '') || (/\(1\/\d+개\)/.test(selectedCompareLabel||'')&&/해당 조건 선택 가능/.test(strengthText||'')), '비교 자동결론은 실제 공통 조건이 있는 경우만 순위를 표시해야 합니다.');
  const compareHeading = await page.locator('.compare-title-row h2').textContent();
  assert(compareHeading.includes('같은 계약 조건'), '비교창이 동일 계약 조건으로 안내되지 않습니다.');
  assert(await page.locator('#compare-condition option').count() > 0, '비교 조건을 선택할 수 없습니다.');
  const rows = await page.locator('#compare-table-body').textContent();
  assert(rows.includes('카드 없이 월 렌탈료') && rows.includes('소유권 이전'), '비용·계약 조건이 비교표에 표시되지 않습니다.');
  await page.locator('#compare-diff-toggle').click();
  assert(await page.locator('#compare-table-body').getByText('주요 특징', {exact:true}).count() === 1, '상세 특징을 펼칠 수 없습니다.');
  await page.locator('.compare-close').click();
  const firstActionHeight = await page.locator('.catalog-card .product-actions .btn').first().evaluate(el => el.getBoundingClientRect().height);
  assert(firstActionHeight >= 44, '모바일 상품 버튼 높이가 44px 미만입니다.');

  // Same management code and term may represent distinct install/style options.
  await page.evaluate(async()=>{
    localStorage.setItem('wb_rental_compare_v1',JSON.stringify(['clover-2166','clover-2263']));
    await window.woongbiRentalCompare.open();
  });
  const optionsInCompare=await page.locator('#compare-condition option').allTextContents();
  assert(optionsInCompare.some(t=>t.includes('60개월 · 카운터 (2/2개)')) && optionsInCompare.some(t=>t.includes('60개월 · 스탠드 (2/2개)')), '카운터와 스탠드 선택값을 같은 관리 코드로 합치면 안 됩니다.');
  await page.locator('#compare-condition').selectOption({label:'60개월 · 카운터 (2/2개)'});
  const compareExact=await page.locator('.compare-links a').first().getAttribute('href');
  const compareParams=new URL(compareExact,'http://127.0.0.1:4173/rental/').searchParams;
  assert(compareParams.get('mgmt')==='standard-option'&&compareParams.get('term')==='60'&&JSON.parse(compareParams.get('opt'))[1]==='카운터', '비교 결과 링크가 정확히 선택된 세부 옵션을 포함해야 합니다.');
  const expectedCounter=JSON.parse(fs.readFileSync('rental/data/products.json','utf8')).products.find(p=>p.id==='clover-2166').options.find(o=>o.managementLabel==='카운터'&&Number(o.term)===60);
  await page.locator('.compare-close').click();
  await page.evaluate(()=>localStorage.removeItem('wb_rental_compare_v1'));
  await page.goto(compareExact,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#monthly-fee')?.textContent !== '-');
  assert((await page.locator('#generic-management button.active').textContent()).includes('카운터'),'비교 결과 링크가 카운터 옵션을 선택하지 않았습니다.');
  assert(Number((await page.locator('#monthly-fee').textContent()).replace(/[^0-9]/g,''))===expectedCounter.monthly,'상세 페이지의 선택된 월요금이 비교 조건과 일치하지 않습니다.');
  await page.locator('#rental-copy-selected-link').click();
  const exactCopy=await page.evaluate(()=>sessionStorage.getItem('wb_test_clipboard')||'');
  assert(JSON.parse(new URL(exactCopy).searchParams.get('opt'))[1]==='카운터','선택한 조건 링크 복사가 정확한 세부 옵션을 보존하지 않습니다.');
  await page.goto('http://127.0.0.1:4173/rental/product/clover-2166/?mgmt=standard-option&term=60&apply=1',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#rental-shared-option-warning');
  assert((await page.locator('#rental-apply-dialog[open]').count())===0,'세부 조건이 모호한 기존 링크에서 설치 신청을 자동으로 열면 안 됩니다.');
  await page.locator('#generic-management button').filter({hasText:'카운터'}).click();
  assert(await page.locator('#rental-shared-option-warning').count()===0,'직접 선택 후 공유 조건 안내가 사라지지 않습니다.');
  assert(JSON.parse(new URL(page.url()).searchParams.get('opt'))[1]==='카운터','수동 옵션 선택이 주소를 정확히 동기화하지 않습니다.');

  const aiApplyUrl = new URL(applyHref, 'http://127.0.0.1:4173/rental/').toString();
  const aiApplyParams = new URL(aiApplyUrl).searchParams;
  await page.goto(aiApplyUrl, {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => document.querySelector('#monthly-fee')?.textContent !== '-');
  await page.waitForSelector('#rental-apply-dialog[open]');
  const selectedManagement = await page.locator('#generic-management button.active').getAttribute('data-value');
  const selectedTerm = await page.locator('#generic-term button.active').getAttribute('data-value');
  assert(selectedManagement === aiApplyParams.get('mgmt') && selectedTerm === aiApplyParams.get('term'), 'AI 추천 조건이 상세페이지에 그대로 선택되지 않았습니다.');
  const cleanCanonical = await page.locator('#product-canonical').getAttribute('href');
  assert(cleanCanonical && /\/rental\/product\/[^/]+\/$/.test(cleanCanonical), '깨끗한 상품 URL canonical이 동작하지 않습니다.');
  await page.locator('#rental-apply-close').click();

  await page.goto('http://127.0.0.1:4173/rental/product.html?id=clv-10316', {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => {
    const el = document.querySelector('#monthly-fee');
    return el && el.textContent && el.textContent !== '-';
  }, null, {timeout:15000});

  const recentStored = await page.evaluate(() => JSON.parse(localStorage.getItem('wb_rental_recent_v1') || '[]').some(x => x.id === 'clv-10316'));
  assert(recentStored, '최근 본 상품 저장이 동작하지 않습니다.');
  const canonical = await page.locator('#product-canonical').getAttribute('href');
  assert(canonical && canonical.includes('/rental/product/clv-10316/'), '상품 canonical URL이 깨끗한 상품 경로로 갱신되지 않았습니다.');
  const freshnessText = await page.locator('#product-freshness').textContent();
  assert(/자료 갱신 \d{4}\.\d{2}\.\d{2}/.test(freshnessText || ''), '상품 정책 확인일 표시가 없습니다.');
  assert(await page.locator('.product-trust-section').count() === 1, '상품 상세 안심 상담 영역이 없습니다.');
  const generatedDescription = await page.locator('#generic-description').textContent();
  assert(generatedDescription && generatedDescription.includes('비교'), '웅비렌탈 자체 상품 설명이 생성되지 않았습니다.');
  assert(await page.locator('#generic-recommend-audience span').count() >= 1, '이런 분께 추천 영역이 생성되지 않았습니다.');
  const cardPreviewCount = await page.locator('#affiliate-card-preview article').count();
  assert(cardPreviewCount >= 1 || await page.locator('#affiliate-card-section[hidden]').count() === 1, '상품별 제휴카드 미리보기 상태가 올바르지 않습니다.');
  await page.goto('http://127.0.0.1:4173/rental/product/chp-7220n/', {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => document.querySelector('#monthly-fee')?.textContent !== '-');
  const initialManagement=await page.locator('#generic-management button.active').getAttribute('data-value');
  const initialTerm=await page.locator('#generic-term button.active').getAttribute('data-value');
  const cowayProduct=JSON.parse(fs.readFileSync('rental/data/products.json','utf8')).products.find(p=>p.id==='chp-7220n');
  for(const mgmt of ['visit','self']) {
    const option=cowayProduct.options.find(o=>o.management===mgmt&&Number(o.term)===60);
    if(!option) continue;
    await page.locator('#generic-management button[data-value="'+mgmt+'"]').click();
    await page.locator('#generic-term button[data-value="60"]').click();
    const amount=Number((await page.locator('#gift-fee').textContent()).replace(/[^0-9]/g,''));
    assert(amount===Math.floor(Number(option.gift)/1000)*1000,'선택 옵션의 사은품이 원본 자료와 일치하지 않습니다.');
    const label=await page.locator('.quote-basis [data-policy-month]').textContent();
    if(option.giftPolicyMonth){
      const [y,m]=option.giftPolicyMonth.split('-');
      assert(label.includes(y+'년 '+Number(m)+'월 기준'),'선택 옵션 사은품 기준월이 원본 자료와 다릅니다.');
    }else assert(label.includes('확인 필요'),'미확인 옵션에 최신 정책 표시가 붙었습니다.');
  }
  await page.locator('#generic-management button[data-value="'+initialManagement+'"]').click();
  await page.locator('#generic-term button[data-value="'+initialTerm+'"]').click();
  await page.waitForSelector('#generic-card-row:not([hidden])');
  const cardLayout=await page.evaluate(()=>{const q=document.querySelector('.quote-box').getBoundingClientRect(),r=document.querySelector('#generic-card-row').getBoundingClientRect(),c=document.querySelector('#rental-card-select').getBoundingClientRect();return {q:q.width,r:r.width,c:c.width}});
  assert(cardLayout.r>=cardLayout.q-6&&cardLayout.c>=cardLayout.r-42,'제휴카드 선택 영역이 모바일에서 반쪽으로 표시됩니다: '+JSON.stringify(cardLayout));
  const cowayMonthly = Number((await page.locator('#monthly-fee').textContent()).replace(/[^0-9]/g,''));
  assert(Number((await page.locator('#card-fee').textContent()).replace(/[^0-9]/g,''))===cowayMonthly,'카드 선택 전에는 기본 렌탈료여야 합니다.');
  await page.locator('#rental-card-select').selectOption('코웨이 ICON 우리카드');
  await page.locator('#rental-card-tier').selectOption('basic-0');
  assert(Number((await page.locator('#card-fee').textContent()).replace(/[^0-9]/g,''))===cowayMonthly,'조건 확인 전에 카드할인이 적용되면 안 됩니다.');
  await page.locator('#rental-card-confirmed').check();
  const cowayCardMonthly = Number((await page.locator('#card-fee').textContent()).replace(/[^0-9]/g,''));
  const cowayCardNote = await page.locator('#card-fee-note').textContent();
  assert(cowayMonthly > 0 && cowayCardMonthly === Math.max(0,cowayMonthly - 13000), '선택한 코웨이 제휴카드 예상 월요금 계산이 올바르지 않습니다.');
  assert(cowayCardNote.includes('전월 30만원') && cowayCardNote.includes('기본 할인'), '제휴카드 예상 월요금 계산 근거가 표시되지 않습니다.');
  const baseMonthlyText = await page.locator('#card-base-monthly').textContent();
  const cardDiscountText = await page.locator('#card-discount').textContent();
  assert(Number(baseMonthlyText.replace(/[^0-9]/g,''))===cowayMonthly && cardDiscountText.includes('−13,000원'), '렌탈료/카드할인 내역이 올바르지 않습니다.');
  const selectedSummaryText = await page.locator('#selected-condition-summary').textContent();
  assert(selectedSummaryText.includes('월 ') && selectedSummaryText.includes('사은품'), '현재 선택 조건 한줄 요약이 표시되지 않습니다.');
  assert(await page.locator('#product-faq details').count() >= 6, '상품 FAQ가 충분히 표시되지 않습니다.');
  const faqText = await page.locator('#product-faq').textContent();
  assert(faqText.includes('설치비는 면제') && faqText.includes('제휴카드는 꼭'), 'FAQ에 설치비 면제/제휴카드 안내가 없습니다.');
  const typography = await page.evaluate(() => {
    const data={};
    for (const [key,query] of Object.entries({
      faq:'.product-faq-list summary',faqAnswer:'.product-faq-list p',
      contract:'.contract-key-grid span',cardNote:'#card-fee-note',
      installation:'.installation-quick-note span',
      alternate:'.product-alternative-card>div>a',
      telecom:'.rental-cross-sell-box a'
    })) {
      const el=document.querySelector(query);
      if(!el) continue;
      const style=getComputedStyle(el);
      data[key]={size:parseFloat(style.fontSize),weight:parseInt(style.fontWeight,10),height:el.getBoundingClientRect().height,background:style.backgroundColor};
    }
    return data;
  });
  assert(typography.faq?.size>=15.9 && typography.faqAnswer?.size>=14.9, 'FAQ 질문과 답변이 아직 너무 작습니다.');
  assert(typography.contract?.size>=13.4 && typography.installation?.size>=14.9, '계약/설치 안내문 가독성이 부족합니다.');
  assert(typography.cardNote?.size>=13.5, '제휴카드 할인 조건이 아직 너무 작습니다.');
  assert(typography.alternate?.height>=44 && typography.alternate.background!=='rgba(0, 0, 0, 0)', '다른 상품 조건 비교 버튼에 색상이 없습니다.');
  assert(typography.telecom?.height>=44 && typography.telecom.background!=='rgba(0, 0, 0, 0)', '웅비통신 계산기 이동 버튼이 작습니다.');
  assert(await page.locator('.product-extra-details:not([open])').count() === 1, '부가정보가 기본 접힘 상태가 아닙니다.');
  const contractText = await page.locator('.contract-key-box').textContent();
  assert(contractText.includes('계약기간') && contractText.includes('의무사용기간') && contractText.includes('소유권 이전') && contractText.includes('설치비') && contractText.includes('면제'), '계약 핵심조건 요약이 부족합니다.');
  const installQuickText = await page.locator('.installation-quick-note').textContent();
  assert(installQuickText.includes('설치비 면제') && installQuickText.includes('재고') && installQuickText.includes('설치지역'), '설치비/설치일정 안내가 없습니다.');
  assert(await page.locator('#product-alternatives:not([hidden]) .product-alternative-card').count() >= 1, '다른 상품 추천이 표시되지 않습니다.');
  const totalState = await page.evaluate(() => {
    const row=document.querySelector('#total-rent-row');
    if(!row || row.hidden) return {hidden:true};
    const monthly=Number((document.querySelector('#monthly-fee')?.textContent||'').replace(/[^0-9]/g,''));
    const term=Number((document.querySelector('#contract-term')?.textContent||'').replace(/[^0-9]/g,''));
    const total=Number((document.querySelector('#total-rent-fee')?.textContent||'').replace(/[^0-9]/g,''));
    return {hidden:false,monthly,term,total};
  });
  assert(totalState.hidden || (totalState.monthly > 0 && totalState.term > 0 && totalState.total === totalState.monthly * totalState.term), '총 예상 렌탈료 계산이 단순 환산 기준과 맞지 않습니다.');
  const reassuranceText = await page.locator('.apply-reassurance').textContent();
  assert(reassuranceText.includes('신청 즉시 결제되지 않습니다') && reassuranceText.includes('설치비 면제'), '신청 전 안심 안내가 없습니다.');
  await page.locator('#card-fee-more').scrollIntoViewIfNeeded();
  const cardScrollBefore = await page.evaluate(() => window.scrollY);
  await page.locator('#card-fee-more').click();
  await page.waitForSelector('#affiliate-card-dialog[open]');
  const cardDialogText = await page.locator('#affiliate-card-dialog').textContent();
  // The promo headline wording changes month to month (e.g. '2026년 12월 추가 할인 (발급 전 확인)'),
  // so check the month-stamped promo headline plus its target/registration rows instead of a fixed phrase.
  assert(cardDialogText.includes('코웨이 ICON 우리카드') && cardDialogText.includes('발급·실적·유의사항') && cardDialogText.includes('자동납부') && /20\d{2}년 \d{1,2}월[^0-9]{0,10}추가 할인/.test(cardDialogText) && (cardDialogText.includes('신규발급') || cardDialogText.includes('발급 전 확인')) && cardDialogText.includes('대상조건') && cardDialogText.includes('등록조건'), '제휴카드 상세 발급조건/유의사항이 표시되지 않습니다.');
  const cardScrollAfter = await page.evaluate(() => window.scrollY);
  assert(Math.abs(cardScrollAfter - cardScrollBefore) <= 2, '카드조건 보기 클릭 시 페이지가 먼 위치로 이동합니다.');
  await page.locator('#affiliate-card-dialog-close').click();
  await page.locator('#rental-card-tier').selectOption('basic-1');
  assert(!await page.locator('#rental-card-confirmed').isChecked(),'새 실적구간은 조건을 다시 확인해야 합니다.');
  await page.locator('#rental-card-confirmed').check();
  assert(Number((await page.locator('#card-fee').textContent()).replace(/[^0-9]/g,''))===Math.max(0,cowayMonthly-17000),'실적구간 변경 금액이 잘못됐습니다.');
  await page.locator('#generic-term button').filter({hasText:'84개월'}).click();
  await page.waitForFunction(()=>document.querySelector('#card-base-monthly')?.textContent===document.querySelector('#monthly-fee')?.textContent);
  const changedMonthly=Number((await page.locator('#monthly-fee').textContent()).replace(/[^0-9]/g,''));
  assert(await page.locator('#rental-card-select').inputValue()==='코웨이 ICON 우리카드','계약기간 변경 시 카드 선택을 유지해야 합니다.');
  assert(Number((await page.locator('#card-fee').textContent()).replace(/[^0-9]/g,''))===Math.max(0,changedMonthly-17000),'계약기간 변경 시 같은 카드로 다시 계산해야 합니다.');
  await page.locator('#rental-card-select').selectOption('');
  assert(Number((await page.locator('#card-fee').textContent()).replace(/[^0-9]/g,''))===changedMonthly,'미적용 선택 시 기본 렌탈료로 돌아가야 합니다.');
  await page.locator('#affiliate-card-fold:not([open]) > summary').click();
  await page.locator('.rental-card-shortcut').nth(1).click();
  assert(await page.locator('#rental-card-select').inputValue()==='마이 코웨이 하나카드','하단 카드 버튼과 계산기 선택이 연결돼야 합니다.');
  await page.locator('#rental-card-tier').selectOption('basic-0');
  await page.locator('#rental-card-confirmed').check();
  const selectedCardNote = await page.locator('#card-fee-note').textContent();
  assert(selectedCardNote && selectedCardNote.includes('하나카드'), '선택 카드가 계산 결과에 표시되지 않습니다.');
  const jsonLd = await page.locator('#product-jsonld').textContent();
  assert(jsonLd && /"@type"\s*:\s*"Service"/.test(jsonLd), '상품 구조화 데이터가 렌탈 Service로 생성되지 않았습니다.');
  assert(/("serviceType"\s*:|serviceType)/.test(jsonLd) && jsonLd.includes('provider'), '렌탈 서비스 유형·판매자 정보가 구조화 데이터에 없습니다.');
  assert(!/"@type"\s*:\s*"Product"/.test(jsonLd), '리뷰 없는 상품에 Product 스키마가 남아 있습니다.');

  await page.locator('#rental-share-quote').click();
  const sheet=page.locator('#quote-handoff[open]');
  await sheet.waitFor();
  const text=await sheet.locator('textarea').inputValue();
  assert(text.includes('월 렌탈료: '+changedMonthly.toLocaleString('ko-KR')+'원'),'선택한 월요금이 견적서에 반영되지 않았습니다.');
  assert(text.includes('고객사은품:')&&text.includes('사은품 정책:')&&text.includes('제휴카드 선택: 마이 코웨이 하나카드'),'사은품·카드 조건이 견적서에 반영되지 않았습니다.');
  assert(await sheet.locator('[data-kakao]').getAttribute('href') === 'https://pf.kakao.com/_xbrVrxb','렌탈 전용 상담이 아닙니다.');
  assert(await sheet.locator('.quote-sheet-paper pre').isVisible(),'한 장 견적서 미리보기가 표시되지 않습니다.');
  await sheet.locator('[data-share]').click();
  await page.waitForFunction(()=>Boolean(sessionStorage.getItem('wb_test_share')));
  const sharedQuote = await page.evaluate(() => JSON.parse(sessionStorage.getItem('wb_test_share') || '{}'));
  assert((sharedQuote.text || '').includes('[웅비렌탈 한눈견적]') && (sharedQuote.text || '').includes('설치비: 면제') && sharedQuote.url, '상품 상세 견적 공유가 동작하지 않습니다.');
  const quoteShareEvent = await page.evaluate(() => JSON.parse(localStorage.getItem('wb_conversion_events_v1') || '[]').some(x => x.type === 'rental_quote_share'));
  assert(quoteShareEvent, '상품 상세 견적 공유 전환 이벤트가 기록되지 않았습니다.');
  await sheet.locator('[data-close]').click();

  await page.locator('#rental-apply-open').click();
  assert(await page.locator('#rental-apply-dialog[open]').count() === 1, '온라인 렌탈 신청창이 열리지 않습니다.');
  const applyReassuranceText = await page.locator('.rental-apply-reassurance').textContent();
  assert(applyReassuranceText.includes('결제되거나 계약이 확정되지 않습니다') && applyReassuranceText.includes('설치비 면제'), '신청창 안심 안내가 없습니다.');
  assert(await page.locator('#rental-apply-company').count() === 1, '신청 스팸 방지 honeypot 필드가 없습니다.');
  const honeypotBox = await page.locator('#rental-apply-company').boundingBox();
  assert(!honeypotBox || honeypotBox.x < 0 || honeypotBox.width <= 1, 'honeypot 필드가 고객 화면에 노출됩니다.');
  await page.waitForFunction(() => document.querySelector('#rental-processing-policy')?.textContent?.includes('최대 90일'));
  const billingLabel = await page.locator('#rental-billing-required-label').textContent();
  assert(billingLabel.includes('선택'), '정책상 선택인 결제방식이 필수로 노출됩니다.');
  assert(await page.locator('#rental-billing-details:not([open])').count() === 1, '선택 결제방식이 기본 펼침 상태입니다.');
  await page.locator('#rental-billing-details').evaluate(el => { el.open = true; });
  const paymentWarning = await page.locator('.rental-billing p').textContent();
  assert(paymentWarning.includes('실제 결제방식') && paymentWarning.includes('공식 계약 절차'), '결제방식 후속 입력 안내가 없습니다.');
  await page.locator('#rental-apply-name').fill('테스트고객');
  await page.locator('#rental-apply-phone').fill('01012345678');
  await page.locator('#rental-apply-address').fill('부산광역시 테스트 주소');
  await page.locator('#rental-processing-ack').check();
  await page.locator('#rental-third-party-consent').check();
  const giftDepositNote = await page.locator('#rental-apply-gift-note').textContent();
  assert(giftDepositNote.includes('설치 후 1주일 이내 입금'), '사은품 입금 안내가 없습니다.');
  const giftReturnNote = await page.locator('#rental-apply-gift-return-note').textContent();
  assert(giftReturnNote.includes('1년 이내') && giftReturnNote.includes('반환'), '사은품 반환 안내가 없습니다.');
  await page.waitForTimeout(700);
  await page.locator('#rental-apply-submit').click();
  await page.waitForSelector('#rental-apply-success-dialog[open]');
  assert(submittedRentalBody && submittedRentalBody.product_url && /[?&]src=naver-search/.test(submittedRentalBody.product_url), '렌탈 신청에 유입경로가 이어지지 않습니다.');
  assert(submittedRentalBody.billing_method === '' && submittedRentalBody.billing_issuer === '', '선택 결제방식이 입력하지 않았는데 강제로 저장됩니다.');
  assert(await page.locator('#rental-apply-dialog[open]').count() === 0, '신청 성공 후 입력창이 닫히지 않습니다.');
  const successTitle = await page.locator('#rental-apply-success-title').textContent();
  const successMessage = await page.locator('#rental-apply-success-dialog > .rental-apply-success-card > p').textContent();
  assert(successTitle.includes('신청이 접수되었습니다') && successMessage.includes('조건을 확인하고 연락'), '신청 완료 팝업 문구가 올바르지 않습니다.');
  assert(await page.locator('.rental-success-steps li').count() === 5, '신청 이후 진행단계가 5단계로 표시되지 않습니다.');
  const successFlowText = await page.locator('.rental-success-steps').textContent();
  assert(successFlowText.includes('렌탈사 공식 접수') && successFlowText.includes('설치비 면제'), '신청 완료 후 다음 단계 안내가 부족합니다.');
  const successCondition = await page.locator('#rental-success-condition').textContent();
  assert(successCondition.includes('설치비 면제'), '신청 완료 선택조건에 설치비 면제가 표시되지 않습니다.');
  const applySuccess = await page.evaluate(() => JSON.parse(localStorage.getItem('wb_conversion_events_v1') || '[]').some(x => x.type === 'rental_apply_success'));
  assert(applySuccess, '렌탈 신청 성공 전환 이벤트가 기록되지 않았습니다.');
  const crmSaved = await page.evaluate(() => JSON.parse(localStorage.getItem('wb_rental_crm_v1') || '[]')[0] || null);
  assert(crmSaved && crmSaved.id && crmSaved.status === '접수' && !('phone' in crmSaved) && !('name' in crmSaved), '개인정보 없는 CRM 신청상태 저장이 동작하지 않습니다.');
  await page.locator('#rental-apply-success-confirm').click();
  assert(await page.locator('#rental-apply-success-dialog[open]').count() === 0, '신청 완료 팝업이 확인 버튼으로 닫히지 않습니다.');


  const analyticsReady = await page.evaluate(() => typeof window.woongbiTrackConversion === 'function');
  assert(analyticsReady, '렌탈 전환 추적기가 로드되지 않았습니다.');
  const initialRentalEvents = await page.evaluate(() => JSON.parse(localStorage.getItem('wb_conversion_events_v1') || '[]').filter(x => x.type === 'rental_product_view').length);
  assert(initialRentalEvents >= 1, '렌탈 상품 상세 조회 이벤트가 기록되지 않았습니다.');

  const selectors = await page.locator('.selector-step-block').count();
  assert(selectors === 2, '상세페이지의 2단계 선택 UI가 보이지 않습니다.');

  const buttonHeights = await page.locator('.selector-step-block button').evaluateAll(els => els.map(el => el.getBoundingClientRect().height));
  assert(buttonHeights.length > 0 && Math.min(...buttonHeights) >= 44, '상세 조건 버튼의 모바일 터치 영역이 작습니다.');

  await page.locator('#rental-kakao-consult').evaluate(el => el.addEventListener('click', e => e.preventDefault()));
  await page.locator('#rental-kakao-consult').click();
  await page.waitForTimeout(80);
  const copied = await page.evaluate(() => sessionStorage.getItem('wb_test_clipboard') || '');
  assert(copied.includes('[웅비렌탈 상담]') && copied.includes('월 렌탈료:') && copied.includes('고객사은품:'), '카카오톡 상담용 선택조건 복사가 동작하지 않습니다.');
  const kakaoEvent = await page.evaluate(() => JSON.parse(localStorage.getItem('wb_conversion_events_v1') || '[]').some(x => x.type === 'rental_kakao_click'));
  assert(kakaoEvent, '렌탈 카카오톡 상담 전환 이벤트가 기록되지 않았습니다.');

  const detailOverflow = await page.evaluate(() => {
    window.scrollTo(9999, 0);
    const x = window.scrollX;
    window.scrollTo(0, 0);
    return {
      x,
      sticky: document.querySelector('.sticky-quote-inner')?.scrollWidth || 0,
      stickyClient: document.querySelector('.sticky-quote-inner')?.clientWidth || 0
    };
  });
  assert(detailOverflow.x === 0, '상세페이지가 페이지 전체 단위로 가로 스크롤됩니다.');
  assert(detailOverflow.sticky <= detailOverflow.stickyClient + 2, '모바일 하단 견적바가 넘칩니다.');
  const stickyPriceBox = await page.locator('.sticky-price').boundingBox();
  const stickyApplyBox = await page.locator('#rental-apply-sticky').boundingBox();
  const stickyConsultBox = await page.locator('#rental-kakao-sticky').boundingBox();
  const viewport = page.viewportSize();
  assert(stickyPriceBox && stickyPriceBox.x >= 0 && stickyPriceBox.x + stickyPriceBox.width <= viewport.width, '월요금 영역이 모바일 화면 밖으로 잘립니다.');
  assert(stickyApplyBox && stickyApplyBox.x >= 0 && stickyApplyBox.x + stickyApplyBox.width <= viewport.width, '신청하기 버튼이 모바일 화면 밖으로 잘립니다.');
  assert(stickyConsultBox && stickyConsultBox.x >= 0 && stickyConsultBox.x + stickyConsultBox.width <= viewport.width, '상담하기 버튼이 모바일 화면 밖으로 잘립니다.');

  await page.goto('http://127.0.0.1:4173/rental/ops/', {waitUntil:'domcontentloaded'});
  assert(await page.locator('meta[name="robots"]').getAttribute('content') === 'noindex,nofollow,noarchive', '운영자 대시보드가 검색 차단되지 않았습니다.');
  await page.waitForSelector('#ops-kpis .ops-kpi');
  assert(await page.locator('#ops-funnel .ops-stage').count() === 6, '운영자 대시보드 전환 퍼널이 표시되지 않습니다.');
  assert(await page.locator('#ops-crm .ops-crm-row').count() >= 1, '운영자 대시보드 CRM 진행상태가 표시되지 않습니다.');
  await page.locator('#ops-crm select').first().selectOption('상담중');
  const crmStatus = await page.evaluate(() => JSON.parse(localStorage.getItem('wb_rental_crm_v1') || '[]')[0]?.status || '');
  assert(crmStatus === '상담중', 'CRM 진행상태 변경이 저장되지 않습니다.');
  assert(await page.locator('#ops-verification .ops-list-row').count() >= 3, '상품 데이터 확인상태가 표시되지 않습니다.');

  // 작은 모바일 화면에서도 AI 모달이 가로로 넘치지 않는지 추가 점검합니다.
  const compactContext = await browser.newContext({viewport:{width:375,height:667},isMobile:true,hasTouch:true});
  const compactPage = await compactContext.newPage();
  await compactPage.goto('http://127.0.0.1:4173/rental/', {waitUntil:'domcontentloaded'});
  await compactPage.waitForSelector('.recommend-card', {timeout:15000});
  const compactNotice=compactPage.locator('#rental-ai-call-notice');
  await compactNotice.waitFor({state:'visible'});
  assert(await compactNotice.evaluate(el=>el.getBoundingClientRect().width<=330&&el.scrollWidth<=el.clientWidth+1),'375px에서 AI 전화 안내가 넘칩니다.');
  await compactNotice.locator('[data-close]').click();
  await compactPage.locator('[data-ai-recommend-open]').first().click();
  await compactPage.waitForSelector('#ai-recommend-dialog[open]');
  const compactOverflow = await compactPage.evaluate(() => {
    const dialog = document.querySelector('#ai-recommend-dialog');
    const panel = document.querySelector('.ai-recommend-panel');
    return {
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      dialog: dialog ? dialog.scrollWidth - dialog.clientWidth : 999,
      panel: panel ? panel.scrollWidth - panel.clientWidth : 999
    };
  });
  assert(compactOverflow.page <= 1 && compactOverflow.dialog <= 1 && compactOverflow.panel <= 1, '375px 모바일에서 AI 추천창이 가로로 넘칩니다.');
  await compactContext.close();


  // Separate full affiliate-card catalog must also be readable on a phone.
  const cardsPage=await context.newPage();
  await cardsPage.goto('http://127.0.0.1:4173/rental/cards/',{waitUntil:'domcontentloaded'});
  await cardsPage.waitForSelector('#card-grid .affiliate-card',{timeout:15000});
  const cardsAtStart=await cardsPage.locator('#card-grid .affiliate-card').count();
  assert(cardsAtStart===3,'제휴카드 전체보기에서 코웨이 카드 3개가 표시되지 않습니다.');
  const cardStyle=await cardsPage.evaluate(()=>{
    const get=(sel)=>{
      const el=document.querySelector(sel),style=el&&getComputedStyle(el);
      return el?{size:parseFloat(style.fontSize),weight:parseInt(style.fontWeight,10),height:el.getBoundingClientRect().height}:null;
    };
    return {
      tabs:document.querySelectorAll('#card-provider-tabs button').length,
      provider:get('.card-provider-tabs button'),
      title:get('.affiliate-card h3'),
      spend:get('.affiliate-card .card-tier span'),
      discount:get('.affiliate-card .card-tier strong'),
      savings:get('.affiliate-card .card-max'),
      discountValue:get('.affiliate-card .card-max-amount'),
      detail:get('.affiliate-card .card-detail summary'),
      annual:get('.affiliate-card .annual'),
      notice:get('.card-notice p')
    };
  });
  assert(cardStyle.tabs>=6,'제휴카드 렌탈사 탭 목록을 찾을 수 없습니다.');
  for(const [key,minSize,minWeight] of [
    ['provider',14.9,850],['title',18.9,900],
    ['spend',14.9,750],['discount',16.9,900],
    ['savings',17.9,900],['discountValue',23.9,950],['detail',15.9,850],
    ['annual',13.9,700],['notice',14.9,700]
  ]){
    const row=cardStyle[key];
    assert(row && row.size>=minSize && row.weight>=minWeight,
      '제휴카드 '+key+' 글씨가 여전히 작거나 얇습니다: '+JSON.stringify(row));
  }
  assert(cardStyle.provider.height>=44,'제휴카드 렌탈사 선택 버튼의 터치 높이가 부족합니다.');
  // Issuing/spending cautions open by default; verify this specific disclosure
  // toggles in both directions without assuming only one card can be open.
  const cardDetail=cardsPage.locator('.affiliate-card .card-detail:not(.promo-detail)').last();
  const detailWasOpen=await cardDetail.getAttribute('open')!==null;
  await cardDetail.locator('summary').click();
  assert((await cardDetail.getAttribute('open')!==null)!==detailWasOpen,
    '제휴카드 실적·유의사항 접기/펼치기가 동작하지 않습니다.');
  await cardDetail.locator('summary').click();
  assert((await cardDetail.getAttribute('open')!==null)===detailWasOpen,
    '제휴카드 실적·유의사항을 원래 상태로 되돌릴 수 없습니다.');
  await cardsPage.locator('[data-provider="skmagic"]').click();
  await cardsPage.waitForFunction(()=>document.querySelector('#card-grid .affiliate-card h3')?.textContent.includes('SK'));
  assert(await cardsPage.locator('#card-grid .affiliate-card').count()===3,
    '제휴카드 카드사 변경 후 상품 목록이 표시되지 않습니다.');
  const cardsOverflow=await cardsPage.evaluate(()=>{
    window.scrollTo(9999,0);
    return window.scrollX;
  });
  assert(cardsOverflow===0,'제휴카드 전체보기 페이지가 모바일에서 가로로 밀립니다.');
  console.log('Rental affiliate cards 21 entries: mobile typography, provider tabs, details and overflow passed.');
  await cardsPage.close();

  console.log('Rental mobile smoke test passed.');
  await browser.close();
})().catch(err => {
  console.error(err);
  process.exit(1);
});
