(() => {
  'use strict';

  // Product routes are generated from the shared product template. Keep any
  // existing rental consultation links on the dedicated Rental channel.
  document.querySelectorAll('a[href*="pf.kakao.com/_nWwNT"]').forEach(link => {
    link.href = 'https://pf.kakao.com/_xbrVrxb';
  });

  // Quote and installation are different actions. Keep the existing
  // links, event handlers and form validation; clarify both before they open.
  function labelRentalActions() {
    const actions = [
      ['rental-kakao-consult', '카톡 견적 문의', '주소 입력 없이'],
      ['rental-kakao-sticky', '카톡 견적 문의', '주소 입력 없이'],
      ['rental-apply-open', '설치 신청', '설치주소 필요'],
      ['rental-apply-sticky', '설치 신청', '설치주소 필요']
    ];
    for (const [id, label, hint] of actions) {
      const action = document.getElementById(id);
      if (!action) continue;
      const title = document.createElement('span');
      const note = document.createElement('small');
      title.textContent = label;
      note.textContent = hint;
      action.classList.add('rental-intent-cta');
      action.replaceChildren(title, document.createTextNode(' '), note);
    }
    const help = document.querySelector('.detail-actions .consult-copy-help');
    if (help) help.textContent = '견적만 궁금하시면 주소 입력 없이 카톡으로 물어보세요. 선택한 조건을 복사해 드려요. 설치 신청에는 설치주소가 필요합니다. 계좌번호·카드번호 전체는 받지 않으며, 결제정보는 렌탈사 공식 계약 단계에서 입력합니다.';
    const dialog = document.getElementById('rental-apply-dialog');
    const heading = dialog?.querySelector('.rental-apply-head strong');
    if (heading) {
      heading.id = 'rental-apply-title';
      heading.textContent = '설치 신청';
      dialog.setAttribute('aria-labelledby', heading.id);
    }
    const submit = document.getElementById('rental-apply-submit');
    if (submit) submit.textContent = '설치 신청 접수하기';
  }
  labelRentalActions();

  const params = new URLSearchParams(location.search);
  const cleanMatch = location.pathname.match(/^\/rental\/product\/([^/]+)\/?$/);
  let cleanId = '';
  try { cleanId = cleanMatch ? decodeURIComponent(cleanMatch[1]) : ''; } catch (_) { cleanId = cleanMatch?.[1] || ''; }
  const id = params.get('id') || cleanId;
  const preferredManagement = params.get('mgmt') || '';
  const preferredTerm = params.get('term') || '';
  const preferredOpt = params.get('opt') || '';
  const autoApplyRequested = params.get('apply') === '1';
  const aiEntryRequested = params.get('from') === 'ai';
  const won = n => Number(n).toLocaleString('ko-KR') + '원';
  // Customer gift amounts are rounded down, never monthly fees or card discounts.
  const giftInThousands = value => {
    if (value == null || value === '') return null;
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? Math.floor(amount / 1000) * 1000 : null;
  };
  const normalizeGiftOptions = item => {
    if (!Array.isArray(item?.options)) return;
    item.options.forEach(option => {
      if (option.gift != null && option.gift !== '') option.gift = giftInThousands(option.gift);
    });
  };
  const IMAGE_REV = '20261013-productcuts4';
  const RENTAL_ENTRY_KEY = 'wb_rental_entry_v1';
  const RECENT_KEY = 'wb_rental_recent_v1';
  const RENTAL_APPLY_SUCCESS_KEY = 'wb_rental_apply_success_v1';
  const RENTAL_CRM_KEY = 'wb_rental_crm_v1';
  const RENTAL_APPLICATION_BASE = 'https://woongbi-consent.woongbts.workers.dev';
  let policyGeneratedAt = '';
  let catalogUpdatedAt = '';
  let rentalApplicationPolicy = null;
  let rentalFormOpenedAt = 0;
  let allProducts = [];
  let billingRequiredByPolicy = false;
  const rentalAnalyticsPath = () => '/rental/product/' + encodeURIComponent(String(product?.id || id || 'unknown'));
  function trackRental(type, detail = {}) {
    if (typeof window.woongbiTrackConversion !== 'function') return;
    window.woongbiTrackConversion(type, {
      ...detail,
      product_id: product?.id || id || '',
      analyticsPath: rentalAnalyticsPath()
    });
  }
  function rentalEntryLabel() {
    let entry = 'direct';
    try { entry = sessionStorage.getItem(RENTAL_ENTRY_KEY) || 'direct'; } catch (_) {}
    return ({recommend:'추천상품',catalog:'전체상품',ai:'AI 추천',direct:'직접 상세페이지'})[entry] || entry;
  }
  function acquisitionContext() {
    try {
      if (typeof window.woongbiSiteAnalyticsContext === 'function') {
        const c = window.woongbiSiteAnalyticsContext();
        if (c) return c;
      }
    } catch (_) {}
    let source='direct', firstSource='direct', landing='', campaign='', medium='';
    try {
      source=sessionStorage.getItem('wb_site_source_v1')||source;
      firstSource=localStorage.getItem('wb_site_first_source_v1')||firstSource;
      landing=sessionStorage.getItem('wb_site_landing_v1')||'';
      campaign=sessionStorage.getItem('wb_site_campaign_v1')||'';
      medium=sessionStorage.getItem('wb_site_medium_v1')||'';
    } catch (_) {}
    return {source,first_source:firstSource,landing_path:landing,campaign,medium};
  }
  function applicationProductUrl() {
    const u = new URL(location.href);
    u.hash = '';
    const c = acquisitionContext();
    if (c.source) u.searchParams.set('src', String(c.source).slice(0,80));
    if (c.first_source) u.searchParams.set('first_src', String(c.first_source).slice(0,80));
    if (c.campaign && !u.searchParams.has('utm_campaign')) u.searchParams.set('utm_campaign', String(c.campaign).slice(0,100));
    if (c.medium && !u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', String(c.medium).slice(0,80));
    return u.toString();
  }
  function normalizePhone(value) {
    return String(value || '').replace(/[^0-9]/g,'');
  }
  function isValidMobilePhone(value) {
    return /^01(?:0|1|[6-9])\d{7,8}$/.test(normalizePhone(value));
  }
  function isSpamInquiry(value) {
    const text=String(value||'');
    const links=(text.match(/https?:\/\/|www\./gi)||[]).length;
    return links>3 || /(.)\1{18,}/u.test(text);
  }
  function lastSuccessfulApplication() {
    try { return JSON.parse(localStorage.getItem(RENTAL_APPLY_SUCCESS_KEY)||'null'); } catch (_) { return null; }
  }
  function saveSuccessfulApplication(phone) {
    try { localStorage.setItem(RENTAL_APPLY_SUCCESS_KEY,JSON.stringify({product_id:product?.id||'',phone:normalizePhone(phone),at:Date.now()})); } catch (_) {}
  }
  function saveCrmReceipt(receipt,current) {
    const id=String(receipt?.id||'').slice(0,12);
    if(!id)return;
    try{
      const rows=JSON.parse(localStorage.getItem(RENTAL_CRM_KEY)||'[]');
      const c=acquisitionContext();
      const row={
        id,
        product_id:product?.id||'',
        product_name:product?.name||'',
        provider:current?.provider||'',
        management:optionLabel(current?.v?.managementLabel||current?.v?.management||''),
        term:current?.v?.term??null,
        source:c.source||'direct',
        status:'접수',
        created_at:receipt?.submitted_at||new Date().toISOString(),
        updated_at:new Date().toISOString()
      };
      const next=[row,...rows.filter(x=>String(x.id)!==id)].slice(0,100);
      localStorage.setItem(RENTAL_CRM_KEY,JSON.stringify(next));
    }catch(_){}
  }
  function copyTextFallback(text) {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly','');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (_) { return false; }
  }
  function showConsultToast(message) {
    let toast = document.getElementById('rental-consult-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'rental-consult-toast';
      toast.className = 'rental-consult-toast';
      toast.setAttribute('role','status');
      toast.setAttribute('aria-live','polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(showConsultToast.timer);
    showConsultToast.timer = setTimeout(() => toast.classList.remove('show'), 2600);
  }
  function selectedProductUrl() {
    const link = new URL(location.origin + '/rental/product/' + encodeURIComponent(String(product?.id || id || '')) + '/');
    const v = currentVariant();
    addOptionParams(link,v);
    return link.toString();
  }
  // Keep the address bar and a dedicated share link tied to the actual option.
  function syncSelectedProductUrl(v) {
    if (!v) return;
    try {
      const link = new URL(location.href);
      if(!ambiguousSharedOption)addOptionParams(link,v);
      if (link.href !== location.href) history.replaceState(history.state, '', link.href);
      const jump = document.getElementById('generic-detail-jump');
      if (jump) jump.href = currentProductSectionUrl('generic-source-detail');
    } catch (_) { /* Sharing still works if history is unavailable. */ }
  }
  async function copySelectedProductLink() {
    const v = currentVariant();
    if (!v) return;
    if(ambiguousSharedOption){showConsultToast('관리방식과 계약기간을 다시 선택해 주세요.');return;}
    const url = selectedProductUrl();
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch (_) {}
    if (!copied) copied = copyTextFallback(url);
    if (!copied) {
      window.prompt('아래 상품 링크를 복사해 주세요.', url);
      return;
    }
    showConsultToast('선택한 조건의 링크가 복사됐어요.');
  }
  function mountSelectedProductLink(v) {
    if (!v) return;
    let button = document.getElementById('rental-copy-selected-link');
    if (!button) {
      const anchor = document.getElementById('selected-condition-summary')?.closest('.selected-condition-strip')
        || document.getElementById('generic-term')?.closest('.selector-block');
      if (!anchor) return;
      button = document.createElement('button');
      button.id = 'rental-copy-selected-link';
      button.type = 'button';
      button.textContent = '🔗 선택한 조건 링크 복사';
      Object.assign(button.style, {
        display:'block', width:'100%', minHeight:'46px', margin:'0 0 14px',
        padding:'10px 14px', border:'1px solid #17656a', borderRadius:'12px',
        background:'#fff', color:'#143f43', font:'inherit', fontSize:'16px',
        fontWeight:'800', lineHeight:'1.4', cursor:'pointer'
      });
      button.addEventListener('click', copySelectedProductLink);
      anchor.after(button);
    }
    button.setAttribute('aria-label', [optionLabel(v.managementLabel || v.management), termLabel(v), '링크 복사'].filter(Boolean).join(' · '));
  }
  function currentProductSectionUrl(section) {
    // Clean product routes use a /rental/ base for assets; a bare hash would go home.
    const link=new URL(location.href);
    link.hash=section;
    return link.toString();
  }
  function totalRentEstimate(v) {
    const monthly=Number(v?.monthly),term=Number(v?.term);
    if(!Number.isFinite(monthly)||monthly<=0||!Number.isFinite(term)||term<=0)return null;
    const text=[
      product?.promo,v?.promo,v?.sourceOption,v?.care,v?.note,v?.description
    ].filter(Boolean).join(' ');
    if(/반값|렌탈료\s*면제|면제\s*회차|무료\s*개월|무상\s*개월|\d+개월\s*(?:간\s*)?(?:추가\s*)?할인|할인\s*기간|프로모션\s*요금/i.test(text))return null;
    return {total:monthly*term,monthly,term};
  }
  function contractValue(keys) {
    for(const key of keys){
      const value=currentVariant()?.[key] ?? product?.[key];
      if(value!==undefined&&value!==null&&String(value).trim()!=='')return value;
    }
    return null;
  }
  function ownershipLabel() {
    const source=product?.contractConditions;
    if(source?.ownershipText)return source.ownershipText;
    const value=contractValue(['ownershipTransfer','ownership','ownershipPeriod','ownershipTerm']);
    if(value==null)return '상담 확인';
    if(typeof value==='boolean')return value?'계약조건 충족 후 이전':'소유권 이전 없음';
    if(Number.isFinite(Number(value)))return Number(value)+'개월 후 확인';
    return String(value);
  }
  function mandatoryTermLabel() {
    const source=product?.contractConditions;
    if(source?.mandatoryText){
      const terms=source.mandatoryTerms||[],selected=Number(currentVariant()?.term);
      if(terms.length===1)return terms[0]+'개월';
      if(terms.includes(selected))return selected+'개월';
      return source.mandatoryText;
    }
    const value=contractValue(['mandatoryTerm','minimumTerm','obligationTerm','requiredTerm']);
    if(value==null)return '상담 확인';
    const n=Number(value);
    return Number.isFinite(n)&&n>0?n+'개월':String(value);
  }
  function renderContractSummary(v) {
    const term=$('#contract-term'),mandatory=$('#contract-mandatory'),ownership=$('#contract-ownership'),management=$('#contract-management');
    if(term)term.textContent=termLabel(v);
    if(mandatory)mandatory.textContent=mandatoryTermLabel();
    if(ownership)ownership.textContent=ownershipLabel();
    if(management)management.textContent=optionLabel(v?.managementLabel||v?.management||'')||'상담 확인';
    const box=term?.closest('.contract-key-box'),source=product?.contractConditions;
    let note=box?.querySelector('.contract-source-note');
    if(box&&source){
      if(!note){note=document.createElement('p');note.className='contract-source-note';box.appendChild(note);}
      const unmatched=(source.mandatoryTerms||[]).length>1&&!source.mandatoryTerms.includes(Number(v?.term));
      note.textContent='원본 상품 조건 확인 '+source.checkedAt+(unmatched?' · 선택한 '+v.term+'개월은 원문 의무사용기간에 명시되지 않았습니다.':' · 의무사용과 소유권 이전 조건은 서로 다를 수 있습니다.');
      const link=document.createElement('a');link.href=source.sourceUrl;link.textContent='원본 조건 보기';link.target='_blank';link.rel='noopener noreferrer';note.append(' ',link);
    }else if(note)note.remove();
  }
  function productMetrics(p) {
    const option=(p?.options||[]).filter(o=>isSellableOption(o)&&Number.isFinite(Number(o.monthly))&&Number(o.monthly)>0)
      .sort((a,b)=>Number(a.monthly)-Number(b.monthly)||(Number(b.gift)||0)-(Number(a.gift)||0))[0];
    if(!option)return {minMonthly:null,maxGift:null};
    const gift=option.gift==null||option.gift===''?null:Number(option.gift);
    return {minMonthly:Number(option.monthly),maxGift:Number.isFinite(gift)&&gift>=0?gift:null};
  }
  function renderAlternatives() {
    const section=$('#product-alternatives'),grid=$('#product-alternative-grid'),v=currentVariant();
    if(!section||!grid||!product||!v||!allProducts.length)return;
    const currentMonthly=v.monthly==null?NaN:Number(v.monthly),currentGift=v.gift==null?NaN:Number(v.gift);
    const pool=allProducts
      .filter(p=>p.id!==product.id&&p.category===product.category&&p.availability!=='inactive')
      .filter(p=>!/단종|접수불가|접수중지/.test(String(p.name||'')))
      .map(p=>({p,m:productMetrics(p)}))
      .filter(x=>x.m.minMonthly!=null);

    const picked=[];
    const add=(row,reason)=>{if(row&&!picked.some(x=>x.p.id===row.p.id))picked.push({...row,reason});};
    if(Number.isFinite(currentMonthly)){
      const cheaper=[...pool].filter(x=>x.m.minMonthly<currentMonthly).sort((a,b)=>a.m.minMonthly-b.m.minMonthly)[0];
      add(cheaper,'월 부담을 더 낮추고 싶다면');
    }
    if(Number.isFinite(currentGift)){
      const gift=[...pool].filter(x=>x.m.maxGift!=null&&x.m.maxGift>currentGift).sort((a,b)=>b.m.maxGift-a.m.maxGift)[0];
      add(gift,'사은품 혜택을 더 보고 싶다면');
    }
    for(const row of [...pool].sort((a,b)=>(a.m.minMonthly??Infinity)-(b.m.minMonthly??Infinity))){
      if(picked.length>=3)break;
      add(row,'같은 품목의 다른 선택');
    }
    if(!picked.length){section.hidden=true;grid.innerHTML='';return}
    section.hidden=false;
    grid.innerHTML=picked.slice(0,3).map(({p,m,reason})=>{
      const image=imageCandidatesFor(p)[0]||'';
      const href='/rental/product/'+encodeURIComponent(String(p.id))+'/';
      return '<article class="product-alternative-card">'+
        '<a class="product-alternative-image" href="'+href+'">'+(image?'<img src="'+image+'" alt="'+p.name+'" loading="lazy" decoding="async">':'<span>W</span>')+'</a>'+
        '<div><small>'+reason+'</small><strong>'+brandLabel(p.brand)+' · '+p.name+'</strong>'+
        '<p>월 '+(m.minMonthly==null?'상담 확인':won(m.minMonthly)+'부터')+(m.maxGift==null?'':' · 같은 조건 사은품 '+won(m.maxGift))+'</p>'+
        '<a href="'+href+'">조건 비교하기 →</a></div></article>';
    }).join('');
  }
  function quoteShareMessage() {
    const v=currentVariant();
    if(!product||!v||ambiguousSharedOption)return '';
    const total=totalRentEstimate(v);
    const money=value=>value==null||value===''||!Number.isFinite(Number(value))||Number(value)<0?'상담 확인':won(Number(value));
    const selectedLabel=optionLabel(v.managementLabel||v.management);
    const care=optionLabel(v.care);
    const source=optionLabel(v.sourceOption);
    const policy=String(v.giftPolicyMonth||'');
    const verified=/^\d{4}-(0[1-9]|1[0-2])$/.test(policy);
    const cardDiscount=currentAffiliateExample?.discount;
    const cardMonthly=cardDiscountedMonthly(v.monthly,cardDiscount);
    const cardMonth=$('#rental-card-month')?.value;
    return [
      '[웅비렌탈 한눈견적]',
      '상품: '+[brandLabel(product.brand),product.name].filter(Boolean).join(' '),
      product.model?'모델: '+product.model:'',
      '렌탈사: '+(product.rentalCompany||'상담 확인'),
      '선택 옵션: '+[selectedLabel,termLabel(v)].filter(Boolean).join(' · '),
      care&&care!==selectedLabel?'세부 조건·관리주기: '+care:'',
      source&&source!==selectedLabel&&source!==care?'옵션 원본 표기: '+source:'',
      '월 렌탈료: '+money(v.monthly),
      total?'총 예상 렌탈료: '+won(total.total)+' (월요금×'+total.term+'개월 단순 환산, 사은품·카드 차감 전)':'총 예상 렌탈료: 프로모션/세부조건 상담 확인',
      '고객사은품: '+money(v.gift),
      '사은품 정책: '+(verified?policy.replace('-','년 ')+'월 확인된 옵션':'적용월 상담 확인'),
      cardMonthly==null?'제휴카드: 기본 월요금과 별도 확인':'제휴카드 선택: '+currentAffiliateExample.card.name+' · '+cardSpendLabel(currentAffiliateExample.spend)+' · '+(currentAffiliateExample.promo?'프로모션':'기본 할인')+(cardMonth?' · '+cardMonth+'회차':''),
      cardMonthly==null?'':'카드 혜택 적용 예상 월: '+won(cardMonthly)+' (월 할인 '+won(Number(cardDiscount))+' · 조건 충족 가정, 연회비 별도)',
      '설치비: 면제',
      '설치 일정: 재고·지역·렌탈사 일정 확인 후 안내',
      '상품 링크: '+selectedProductUrl(),
      '※ 최종 접수 전 최신 요금·사은품·카드·계약조건을 다시 확인합니다.'
    ].filter(Boolean).join('\n');
  }
  let quoteSheetLoad = null;
  function loadQuoteSheet() {
    if(window.WoongbiQuoteHandoff?.preview)return Promise.resolve(true);
    if(quoteSheetLoad)return quoteSheetLoad;
    quoteSheetLoad=new Promise(resolve=>{
      const script=document.createElement('script');
      script.src='/assets/quote-handoff.js?v=20261227-quote-sheet1';
      script.onload=()=>resolve(Boolean(window.WoongbiQuoteHandoff?.preview));
      script.onerror=()=>resolve(false);
      document.head.appendChild(script);
    }).then(loaded=>{if(!loaded)quoteSheetLoad=null;return loaded});
    return quoteSheetLoad;
  }
  async function shareQuote() {
    if(ambiguousSharedOption){showConsultToast('관리방식과 계약기간을 다시 선택해 주세요.');return;}
    const text=quoteShareMessage();
    if(!text)return;
    const url=selectedProductUrl();
    // Capture this exact selected condition; do not track the later page selection.
    const detail={management:currentVariant()?.management||'',term:String(currentVariant()?.term??'')};
    const onShare=()=>trackRental('rental_quote_share',detail);
    const loaded=await loadQuoteSheet();
    if(ambiguousSharedOption||url!==selectedProductUrl()||quoteShareMessage()!==text){showConsultToast('선택한 조건이 바뀌었어요. 견적을 다시 열어 주세요.');return;}
    if(loaded&&window.WoongbiQuoteHandoff?.preview(text,{kind:'rental',url,onShare}))return;
    // Preserve manual text copying even if the preview module cannot load.
    try{
      if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
      else if(!copyTextFallback(text))throw Error('copy unavailable');
      showConsultToast('견적이 복사됐어요. 카톡에 붙여넣어 주세요.');onShare();
    }catch(_){window.prompt('아래 견적을 복사해 주세요.',text);}
  }

  function consultMessage() {
    const v = currentVariant();
    if (!product || !v) return '';
    const total=totalRentEstimate(v);
    return [
      '[웅비렌탈 상담]',
      '상품: ' + product.name,
      product.model ? '모델: ' + product.model : '',
      '렌탈사/옵션: ' + optionLabel(v.managementLabel || v.management),
      '계약기간: ' + termLabel(v),
      '월 렌탈료: ' + (v.monthly == null ? '상담 확인' : won(v.monthly)),
      '고객사은품: ' + (v.gift == null ? '상담 확인' : won(v.gift)),
      total ? '총 예상 렌탈료: ' + won(total.total) + ' (단순 환산)' : '',
      '설치비: 면제',
      '설치 일정: 재고·지역·렌탈사 일정 확인 후 안내',
      '확인 경로: ' + rentalEntryLabel(),
      '상품 링크: ' + selectedProductUrl(),
      '※ 최종 접수 전 최신 정책을 다시 확인해 주세요.'
    ].filter(Boolean).join('\n');
  }
  function copyConsultMessage() {
    const message = consultMessage();
    if (!message) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(message)
        .then(() => showConsultToast('선택조건이 복사됐어요. 카톡창에 붙여넣기만 하세요.'))
        .catch(() => {
          const ok = copyTextFallback(message);
          showConsultToast(ok ? '선택조건이 복사됐어요. 카톡창에 붙여넣기만 하세요.' : '카톡이 열리면 상품명과 선택조건을 보내주세요.');
        });
    } else {
      const ok = copyTextFallback(message);
      showConsultToast(ok ? '선택조건이 복사됐어요. 카톡창에 붙여넣기만 하세요.' : '카톡이 열리면 상품명과 선택조건을 보내주세요.');
    }
  }
  const imageCandidatesFor = product => {
    const raw = [product.image, product.imageSourceOriginal].filter(Boolean);
    const candidates = [];
    raw.forEach(src => {
      const value = String(src || '').trim();
      if (!value) return;
      const resolved = value.startsWith('assets/product-images/')
        ? '/rental/' + value + '?v=' + IMAGE_REV
        : value;
      if (!candidates.includes(resolved)) candidates.push(resolved);
      if (value.startsWith('assets/product-images/')) {
        const mirror = 'https://raw.githubusercontent.com/woongbts/woongbts.github.io/main/rental/' + value + '?v=' + IMAGE_REV;
        if (!candidates.includes(mirror)) candidates.push(mirror);
      }
      if (/^https:\/\/storage\.bilrigo\.com\/data\/thumbnails\//i.test(value)) {
        const proxy = 'https://images.weserv.nl/?url=' + encodeURIComponent(value.replace(/^https?:\/\//, '')) + '&w=900&output=webp';
        if (!candidates.includes(proxy)) candidates.push(proxy);
      }
    });
    return candidates;
  };
  const RENTAL_COMPARE_KEY='wb_rental_compare_v1';
  function loadRentalCompareIds(){
    try{return JSON.parse(localStorage.getItem(RENTAL_COMPARE_KEY)||'[]').filter(Boolean).map(String).slice(0,3)}catch(_){return[]}
  }
  function saveRentalCompareIds(ids){
    try{localStorage.setItem(RENTAL_COMPARE_KEY,JSON.stringify(ids.slice(0,3)))}catch(_){}
  }
  function updateRentalCompareButton(){
    const btn=$('#rental-compare-add'),status=$('#rental-compare-status');
    if(!btn||!product)return;
    const ids=loadRentalCompareIds(),id=String(product.id||''),active=ids.includes(id);
    btn.classList.toggle('active',active);
    btn.setAttribute('aria-pressed',active?'true':'false');
    btn.textContent=active?'비교담김 ✓':'비교담기';
    if(status){
      status.innerHTML=active
        ? '비교함에 담았습니다. <a href="./#products">렌탈 메인에서 '+ids.length+'개 비교하기 →</a>'
        : (ids.length?'현재 비교함 '+ids.length+'/3 · 다른 상품과 같이 비교할 수 있습니다.':'최대 3개 상품의 월요금·사은품·계약기간을 비교할 수 있습니다.');
    }
  }
  function toggleRentalCompare(){
    if(!product)return;
    const id=String(product.id||''); if(!id)return;
    let ids=loadRentalCompareIds(),active=ids.includes(id);
    if(active)ids=ids.filter(x=>x!==id);
    else{
      if(ids.length>=3){showConsultToast('비교는 최대 3개까지 담을 수 있습니다.');return}
      ids.push(id);
    }
    saveRentalCompareIds(ids);
    updateRentalCompareButton();
    trackRental('rental_compare_toggle',{selected:!active,count:ids.length});
    showConsultToast(!active?'비교함에 담았습니다.':'비교함에서 뺐습니다.');
  }

  const brandLabel = brand => ({
    'COWAY':'코웨이',
    'CUCKOO':'쿠쿠',
    'LG퓨리케어':'LG 퓨리케어',
    'SK매직':'SK매직',
    '청호나이스':'청호나이스',
    '현대큐밍':'현대큐밍',
    '루헨스':'루헨스',
    '유버스':'유버스'
  }[brand] || brand || '');
  function customerDescription(p) {
    const name=String(p?.name||'상품').replace(/\s+/g,' ').trim();
    const category=String(p?.category||'렌탈상품');
    const text=[name,p?.model,...(p?.tags||[]),...(p?.highlights||[])].filter(Boolean).join(' ');
    const traits=[];
    if(/얼음|아이스/.test(text))traits.push('얼음 기능');
    if(/직수/.test(text))traits.push('직수 방식');
    if(/냉온|냉수|온수/.test(text))traits.push('냉·온수');
    if(/슬림|초소형|미니/.test(text))traits.push('공간 활용');
    if(/대용량|업소|사무실/.test(text))traits.push('대용량 사용');
    if(/자가|셀프/.test(text))traits.push('자가관리');
    const lead=traits.slice(0,3).join('·');
    return lead
      ? name+' 제품은 '+lead+'을 중요하게 보는 분이 비교하기 좋은 '+category+'입니다. 월요금과 관리방식, 계약기간을 함께 확인해 보세요.'
      : name+' 제품은 월요금·관리방식·계약기간을 함께 비교해 선택하기 좋은 '+category+'입니다. 실제 설치와 최신 프로모션은 상담 시 다시 확인합니다.';
  }
  function recommendAudience(p) {
    const text=[p?.name,p?.model,p?.category,...(p?.tags||[]),...(p?.highlights||[])].filter(Boolean).join(' ');
    const out=[];
    if(/얼음|아이스/.test(text))out.push('얼음을 자주 사용하는 가정');
    if(/직수/.test(text))out.push('직수 방식과 위생관리를 중요하게 보는 분');
    if(/자가|셀프/.test(text))out.push('방문 일정 없이 직접 관리하고 싶은 분');
    if(/방문/.test(text))out.push('정기적인 방문관리를 선호하는 분');
    if(/슬림|초소형|미니/.test(text))out.push('주방·생활공간을 넓게 쓰고 싶은 분');
    if(/대용량|업소|사무실/.test(text))out.push('사무실·매장처럼 사용량이 많은 곳');
    if(/펫|반려/.test(text))out.push('반려동물과 함께 생활하는 가정');
    if(/매트리스|침대|프레임/.test(text))out.push('침실 환경과 케어를 함께 비교하는 분');
    if(!out.length)out.push('월 부담과 사은품을 함께 비교하고 싶은 분','계약기간별 조건을 꼼꼼히 비교하는 분','설치 전 최신 정책을 한 번 더 확인하고 싶은 분');
    return [...new Set(out)].slice(0,4);
  }
  function affiliateProviderMatch(data,p,v) {
    const hay=[brandLabel(p?.brand),p?.brand,optionLabel(v?.managementLabel||v?.management||'')].filter(Boolean).join(' ').toLowerCase();
    return (data?.providers||[]).find(provider=>(provider.aliases||[]).some(alias=>hay.includes(String(alias).toLowerCase())))||null;
  }
  function cardSpendLabel(value) {
    const n=Number(value)||0;
    return '전월 '+Math.round(n/10000).toLocaleString('ko-KR')+'만원 이상';
  }
  function cardDiscountedMonthly(monthly,discount) {
    if(monthly==null||monthly===''||discount==null||discount==='')return null;
    const m=Number(monthly),d=Number(discount);
    return Number.isFinite(m)&&m>=0&&Number.isFinite(d)&&d>=0?Math.max(0,m-d):null;
  }
  function rentalCardTiers(card,today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})) {
    const valid=t=>Number.isFinite(t.spend)&&t.spend>0&&Number.isFinite(t.discount)&&t.discount>0;
    const basic=(card?.tiers||[]).filter(valid).map((t,i)=>({...t,key:'basic-'+i,promo:false}));
    const dates=String(card?.promo?.period||'').match(/\d{4}-\d{2}-\d{2}/g)||[];
    const duration=String(card?.promo?.duration||'').match(/(\d+)\s*(회|개월|년)/);
    const months=duration?Number(duration[1])*(duration[2]==='년'?12:1):0;
    if(dates.length!==2||today<dates[0]||today>dates[1]||!months)return basic;
    return basic.concat((card.promo.tiers||[]).filter(valid).map((t,i)=>({...t,key:'promo-'+i,promo:true,months})));
  }
  function rentalCardEstimate(card,tier,monthly,confirmed,month,today) {
    const before=cardDiscountedMonthly(monthly,0);
    if(before==null)return {available:false,reason:'월 렌탈료가 있는 상품 옵션을 선택해 주세요.'};
    if(!card)return {available:false,reason:'카드 미적용 · 기본 렌탈료입니다.'};
    const match=rentalCardTiers(card,today).find(t=>t.key===tier);
    if(!match)return {available:false,reason:'전월실적·혜택 구간을 선택해 주세요. 종료된 프로모션은 계산하지 않습니다.'};
    if(match.promo&&(!Number.isInteger(month)||month<1||month>match.months))return {available:false,reason:'선택한 프로모션은 최대 '+match.months+'회까지입니다. 적용 회차를 확인해 주세요.'};
    if(!confirmed)return {available:false,reason:'카드별 조건을 확인하고 아래 비교 체크항목을 선택해 주세요.'};
    const discount=Math.min(before,match.discount);
    return {available:true,before,discount,after:before-discount,tier:match};
  }
  function cardDetailHtml(card,provider,monthly) {
    const base=(card.tiers||[]).map(t=>{
      const applied=cardDiscountedMonthly(monthly,t.discount);
      return '<tr><td>'+cardSpendLabel(t.spend)+'</td><td>'+won(t.discount)+'</td><td>'+(applied==null?'상담 확인':won(applied))+'</td></tr>';
    }).join('');
    const promo=card.promo?.tiers?.length ? (
      '<section class="affiliate-detail-section promo"><h4>'+String(card.promo.title||'신규발급 프로모션')+'</h4>'+
      '<p class="affiliate-detail-period">'+[card.promo.period,card.promo.duration].filter(Boolean).join(' · ')+'</p>'+
      (card.promo.eligibility?'<dl><dt>대상조건</dt><dd>'+card.promo.eligibility+'</dd></dl>':'')+
      (card.promo.activation?'<dl><dt>등록조건</dt><dd>'+card.promo.activation+'</dd></dl>':'')+
      '<table><thead><tr><th>전월실적</th><th>총 할인</th><th>적용 예상 월</th></tr></thead><tbody>'+
      card.promo.tiers.map(t=>{
        const applied=cardDiscountedMonthly(monthly,t.discount);
        return '<tr><td>'+cardSpendLabel(t.spend)+'</td><td>'+won(t.discount)+(t.extra?'<small>기본+'+won(t.extra)+'</small>':'')+'</td><td>'+(applied==null?'상담 확인':won(applied))+'</td></tr>';
      }).join('')+'</tbody></table></section>'
    ) : '';
    const cautionRows=[
      card.billingType?'<dl><dt>할인방식</dt><dd>'+card.billingType+'</dd></dl>':'',
      card.autopayRequired?'<dl><dt>필수조건</dt><dd>해당 렌탈/구독요금 카드 자동납부 등록 필요</dd></dl>':'',
      card.firstMonthRule?'<dl><dt>신규발급</dt><dd>'+card.firstMonthRule+'</dd></dl>':'',
      card.exclusions?'<dl><dt>실적제외</dt><dd>'+card.exclusions+'</dd></dl>':'',
      card.bonus?'<dl><dt>추가혜택</dt><dd>'+card.bonus+'</dd></dl>':'',
      ...(card.cautions||[]).map(x=>'<li>'+x+'</li>')
    ];
    return '<article class="affiliate-detail-card">'+
      '<div class="affiliate-detail-card-head"><div><small>'+provider.name+' · '+(card.issuer||'카드사')+'</small><h3>'+card.name+'</h3><p>연회비 '+(card.annualFee||'카드사 확인')+(card.applyContact?' · 신청/문의 '+card.applyContact:'')+'</p></div></div>'+
      '<section class="affiliate-detail-section"><h4>기본 청구할인</h4><table><thead><tr><th>전월실적</th><th>월 할인</th><th>적용 예상 월</th></tr></thead><tbody>'+base+'</tbody></table></section>'+
      promo+
      '<section class="affiliate-detail-section"><h4>발급·실적·유의사항</h4>'+cautionRows.filter(x=>x.startsWith('<dl')).join('')+
      ((card.cautions||[]).length?'<ul>'+cautionRows.filter(x=>x.startsWith('<li')).join('')+'</ul>':'')+
      '<p class="affiliate-detail-verified">정보 확인 '+(card.verifiedAt||'최신 확인 필요')+'</p></section>'+
    '</article>';
  }
  function openAffiliateCardDialog(provider) {
    const dialog=$('#affiliate-card-dialog'),title=$('#affiliate-card-dialog-title'),summary=$('#affiliate-card-dialog-summary'),content=$('#affiliate-card-dialog-content'),all=$('#affiliate-card-dialog-all');
    const variant=currentVariant();
    if(!dialog||!provider||!variant)return;
    currentAffiliateProvider=provider;
    if(title)title.textContent=provider.name+' 제휴카드 상세';
    if(all)all.href='cards/?provider='+encodeURIComponent(provider.id);
    if(summary){
      const example=currentAffiliateExample;
      const applied=example?cardDiscountedMonthly(variant.monthly,example.discount):null;
      summary.innerHTML='<span>현재 월 렌탈료 <b>'+(variant.monthly==null?'상담 확인':won(variant.monthly))+'</b></span>'+
        (example?'<span>선택한 카드 <b>'+example.card.name+' · '+cardSpendLabel(example.spend)+' · '+won(example.discount)+' 할인</b></span>':'')+
        (applied==null?'':'<strong>적용 예상 월 '+won(applied)+'</strong>');
    }
    if(content)content.innerHTML=(provider.cards||[]).map(card=>cardDetailHtml(card,provider,variant.monthly)).join('');
    const scrollTop=window.scrollY;
    openDialog(dialog);
    requestAnimationFrame(()=>window.scrollTo({top:scrollTop,left:0,behavior:'auto'}));
    trackRental('rental_card_detail_open',{provider:provider.id||'',management:variant.management||'',term:String(variant.term??'')});
  }

  async function loadAffiliateCardsData() {
    if (affiliateCardsCache) return affiliateCardsCache;
    if (affiliateCardsPromise) return affiliateCardsPromise;
    affiliateCardsPromise = fetch('data/affiliate-cards.json',{cache:'no-store'})
      .then(response => {
        if(!response.ok) throw Error('cards');
        return response.json();
      })
      .then(data => {
        affiliateCardsCache=data;
        return data;
      })
      .finally(()=>{affiliateCardsPromise=null;});
    return affiliateCardsPromise;
  }
  function renderRentalCardEstimate() {
    const v=currentVariant(),card=currentAffiliateProvider?.cards?.find(c=>c.name===rentalCardName);
    const answer=rentalCardEstimate(card,rentalTierKey,v?.monthly,$('#rental-card-confirmed')?.checked,Number($('#rental-card-month')?.value||1));
    const rent=cardDiscountedMonthly(v?.monthly,0);
    currentAffiliateExample=answer.available?{card,spend:answer.tier.spend,discount:answer.discount,promo:answer.tier.promo}:null;
    $('#card-fee').textContent=rent==null?'—':won(answer.available?answer.after:rent);
    $('#card-base-monthly').textContent=rent==null?'—':won(rent);
    $('#card-discount').textContent=answer.available?'−'+won(answer.discount):won(0);
    $('#rental-card-status').textContent=answer.available?'선택한 조건 충족 시의 예상 월요금입니다.':answer.reason;
    $('#card-fee-note').textContent=answer.available?[card.name,cardSpendLabel(answer.tier.spend),answer.tier.promo?'신규발급 프로모션':'기본 할인','연회비 별도'].join(' · '):'제휴카드 미적용 · 위 월 렌탈료와 같습니다.';
  }
  function renderRentalCardControls() {
    const card=currentAffiliateProvider?.cards?.find(c=>c.name===rentalCardName);
    $('#rental-card-controls').hidden=!card;
    const tiers=rentalCardTiers(card);
    const tierSelect=$('#rental-card-tier');
    tierSelect.replaceChildren(new Option('전월실적·혜택 구간을 선택하세요',''),...tiers.map(t=>new Option('월 '+won(t.discount)+' 할인 · '+(t.promo?'신규발급 추가 포함 · ':'기본 · ')+cardSpendLabel(t.spend),t.key)));
    if(!tiers.some(t=>t.key===rentalTierKey))rentalTierKey='';
    tierSelect.value=rentalTierKey;
    $('#rental-card-promo-month-row').hidden=!tiers.find(t=>t.key===rentalTierKey)?.promo;
    const info=$('#rental-card-selection-info');
    info.textContent=card?['연회비 '+(card.annualFee||'카드사 안내 확인'),card.autopayRequired?'렌탈요금 카드 자동납부 필수':'',card.promo&&rentalTierKey.startsWith('promo-')?[card.promo.period,card.promo.duration,card.promo.eligibility,card.promo.activation].filter(Boolean).join(' · '):'신규발급 추가 할인·실적 제외항목은 카드조건 보기에서 확인하세요.'].filter(Boolean).join(' · '):'';
    renderRentalCardEstimate();
  }
  async function renderAffiliateCards() {
    const section=$('#affiliate-card-section'),box=$('#affiliate-card-preview'),link=$('#affiliate-card-all-link'),title=$('#affiliate-card-title');
    if(!section||!box||!product)return;
    currentAffiliateExample=null;
    const variant=currentVariant();
    const renderKey=[product.id,optionGroup(variant),variant?.term,variant?.monthly].join('|');
    try{
      const data=await loadAffiliateCardsData();
      if([product.id,optionGroup(currentVariant()),currentVariant()?.term,currentVariant()?.monthly].join('|')!==renderKey)return;
      const provider=affiliateProviderMatch(data,product,variant);
      if(provider?.id!==currentAffiliateProvider?.id){rentalCardName='';rentalTierKey='';$('#rental-card-confirmed').checked=false;$('#rental-card-month').value='1';}
      currentAffiliateProvider=provider||null;
      if(!provider?.cards?.length){section.hidden=true;$('#generic-card-row').hidden=true;return;}
      section.hidden=false;
      $('#generic-card-row').hidden=false;
      if(title)title.textContent=provider.name+' 제휴카드 할인도 같이 비교해 보세요.';
      if(link)link.href='cards/?provider='+encodeURIComponent(provider.id);
      const select=$('#rental-card-select');
      select.replaceChildren(new Option('카드 미적용 · 기본 렌탈료',''),...provider.cards.map(card=>{
        const values=rentalCardTiers(card).filter(t=>!t.promo).map(t=>t.discount);
        const range=values.length?'월 '+(Math.min(...values)===Math.max(...values)?won(values[0]):Math.min(...values).toLocaleString('ko-KR')+'~'+won(Math.max(...values)))+' 할인':'혜택 조건 확인';
        return new Option(range+' · '+card.name,card.name);
      }));
      if(!provider.cards.some(c=>c.name===rentalCardName)){rentalCardName='';rentalTierKey='';}
      select.value=rentalCardName;select.disabled=false;
      select.onchange=()=>{rentalCardName=select.value;rentalTierKey='';$('#rental-card-confirmed').checked=false;$('#rental-card-month').value='1';renderRentalCardControls();};
      $('#rental-card-tier').onchange=()=>{rentalTierKey=$('#rental-card-tier').value;$('#rental-card-confirmed').checked=false;renderRentalCardControls();};
      $('#rental-card-confirmed').onchange=renderRentalCardEstimate;
      $('#rental-card-month').oninput=renderRentalCardEstimate;
      renderRentalCardControls();
      // Keep the lower section as a shortcut to the same calculator, without a second selection state.
      box.replaceChildren(...provider.cards.map(card=>{
        const article=document.createElement('article'),name=document.createElement('strong'),button=document.createElement('button');
        name.textContent=card.name;button.type='button';button.className='rental-card-shortcut';button.textContent='이 카드로 할인 계산하기 ↑';
        button.onclick=()=>{rentalCardName=card.name;rentalTierKey='';select.value=card.name;$('#rental-card-confirmed').checked=false;renderRentalCardControls();$('#generic-card-row').scrollIntoView({behavior:'smooth',block:'center'});};
        article.append(name,button);return article;
      }));
    }catch(_){
      if([product.id,optionGroup(currentVariant()),currentVariant()?.term,currentVariant()?.monthly].join('|')!==renderKey)return;
      currentAffiliateExample=null;currentAffiliateProvider=null;
      section.hidden=true;$('#generic-card-row').hidden=false;$('#rental-card-calculator').hidden=false;
      $('#rental-card-select').replaceChildren(new Option('카드 정보를 불러오지 못했습니다',''));$('#rental-card-select').disabled=true;
      $('#rental-card-controls').hidden=true;$('#rental-card-status').textContent='카드 정보를 불러오지 못해 기본 렌탈료만 표시합니다. 새로고침 후 다시 확인해 주세요.';
      $('#card-fee').textContent=variant?.monthly==null?'—':won(variant.monthly);$('#card-base-monthly').textContent=$('#card-fee').textContent;$('#card-discount').textContent=won(0);$('#card-fee-note').textContent='카드 할인 미적용';
    }
  }
  const $ = sel => document.querySelector(sel);
  const policyMonthText = value => {
    const m = String(value || '').match(/^(\d{4})-(0[1-9]|1[0-2])$/);
    return m ? `${m[1]}년 ${Number(m[2])}월 기준` : '상품별 정책 적용월 확인 필요';
  };
  function applyPolicyMonth(value, updatedAt = '') {
    policyGeneratedAt = value || '';
    catalogUpdatedAt = updatedAt || '';
  }
  // Use the selected option's verified gift policy, not the catalog's generation date.
  function applySelectedPolicy(option) {
    const month = String(option?.giftPolicyMonth || '');
    const label = /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
      ? '선택 옵션 사은품 ' + policyMonthText(month)
      : '선택 옵션 사은품 적용월 확인 필요';
    document.querySelectorAll('[data-policy-month]').forEach(el => {
      el.textContent = label;
      if(el.parentElement?.classList.contains('selector-help')) {
        el.parentElement.replaceChildren(el,document.createTextNode(' · 최종 접수 전 최신 조건을 다시 확인합니다.'));
      }
    });
    const freshness = $('#product-freshness');
    if (!freshness) return;
    const raw = String(catalogUpdatedAt || '').slice(0,10);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(raw + 'T00:00:00') : null;
    const ageDays = date && !Number.isNaN(date.getTime()) ? Math.floor((Date.now() - date.getTime()) / 86400000) : null;
    const checked = String(option?.giftSourceCheckedAt || '').slice(0,10);
    const pieces = [label];
    if(/^\d{4}-\d{2}-\d{2}$/.test(checked))pieces.push('해당 사은품 자료 확인일 '+checked.replace(/-/g,'.'));
    if(date && Number.isFinite(date.getTime()))pieces.push('자료 갱신 '+raw.replace(/-/g,'.')+' (기본 데이터)');
    pieces.push(Number.isFinite(ageDays) && ageDays>45 ? '오래된 자료일 수 있어 상담 확인 필요' : '최종 접수 전 최신 조건 재확인');
    freshness.textContent = pieces.join(' · ');
    freshness.classList.toggle('is-stale',Number.isFinite(ageDays) && ageDays>45);
  }
  function isSellableOption(option) {
    const text = [option?.managementLabel, option?.sourceOption, option?.care].filter(Boolean).join(' ');
    return !/(?:^|\s)단종\//.test(text);
  }
  function productMetrics(p) {
    const options = (p.options || []).filter(o => isSellableOption(o) && Number.isFinite(Number(o.monthly)));
    const monthly = options.map(o => Number(o.monthly));
    const gifts = options.map(o => Number(o.gift)).filter(Number.isFinite);
    return {minMonthly:monthly.length?Math.min(...monthly):null,maxGift:gifts.length?Math.max(...gifts):null};
  }
  function saveRecentProduct(p) {
    const m = productMetrics(p);
    const row = {id:p.id,name:p.name,model:p.model||'',brand:brandLabel(p.brand),category:p.category||'',page:'product/'+encodeURIComponent(p.id)+'/',image:imageCandidatesFor(p)[0]||'',minMonthly:m.minMonthly,maxGift:m.maxGift,at:Date.now()};
    let list=[];
    try { list=JSON.parse(localStorage.getItem(RECENT_KEY)||'[]'); } catch (_) {}
    list=[row,...list.filter(x=>x&&x.id!==row.id)].slice(0,5);
    try { localStorage.setItem(RECENT_KEY,JSON.stringify(list)); } catch (_) {}
  }
  function applyProductSeo(p) {
    const m=productMetrics(p);
    const canonical=new URL('product/'+encodeURIComponent(p.id)+'/', location.origin + '/rental/').toString();
    const brand=brandLabel(p.brand)||p.brand||'웅비렌탈';
    const title=`${brand} ${p.name} 렌탈 | 웅비렌탈`;
    const desc=[p.model?('모델 '+p.model):'',m.minMonthly!=null?('월 '+won(m.minMonthly)+'부터'):'',m.maxGift!=null?('고객사은품 최대 '+won(m.maxGift)):'','최종 접수 전 최신 조건 확인'].filter(Boolean).join(' · ');
    document.title=title;
    $('#product-meta-description')?.setAttribute('content',desc);
    $('#product-canonical')?.setAttribute('href',canonical);
    $('#product-og-title')?.setAttribute('content',title);
    $('#product-og-description')?.setAttribute('content',desc);
    $('#product-og-url')?.setAttribute('content',canonical);
    $('#product-twitter-title')?.setAttribute('content',title);
    $('#product-twitter-description')?.setAttribute('content',desc);
    const image=imageCandidatesFor(p)[0];
    const imageUrl=image?new URL(image,location.href).toString():'https://woongbts.kr/rental/assets/woongbi-rental-icon-180.png';
    $('#product-og-image')?.setAttribute('content',imageUrl);
    $('#product-og-image-alt')?.setAttribute('content',brand+' '+p.name+' 렌탈 상품 이미지');
    $('#product-twitter-image')?.setAttribute('content',imageUrl);
    const optionCount=(p.options||[]).filter(isSellableOption).length;
    const jsonld={
      '@context':'https://schema.org','@type':'Service',
      '@id':canonical+'#rental-service',
      name:brand+' '+p.name+' 렌탈',
      serviceType:'가전 렌탈',
      category:p.category||undefined,
      brand:{'@type':'Brand',name:brand},
      model:p.model||undefined,sku:String(p.id||''),
      description:p.shortDescription||desc,url:canonical,image:[imageUrl],
      provider:{
        '@type':'LocalBusiness','@id':'https://woongbts.kr/#store',
        name:'웅비통신 덕천만덕점',url:'https://woongbts.kr/',telephone:'+82-51-343-7677',
        address:{'@type':'PostalAddress',streetAddress:'만덕대로178번길 17',addressLocality:'북구',addressRegion:'부산광역시',addressCountry:'KR'}
      },
      areaServed:[
        {'@type':'Place',name:'만덕동, 부산 북구'},
        {'@type':'Place',name:'덕천동, 부산 북구'},
        {'@type':'Place',name:'화명동, 부산 북구'}
      ],
      offers:m.minMonthly!=null?{
        '@type':'AggregateOffer',
        priceCurrency:'KRW',
        lowPrice:Number(m.minMonthly),
        highPrice:Number(m.maxMonthly??m.minMonthly),
        offerCount:Math.max(1,optionCount),
        availability:'https://schema.org/InStock',
        url:canonical,
        priceSpecification:{
          '@type':'UnitPriceSpecification',
          price:Number(m.minMonthly),
          priceCurrency:'KRW',
          unitText:'월 렌탈료'
        }
      }:undefined,
      additionalProperty:[
        m.minMonthly!=null?{'@type':'PropertyValue',name:'월 렌탈료',value:won(m.minMonthly)+'부터'}:null,
        m.maxGift!=null?{'@type':'PropertyValue',name:'고객사은품',value:'최대 '+won(m.maxGift)}:null,
        {'@type':'PropertyValue',name:'정책 기준',value:'상품별 선택 옵션의 사은품 기준월 및 최종 조건 확인'}
      ].filter(Boolean)
    };
    const node=$('#product-jsonld'); if(node) node.textContent=JSON.stringify(jsonld);
  }

  function optionLabel(value) {
    let x = String(value || '').trim();
    if (!x) return '';
    x = x.replace(/^단종\//, '');
    x = x.replace(/^기본 조건$/, '기본 옵션');
    x = x.replace(/^방문형(?=$|[·/)]|\s)/, '방문관리');
    x = x.replace(/^셀프형(?=$|[·/)]|\s)/, '셀프관리');
    x = x.replace(/^(방문관리|셀프관리)\)\d+개월$/, '$1');
    x = x.replace(/^킹\(K$/, '킹').replace(/^퀸\(Q$/, '퀸').replace(/^슈퍼싱글\(SS$/, '슈퍼싱글');
    x = x.replace(/^토탈케어\((라지킹|킹|퀸|슈퍼싱글|싱글)$/, '토탈케어 · $1');
    x = x.replace(/6개월\s*반값할인/g, '6개월 반값').replace(/10개월\s*반값할인/g, '10개월 반값');
    x = x.replace(/\/+/g, ' · ').replace(/\s*·\s*/g, ' · ').replace(/\s+/g, ' ').trim();
    if (x === '슬러지통x') return '슬러지통 없음';
    if (x === '슬러지통o') return '슬러지통 있음';
    return x;
  }

  function optionHeading(category) {
    if (category === '정수기' || category === '공기청정기' || category === '비데·연수기') return '관리방식 / 제품 옵션';
    if (category === '매트리스·프레임') return '사이즈 / 케어 옵션';
    if (category === '주방가전') return '설치 / 제품 옵션';
    return '제품 옵션';
  }

  const managementBox = $('#generic-management');
  const termBox = $('#generic-term');
  let product = null;
  let state = { management: '', optionGroup: '', term: '' };
  let ambiguousSharedOption = false;
  // Labels and care descriptions distinguish real catalogue variants with the same management and term.
  const optionGroup = o => JSON.stringify([String(o?.management??''),String(o?.managementLabel??''),String(o?.care??'')]);
  function addOptionParams(link, v) {
    if(v?.management != null && v.management !== '') link.searchParams.set('mgmt', String(v.management));
    else link.searchParams.delete('mgmt');
    if(v?.term != null && v.term !== '') link.searchParams.set('term',String(v.term));
    else link.searchParams.delete('term');
    if(v)link.searchParams.set('opt',optionGroup(v));
    else link.searchParams.delete('opt');
  }
  function showSharedOptionWarning(show) {
    let notice=$('#rental-shared-option-warning');
    if(!show){notice?.remove();return;}
    if(!notice){notice=document.createElement('p');notice.id='rental-shared-option-warning';notice.className='quote-basis';notice.setAttribute('role','status');managementBox.before(notice);}
    notice.textContent='공유 링크의 세부 조건을 확정하지 못해 첫 번째 가능한 옵션을 표시합니다. 관리방식과 기간을 다시 선택해 주세요.';
  }
  function chooseOption(v) {
    state.management=v.management;
    state.optionGroup=optionGroup(v);
    state.term=String(v.term);
  }
  let affiliateCardsCache = null;
  let affiliateCardsPromise = null;
  let currentAffiliateProvider = null;
  let currentAffiliateExample = null;
  let rentalCardName = '', rentalTierKey = '';

  function optionSet() {
    return (product.options || []).filter(o => isSellableOption(o) && optionGroup(o) === state.optionGroup);
  }

  function currentVariant() {
    return (product.options || []).find(o =>
      isSellableOption(o) && optionGroup(o) === state.optionGroup && String(o.term) === String(state.term)
    );
  }

  function renderManagement() {
    const unique = [];
    (product.options || []).filter(isSellableOption).forEach(o => {
      const group=optionGroup(o);
      if (!unique.some(x => x.group === group)) {
        const label=optionLabel(o.managementLabel || o.management);
        const care=optionLabel(o.care);
        unique.push({value:o.management,group,label:care && care!==label?label+' · '+care:label});
      }
    });
    managementBox.replaceChildren(...unique.map(x=>{
      const button=document.createElement('button');
      button.type='button';
      button.dataset.value=x.value;
      button.dataset.optionGroup=x.group;
      button.textContent=x.label;
      return button;
    }));
    managementBox.classList.toggle('single', unique.length === 1);
    managementBox.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.management = btn.dataset.value;
        state.optionGroup = btn.dataset.optionGroup;
        ambiguousSharedOption=false;
        showSharedOptionWarning(false);
        const options = optionSet();
        if (!options.some(o => String(o.term) === String(state.term))) {
          state.term = options.length ? String(options[0].term) : '';
        }
        render();
        trackRental('rental_option_select', {management:state.management});
      });
    });
  }

  function termLabel(option) {
    if (!option) return '상품별 조건';
    if (option.termLabel) return option.termLabel;
    const term = String(option.term ?? '').trim();
    return term ? term + '개월' : '상품별 조건';
  }

  function renderTerms() {
    const options = optionSet();
    const terms = [...new Set(options.map(o => String(o.term ?? '')))];
    termBox.innerHTML = terms.map(term => {
      const option = options.find(o => String(o.term ?? '') === term);
      return '<button type="button" data-value="' + term + '">' + termLabel(option) + '</button>';
    }).join('');
    termBox.classList.toggle('single', terms.length === 1);

    termBox.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.term = btn.dataset.value;
        ambiguousSharedOption=false;
        showSharedOptionWarning(false);
        render();
        trackRental('rental_term_select', {term:String(state.term)});
      });
    });
  }



  // Trade-in is a separate quote with paired customer gifts; never overwrite normal pricing.
  let tradeInPolicy = null;
  let tradeSharedScroll = false;
  let tradeTerm = null;
  let tradeCompare = false;
  let tradeTermManual = false;
  const tradeModelKey = value => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g,'');
  // Keep existing shared links stable; current gifts are always reloaded from the policy.
  const tradeRowKey = r => JSON.stringify([r.term,r.care,r.monthly,r.later||0,r.discount12||0,r.extra12||0]);
  const tradeCareText = value => {
    const t=String(value||'관리조건 상담');
    if(/자가|셀프/.test(t))return t.replace('셀프관리','자가관리').replace(/^자가$/,'자가관리');
    const m=t.match(/^(\d+)M\(/);if(m)return '방문관리 · '+m[1]+'개월 주기';
    if(/^\d+개월$/.test(t))return '관리주기 '+t;
    return t;
  };
  const tradePriceText = r => r.discount12
    ? '1~12개월 월 '+won(r.monthly-r.discount12)+' 예상 / 13~'+r.term+'개월 월 '+won(r.monthly)
    : r.later&&r.later!==r.monthly
    ? '1~3년 월 '+won(r.monthly)+' / 4~5년 월 '+won(r.later)
    : '타사보상 월 '+won(r.monthly);
  const tradeGiftText=r=>r.gift==null?'상담 확인':won(r.gift);
  function tradeLink(v,r){
    const link=new URL('/rental/product/'+encodeURIComponent(String(product.id))+'/',location.origin);
    // Prefer the exact ordinary counterpart for legacy page navigation; tradeRow fixes the trade selection.
    const care=tradeCareText(r.care);
    const options=(product.options||[]).filter(o=>isSellableOption(o)&&Number(o.term)===Number(r.term));
    const matching=options.filter(o=>{
      const s=String(o.managementLabel||'')+' '+String(o.care||'');
      return /자가|셀프/.test(care)?/자가|셀프/.test(s):/방문/.test(care)?/방문/.test(s):false;
    });
    addOptionParams(link,matching.length===1?matching[0]:(Number(v.term)===Number(r.term)?v:options[0]||v));
    link.searchParams.set('trade','1');
    link.searchParams.set('tradeRow',tradeRowKey(r));
    return link;
  }
  const tradePolicyMonthNow=()=>new Date(Date.now()+9*60*60*1000).toISOString().slice(0,7);
  function tradeTotals(brand,r){
    const term=Number(r.term),monthly=Number(r.monthly);
    // Do not imply a confirmed full-term amount where later prices are not known.
    if(!Number.isInteger(term)||term<1||!Number.isFinite(monthly)||monthly<=0||(brand==='SK매직'&&term>60)||(r.later&&r.later!==r.monthly))return null;
    const discount=Number(r.extra12||r.discount12||0);
    const basic=monthly*term;
    return {basic,promo:discount>0&&discount<monthly&&term>12?basic-discount*12:null};
  }
  function tradeConsultMessage(v,r){
    return [
      '[웅비렌탈 타사보상 상담]',
      '상품: '+String(product.name||''),
      '모델: '+String(product.model||''),
      '관리방식: '+tradeCareText(r.care),
      '약정기간: '+r.term+'개월',
      '기본 타사보상 월요금: '+(r.later&&r.later!==r.monthly?tradePriceText(r):won(r.monthly)),
      '기본 현금사은품: '+tradeGiftText(r),
      '정책 기준월: '+(tradeInPolicy?.policyMonth||'상담 확인'),
      '견적 링크: '+tradeLink(v,r).href,
      '※ 카드 할인 미적용 · 추가 할인·지급 및 반환 조건은 최종 접수 전 확인'
    ].join('\n');
  }
  function copyTradeConsult(v,r){
    const message=tradeConsultMessage(v,r);
    const success=()=>showConsultToast('타사보상 견적이 복사됐어요. 카톡창에 붙여넣어 주세요.');
    const fallback=()=>{if(copyTextFallback(message))success();else showConsultToast('자동 복사가 안 됐어요. 카톡에 상품과 선택조건을 보내주세요.');};
    // Keep the normal anchor navigation in the same user gesture (mobile popup safety).
    try{if(navigator.clipboard?.writeText)navigator.clipboard.writeText(message).then(success).catch(fallback);else fallback();}catch(_){fallback();}
  }
  function setTradeMode(active,v,r){
    const ordinary=document.querySelector('.sticky-quote:not(#rental-trade-sticky)');
    const normalParts=[ordinary,document.querySelector('.quote-box'),document.querySelector('.detail-actions'),document.querySelector('.apply-reassurance'),$('#rental-copy-selected-link'),document.querySelector('.selection-flow'),document.querySelector('.selected-condition-strip'),document.querySelector('.contract-key-box'),document.querySelector('.product-extra-details'),...document.querySelectorAll('.selector-step-block')];
    normalParts.forEach(el=>{if(el){if(active){if(el.dataset.tradeDisplay===undefined)el.dataset.tradeDisplay=el.style.display;el.style.display='none'}else if(el.dataset.tradeDisplay!==undefined){el.style.display=el.dataset.tradeDisplay;delete el.dataset.tradeDisplay}}});
    const ordinaryPrice=ordinary?.querySelector('.sticky-price span'),ordinaryGift=ordinary?.querySelector('.sticky-gift span');
    if(ordinaryPrice)ordinaryPrice.textContent='일반 월요금';
    if(ordinaryGift)ordinaryGift.textContent='일반 사은품';
    let bar=$('#rental-trade-sticky');
    if(!active){bar?.remove();return;}
    if(!bar){bar=document.createElement('div');bar.id='rental-trade-sticky';bar.className='sticky-quote';bar.setAttribute('aria-label','타사보상 선택 조건');document.body.append(bar);}
    if(!$('#rental-trade-sticky-style')){
      const css=document.createElement('style');css.id='rental-trade-sticky-style';
      css.textContent='#rental-trade-sticky .sticky-price strong,#rental-trade-sticky .sticky-gift strong{display:block;margin-top:3px;font-size:clamp(23px,2.4vw,30px)!important;font-weight:900;line-height:1.2!important;letter-spacing:-.035em;white-space:nowrap!important}#rental-trade-sticky .sticky-price strong{color:#0759a5!important}#rental-trade-sticky .sticky-gift strong{color:#9b4b00!important}#rental-trade-sticky button,#rental-trade-sticky a{min-height:44px;padding:8px 14px;font:inherit;font-weight:800;text-align:center;white-space:nowrap} @media(max-width:560px){#rental-trade-sticky .sticky-quote-inner{grid-template-columns:repeat(2,minmax(0,1fr))!important}#rental-trade-sticky .sticky-price{grid-row:1!important;grid-column:1!important}#rental-trade-sticky .sticky-gift{grid-row:1!important;grid-column:2!important}#rental-trade-sticky button{grid-row:2!important;grid-column:1!important;width:100%;font-size:15px!important}#rental-trade-sticky a{grid-row:2!important;grid-column:2!important;width:100%;font-size:15px!important}#rental-trade-sticky .sticky-price strong,#rental-trade-sticky .sticky-gift strong{font-size:clamp(21px,6.3vw,27px)!important}#rental-trade-sticky .sticky-price span,#rental-trade-sticky .sticky-gift span{font-size:12px!important}}';
      document.head.append(css);
    }
    bar.replaceChildren();
    const inner=document.createElement('div');inner.className='sticky-quote-inner';
    const block=(cls,label,value)=>{const d=document.createElement('div');d.className=cls;const a=document.createElement('span');a.textContent=label;const b=document.createElement('strong');b.textContent=value;d.append(a,b);return d};
    inner.append(block('sticky-copy','타사보상 선택',tradeCareText(r.care)+' · '+r.term+'개월'));
    const split=r.discount12||r.later&&r.later!==r.monthly;
    inner.append(block('sticky-price',split?'첫 구간 월요금':'타사보상 월요금',won(r.discount12?r.monthly-r.discount12:r.monthly)),block('sticky-gift','타사보상 현금사은품',tradeGiftText(r)));
    const btn=document.createElement('button');btn.type='button';btn.textContent='링크 복사';btn.style.cssText='background:#0759a5;color:white;font-weight:800;border:0;border-radius:10px;min-height:44px';
    btn.addEventListener('click',()=>copyTradeLink(btn,tradeLink(v,r)));
    const chat=document.createElement('a');chat.href='https://pf.kakao.com/_xbrVrxb';chat.target='_blank';chat.rel='noopener noreferrer';chat.textContent='카톡 상담';chat.style.cssText='background:#143b44;color:#fff;font-weight:800;border-radius:10px;display:grid;place-items:center;min-height:44px';
    chat.addEventListener('click',()=>copyTradeConsult(v,r));
    inner.append(btn,chat);bar.append(inner);
  }
  async function copyTradeLink(btn,link){
    try{await navigator.clipboard.writeText(link.href);btn.textContent='링크 복사 완료'}
    catch(_){if(copyTextFallback(link.href))btn.textContent='링크 복사 완료';else window.prompt('아래 타사보상 링크를 복사해 주세요.',link.href);}
  }
  function renderTradeIn(v) {
    let section=$('#rental-trade-in');const quote=document.querySelector('.quote-box');if(!quote)return;
    const brand=String(product?.brand||''),model=tradeModelKey(product?.model),all=tradeInPolicy?.brands?.[brand]?.[model]||[];
    const shared=new URLSearchParams(location.search),selected=shared.get('tradeRow'),isShared=shared.get('trade')==='1';
    const ambiguousCare=new Set(all.filter(r=>all.some(o=>o.term===r.term&&o.care===r.care&&tradeRowKey(o)!==tradeRowKey(r))).map(r=>r.term+'|'+r.care));
    const valid=all.filter(r=>!ambiguousCare.has(r.term+'|'+r.care));
    const active=isShared?valid.find(r=>tradeRowKey(r)===selected):null;
    if(!all.length&&product.category!=='정수기'&&!isShared){section?.remove();setTradeMode(false,v);return}
    if(!section){section=document.createElement('section');section.id='rental-trade-in';section.setAttribute('aria-label','타사보상 렌탈료 및 현금사은품');section.style.cssText='margin:16px 0;padding:14px;border:1px solid #bad9ef;border-radius:14px;background:#f5faff;color:#16334a;display:grid;gap:10px;scroll-margin-top:88px';quote.before(section)}
    section.replaceChildren();
    const normalLabel=quote.querySelector('.quote-main small'),giftLabel=quote.querySelector('.quote-gift small');if(normalLabel)normalLabel.textContent='일반 월 렌탈료';if(giftLabel)giftLabel.textContent='일반 고객사은품';
    const node=(tag,value,css='')=>{const el=document.createElement(tag);el.textContent=value;if(css)el.style.cssText=css;return el};
    const button=(value,onClick,active=false)=>{const b=node('button',value,'border:1px solid #168fd1;border-radius:9px;padding:9px 12px;font-weight:800;cursor:pointer;background:'+(active?'#0759a5':'#fff')+';color:'+(active?'#fff':'#0759a5')+';min-height:42px');b.type='button';b.addEventListener('click',onClick);return b};
    section.append(node('strong',isShared?'공유받은 타사보상 견적':'기존 렌탈제품 교체 · 타사보상','font-size:18px;color:#0759a5'));
    section.append(node('p',brand==='COWAY'&&product.category==='정수기'?'다른 렌탈사 정수기를 사용 중이고 설치 현장에 기존 제품이 있어야 접수할 수 있습니다.':'타사 제품 교체 시 렌탈사별 대상 제품·증빙 및 접수 조건 확인이 필요합니다.','margin:0;font-size:14px'));
    section.append(node('small','타사 자가보유(완납)·노후 연식·증빙서류(KC 검사필증·제조스티커 등) 인정 여부는 본사 확인 후 확정됩니다.','font-size:13px;line-height:1.5'));
    if(ambiguousCare.size)section.append(node('small','동일 관리방식에 복수 요금이 있는 조건은 정확한 세부 모델 확인 후 안내합니다.','color:#875100'));
    if(isShared&&selected&&!active)section.append(node('p','공유 당시 조건이 변경되었거나 확인되지 않습니다. 최신 조건을 다시 선택해 주세요.','color:#875100;margin:0;font-size:14px'));
    const terms=[...new Set(valid.map(r=>Number(r.term)))].sort((a,b)=>a-b);
    if(!terms.length){section.append(node('p','확인된 타사보상 요금이 없습니다. 상담으로 확인해 주세요.','margin:0;font-size:14px'))}
    else{
      if(active&&!tradeCompare)tradeTerm=Number(active.term);
      if(!terms.includes(tradeTerm)||(!active&&!tradeTermManual))tradeTerm=terms.includes(Number(v.term))?Number(v.term):terms[0];
      section.append(node('small',tradeInPolicy.policyMonth+' 정책 기준 · 카드 할인 미적용'));
      if(tradeInPolicy.policyMonth!==tradePolicyMonthNow()){
        const warning=node('small','기준월 정책(변동 가능) · 상담 시 최신 조건 재확인','display:block;padding:7px 9px;border:1px solid #e9c78d;border-radius:7px;background:#fff3d9;color:#794800;font-weight:800;line-height:1.5');
        warning.id='rental-trade-month-warning';section.append(warning);
      }
      if(!active||tradeCompare){
        section.append(node('strong','타사보상 약정기간 선택','font-size:15px'));
        const tabs=document.createElement('div');tabs.style.cssText='display:flex;flex-wrap:wrap;gap:6px';
        terms.forEach(t=>{const b=button(t+'개월',()=>{tradeTerm=t;tradeTermManual=true;tradeCompare=true;renderTradeIn(v)},tradeTerm===t);b.setAttribute('aria-pressed',String(tradeTerm===t));tabs.append(b)});section.append(tabs);
      }
      const rows=active&&!tradeCompare?[active]:valid.filter(r=>Number(r.term)===tradeTerm).sort((a,b)=>Number(tradeRowKey(b)===selected)-Number(tradeRowKey(a)===selected));
      rows.forEach(r=>{
        const row=document.createElement('div'),chosen=active===r;row.dataset.tradeRow=tradeRowKey(r);row.dataset.tradeTerm=String(r.term);row.dataset.tradeCare=String(r.care);row.style.cssText='padding:12px;background:#fff;border:1px solid '+(chosen?'#168fd1':'#d4e5f2')+';border-radius:10px;display:grid;gap:8px';
        row.append(node('strong',tradeCareText(r.care)+' · '+r.term+'개월','font-size:16px'));
        const pair=document.createElement('div');pair.style.cssText='display:grid;gap:7px;grid-template-columns:repeat(2,minmax(0,1fr))';
        const price=document.createElement('div');price.style.cssText='padding:9px;background:#eaf4fc;border-radius:8px;overflow-wrap:anywhere';
        price.append(node('small','타사보상 월요금','display:block;color:#315b78'),node('b',r.discount12||r.later&&r.later!==r.monthly?tradePriceText(r):won(r.monthly),'display:block;color:#0759a5;font-size:clamp(15px,4vw,19px);line-height:1.4;overflow-wrap:anywhere'));
        const gift=document.createElement('div');gift.style.cssText='padding:9px;background:#fff2dc;border-radius:8px;overflow-wrap:anywhere';
        gift.append(node('small','현금사은품','display:block;color:#775016'),node('b',tradeGiftText(r),'display:block;color:#975610;font-size:clamp(15px,4vw,19px);line-height:1.4'));
        pair.append(price,gift);row.append(pair);
        if(r.discount12)row.append(node('small','1년차 수동심사 할인 · 다른 할인 중복 확인'));
        if(brand==='SK매직'&&r.term>60)row.append(node('small','6년차 이후 요금은 렌탈사 확인'));
        if(r.extra12&&r.monthly>r.extra12&&r.term>12){
          const promo=node('div','추가 할인 승인 시: 1~12개월 월 '+won(r.monthly-r.extra12)+' / 13~'+r.term+'개월 월 '+won(r.monthly)+'. 추가 할인 시 사은품 및 중복 적용 별도 확인.','padding:8px;background:#f7f7f7;border-radius:7px;font-size:13px;color:#475569');row.append(promo);
        }
        const totals=tradeTotals(brand,r);
        const totalBox=document.createElement('div');totalBox.style.cssText='display:grid;gap:4px;padding:8px 10px;border:1px solid #d4e5f2;border-radius:8px;background:#f8fafc;font-size:13px;line-height:1.5';
        totalBox.append(node('strong',totals?'약정 총 납부액 (단순 환산)':'약정 총 납부액 · 상담 확인','color:#16334a'));
        if(totals){
          totalBox.append(node('span','기본 타사보상 총액 '+won(totals.basic),'font-weight:700'));
          if(totals.promo!==null)totalBox.append(node('span','추가 할인 승인 시 총액 '+won(totals.promo),'font-weight:800;color:#0759a5'));
        }else totalBox.append(node('span','약정 후반 구간 요금 등 확인 후 안내합니다.'));
        totalBox.append(node('small','사은품 별도 · 카드 할인 미적용 · 별도 프로모션 제외','color:#475569'));row.append(totalBox);
        if(r.note)row.append(node('small',r.note+' · 적용 여부 확인'));
        const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:7px';
        if(!chosen)actions.append(button('이 조건 선택',()=>{const l=tradeLink(v,r);history.replaceState(history.state,'',l.href);tradeCompare=false;renderTradeIn(v)},true));
        const share=button('요금·현금사은품 링크 복사',()=>copyTradeLink(share,tradeLink(v,r)));actions.append(share);
        if(!chosen){
          const chat=node('a','이 조건 카톡 상담','color:#0759a5;font-weight:800;text-decoration:underline;align-self:center;padding:8px 4px');chat.href='https://pf.kakao.com/_xbrVrxb';chat.target='_blank';chat.rel='noopener noreferrer';chat.addEventListener('click',()=>copyTradeConsult(v,r));actions.append(chat);
        }
        row.append(actions);section.append(row);
      });
      section.append(node('small','표시 사은품은 기본 타사보상 조건 기준입니다.'));
      const giftTerms=document.createElement('div');giftTerms.style.cssText='display:grid;gap:4px;padding:9px;border:1px solid #ead9b9;border-radius:8px;background:#fffaf1;font-size:13px;line-height:1.5';
      giftTerms.append(node('strong','사은품 지급·반환 조건','color:#775016'),node('span','설치 완료 후 신청계좌로 1주일 이내 입금 안내를 원칙으로 합니다.'),node('span','설치 후 12개월 이내 미납·정지 또는 해지 시 사은품 반환 조건이 있습니다.'),node('small','지급시점·반환 및 추가 프로모션 조건은 최종 접수 전 확인합니다.','color:#475569'));
      section.append(giftTerms);
      if(active&&!tradeCompare)section.append(button('다른 약정기간·관리방식 비교',()=>{tradeCompare=true;renderTradeIn(v)}));
      if(active)section.append(button('일반 렌탈 조건 보기',()=>{const l=new URL(location.href);l.searchParams.delete('trade');l.searchParams.delete('tradeRow');history.replaceState(history.state,'',l.href);tradeCompare=false;tradeTermManual=false;syncSelectedProductUrl(v);renderTradeIn(v)}));
    }
    const contact=node('a','타사보상 상담하기','color:#0759a5;font-weight:800;text-decoration:underline;justify-self:start');contact.href='https://pf.kakao.com/_xbrVrxb';contact.target='_blank';contact.rel='noopener noreferrer';contact.addEventListener('click',()=>{if(active)copyTradeConsult(v,active);else showConsultToast('특정 견적은 해당 조건의 카톡 상담 버튼을 이용해 주세요.');});section.append(contact);
    setTradeMode(Boolean(active),v,active);
    if(active&&!tradeSharedScroll){tradeSharedScroll=true;requestAnimationFrame(()=>section.scrollIntoView({block:'start'}))}
  }

  function render() {
    renderTerms();
    const v = currentVariant();
    if (!v) return;
    applySelectedPolicy(v);
    renderTradeIn(v);

    managementBox.querySelectorAll('button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.optionGroup === state.optionGroup);
    });
    termBox.querySelectorAll('button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.value === String(state.term));
    });

    $('#monthly-fee').textContent = v.monthly == null ? '상담 확인' : won(v.monthly);
    $('#gift-fee').textContent = v.gift == null ? '상담 확인' : won(v.gift);
    $('#care-cycle').textContent = v.care || '상담 확인';
    const selectionSummary = [
      optionLabel(v.managementLabel || v.management),
      termLabel(v),
      v.monthly == null ? '월요금 상담 확인' : '월 ' + won(v.monthly),
      v.gift == null ? '사은품 상담 확인' : '사은품 ' + won(v.gift)
    ].filter(Boolean).join(' · ');
    $('#sticky-selection').textContent = [
      optionLabel(v.managementLabel || v.management),
      termLabel(v)
    ].filter(Boolean).join(' · ');
    const selectedSummary=$('#selected-condition-summary');
    if(selectedSummary)selectedSummary.textContent=selectionSummary;
    syncSelectedProductUrl(v);
    mountSelectedProductLink(v);
    if(new URLSearchParams(location.search).get('trade')==='1')renderTradeIn(v);
    $('#sticky-monthly').textContent = v.monthly == null ? '상담 확인' : won(v.monthly);
    $('#sticky-gift').textContent = v.gift == null ? '상담 확인' : won(v.gift);

    const total=totalRentEstimate(v);
    const totalRow=$('#total-rent-row'),totalFee=$('#total-rent-fee'),totalNote=$('#total-rent-note');
    if(totalRow){
      totalRow.hidden=!total;
      if(total){
        if(totalFee)totalFee.textContent=won(total.total);
        if(totalNote)totalNote.textContent='월 '+won(total.monthly)+' × '+total.term+'개월 단순 환산 · 프로모션 변동 시 달라질 수 있음';
      }
    }
    renderContractSummary(v);
    renderAlternatives();

    const cardRow = $('#generic-card-row');
    if (cardRow) cardRow.hidden = true;
    $('#card-fee').textContent = '-';
    const cardNote=$('#card-fee-note');
    if(cardNote)cardNote.textContent='카드 조건을 확인하는 중입니다.';
    renderAffiliateCards();
  }


  function applicationProvider(v) {
    const option = optionLabel(v?.managementLabel || v?.management || '');
    if (product?.sourceKind === 'clover-import' && /LG헬로렌탈|스마트렌탈|BS ON|이니렌탈|현대유버스|KT가전구독/i.test(option)) return option;
    return brandLabel(product?.brand) || product?.brand || '선택 렌탈사';
  }
  function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open','');
  }
  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }
  async function loadRentalApplicationPolicy() {
    if (rentalApplicationPolicy) return rentalApplicationPolicy;
    const response = await fetch(RENTAL_APPLICATION_BASE + '/api/rental-application-policy', {mode:'cors',credentials:'omit',cache:'no-store'});
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok || !data.policy) throw new Error(data.error || '신청 안내를 불러오지 못했습니다.');
    rentalApplicationPolicy = data.policy;
    return rentalApplicationPolicy;
  }
  function renderRentalApplicationPolicy(policy, provider) {
    const processing = $('#rental-processing-policy');
    const third = $('#rental-third-party-policy');
    const thirdLabel = $('#rental-third-party-label');
    if (processing) {
      processing.replaceChildren();
      const rows = [
        ['처리 목적', policy.purpose],
        ['필수 항목', policy.items?.required],
        ['선택 항목', policy.items?.optional],
        ['보유 기간', policy.retention],
        ['안내', policy.refusal],
        ['결제정보', policy.payment_notice]
      ];
      rows.forEach(([label,value]) => {
        const p=document.createElement('p'),b=document.createElement('b');
        b.textContent=label+' · ';p.append(b,document.createTextNode(String(value||'')));processing.append(p);
      });
    }
    if (thirdLabel) thirdLabel.textContent = '제공받는 자: ' + provider;
    if (third) {
      third.replaceChildren();
      const rows = [
        ['제공받는 자', provider],
        ['제공 목적', policy.third_party?.purpose],
        ['제공 항목', policy.third_party?.items],
        ['보유·이용 기간', policy.third_party?.retention],
        ['동의 거부 안내', policy.third_party?.refusal]
      ];
      rows.forEach(([label,value]) => {
        const p=document.createElement('p'),b=document.createElement('b');
        b.textContent=label+' · ';p.append(b,document.createTextNode(String(value||'')));third.append(p);
      });
    }
    const requiredText=String(policy.items?.required||'');
    billingRequiredByPolicy=/자동이체|결제방식|결제수단|결제정보|은행|카드사/i.test(requiredText);
    const billingDetails=$('#rental-billing-details');
    const billingLabel=$('#rental-billing-required-label');
    const billingMethodInputs=[...document.querySelectorAll('input[name="billing_method"]')];
    const issuer=$('#rental-apply-issuer');
    billingMethodInputs.forEach(input=>{input.required=billingRequiredByPolicy;});
    if(issuer)issuer.required=billingRequiredByPolicy;
    if(billingLabel)billingLabel.textContent=billingRequiredByPolicy?'필수':'선택';
    if(billingRequiredByPolicy&&billingDetails)billingDetails.open=true;
  }
  function fillRentalApplicationSummary() {
    const v=currentVariant();
    if(!product||!v)return null;
    const provider=applicationProvider(v);
    $('#rental-apply-product').textContent=[brandLabel(product.brand),product.name,product.model].filter(Boolean).join(' · ');
    $('#rental-apply-condition').textContent=[
      provider,
      optionLabel(v.managementLabel||v.management),
      termLabel(v),
      v.monthly==null?'월요금 상담 확인':'월 '+won(v.monthly),
      v.gift==null?'사은품 상담 확인':'고객사은품 '+won(v.gift),
      '설치비 면제'
    ].filter(Boolean).join(' · ');
    const giftNote=$('#rental-apply-gift-note');
    const giftReturnNote=$('#rental-apply-gift-return-note');
    if(giftNote)giftNote.hidden=v.gift==null;
    if(giftReturnNote)giftReturnNote.hidden=v.gift==null;
    return {v,provider};
  }
  async function openRentalApplication() {
    const current=fillRentalApplicationSummary();
    if(!current)return;
    rentalFormOpenedAt=Date.now();
    const honeypot=$('#rental-apply-company');
    if(honeypot)honeypot.value='';
    const dialog=$('#rental-apply-dialog'),status=$('#rental-apply-status');
    if(status)status.textContent='개인정보 처리 안내를 확인하는 중입니다.';
    openDialog(dialog);
    trackRental('rental_apply_open',{management:current.v.management||'',term:String(current.v.term??'')});
    try {
      const policy=await loadRentalApplicationPolicy();
      renderRentalApplicationPolicy(policy,current.provider);
      if(status)status.textContent='';
    } catch(error) {
      if(status)status.textContent=error.message||'신청 안내를 불러오지 못했습니다.';
    }
  }
  async function submitRentalApplication(event) {
    event.preventDefault();
    const form=$('#rental-apply-form'),submit=$('#rental-apply-submit'),status=$('#rental-apply-status');
    const current=fillRentalApplicationSummary();
    if(!form||!current||!product)return;
    if(!form.reportValidity())return;

    const honeypot=String($('#rental-apply-company')?.value||'').trim();
    const elapsed=Date.now()-(rentalFormOpenedAt||Date.now());
    const phone=normalizePhone($('#rental-apply-phone')?.value||'');
    const inquiry=String($('#rental-apply-inquiry')?.value||'');
    if(honeypot){
      status.textContent='입력 내용을 다시 확인해 주세요.';
      trackRental('rental_apply_blocked',{reason:'honeypot'});
      return;
    }
    if(elapsed<650){
      status.textContent='입력 내용을 확인한 뒤 다시 접수해 주세요.';
      trackRental('rental_apply_blocked',{reason:'too_fast'});
      return;
    }
    if(!isValidMobilePhone(phone)){
      status.textContent='연락 가능한 휴대폰 번호를 확인해 주세요.';
      $('#rental-apply-phone')?.focus();
      trackRental('rental_apply_blocked',{reason:'phone'});
      return;
    }
    if(isSpamInquiry(inquiry)){
      status.textContent='문의사항에 입력된 내용을 확인해 주세요.';
      $('#rental-apply-inquiry')?.focus();
      trackRental('rental_apply_blocked',{reason:'inquiry'});
      return;
    }
    const last=lastSuccessfulApplication();
    if(last&&last.product_id===product.id&&last.phone===phone&&Date.now()-Number(last.at||0)<120000){
      status.textContent='같은 상품 신청이 이미 접수되었습니다. 잠시 후에도 필요하면 카카오톡으로 문의해 주세요.';
      trackRental('rental_apply_blocked',{reason:'duplicate'});
      return;
    }
    if(!rentalApplicationPolicy){
      try{rentalApplicationPolicy=await loadRentalApplicationPolicy();renderRentalApplicationPolicy(rentalApplicationPolicy,current.provider);}
      catch(error){status.textContent=error.message||'신청 안내를 불러오지 못했습니다.';return;}
    }
    const method=form.querySelector('input[name="billing_method"]:checked')?.value||'';
    const issuerValue=$('#rental-apply-issuer')?.value||'';
    if(billingRequiredByPolicy&&(!method||!issuerValue.trim())){
      const billingDetails=$('#rental-billing-details');
      if(billingDetails)billingDetails.open=true;
      status.textContent='현재 신청 정책상 결제방식과 은행/카드사명을 확인해야 합니다.';
      return;
    }
    const payload={
      policy_version:rentalApplicationPolicy.version,
      processing_notice_ack:$('#rental-processing-ack')?.checked===true,
      third_party_consent:$('#rental-third-party-consent')?.checked===true,
      name:$('#rental-apply-name')?.value||'',
      phone:phone,
      email:$('#rental-apply-email')?.value||'',
      install_address:$('#rental-apply-address')?.value||'',
      billing_method:method,
      billing_issuer:issuerValue,
      inquiry:inquiry,
      product_id:product.id,
      product_name:product.name,
      model:product.model||'',
      brand:brandLabel(product.brand)||product.brand||'',
      provider:current.provider,
      management:optionLabel(current.v.managementLabel||current.v.management),
      term:current.v.term??null,
      monthly:current.v.monthly??null,
      gift:giftInThousands(current.v.gift),
      product_url:applicationProductUrl(),
      attribution:(()=>{try{const c=window.woongbiSiteAnalyticsContext?.()||{};return{source:c.source||'direct',campaign:c.campaign||'',landing_path:c.landing_path||location.pathname};}catch{return{source:'direct',campaign:'',landing_path:location.pathname};}})()
    };
    submit.disabled=true;status.textContent='신청을 안전하게 접수하는 중입니다.';
    trackRental('rental_apply_submit',{management:current.v.management||'',term:String(current.v.term??'')});
    try{
      const response=await fetch(RENTAL_APPLICATION_BASE+'/api/rental-application',{
        method:'POST',mode:'cors',credentials:'omit',headers:{'content-type':'application/json'},body:JSON.stringify(payload)
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok||!data.ok)throw new Error(data.error||'신청을 접수하지 못했습니다.');
      trackRental('rental_apply_success',{management:current.v.management||'',term:String(current.v.term??'')});
      saveSuccessfulApplication(phone);
      saveCrmReceipt(data.receipt,current);
      status.textContent='';
      form.reset();
      $('#rental-apply-product').textContent=[brandLabel(product.brand),product.name,product.model].filter(Boolean).join(' · ');
      fillRentalApplicationSummary();
      const receipt=String(data.receipt?.id||'').slice(0,8);
      const receiptEl=$('#rental-apply-success-receipt');
      if(receiptEl)receiptEl.textContent=receipt?'신청번호 '+receipt:'';
      const statusLink=$('#rental-application-status-link');
      if(statusLink){
        if(data.receipt?.lookup_token){
          statusLink.href='/application-status.html?t='+encodeURIComponent(data.receipt.lookup_token);
          statusLink.hidden=false;
        }else{
          statusLink.hidden=true;
          statusLink.removeAttribute('href');
        }
      }
      const lookup=statusLink?.getAttribute('href')||'';
      import('/assets/receipt-copy.js?v=20261207-1').then(({mountReceiptCopy})=>{
        if((statusLink?.getAttribute('href')||'')===lookup&&receiptEl?.textContent===(receipt?'신청번호 '+receipt:''))mountReceiptCopy(statusLink,receipt);
      }).catch(()=>{});
      const successProduct=$('#rental-success-product'),successCondition=$('#rental-success-condition');
      if(successProduct)successProduct.textContent=[brandLabel(product.brand),product.name,product.model].filter(Boolean).join(' · ');
      if(successCondition)successCondition.textContent=[
        optionLabel(current.v.managementLabel||current.v.management),
        termLabel(current.v),
        current.v.monthly==null?'월요금 상담 확인':'월 '+won(current.v.monthly),
        '설치비 면제'
      ].filter(Boolean).join(' · ');
      closeDialog($('#rental-apply-dialog'));
      openDialog($('#rental-apply-success-dialog'));
    }catch(error){
      status.textContent=error.message||'신청을 접수하지 못했습니다. 카카오톡 또는 전화 상담을 이용해 주세요.';
    }finally{submit.disabled=false;}
  }

  function initialize(data) {
    allProducts = Array.isArray(data.products) ? data.products : [];
    product = allProducts.find(p => p.id === id);
    if (!product) throw new Error('product not found');
    if (product.availability === 'inactive') {
      location.replace('/rental/');
      return;
    }

    applyProductSeo(product);
    $('#breadcrumb-model').textContent = product.model || product.name;
    $('#generic-brand').textContent = brandLabel(product.brand) || 'WOONGBI RENTAL';
    $('#generic-title').textContent = product.name;
    $('#generic-model').textContent = [product.model, product.color].filter(Boolean).join(' · ');
    $('#generic-description').textContent = customerDescription(product);
    $('#generic-model-row').textContent = product.model || '-';
    $('#generic-promo').textContent = product.promo || '최신 정책 상담 확인';
    document.body.classList.toggle('appliance-rental-detail', product.sourceKind === 'clover-import');
    const careLabel = $('#care-cycle-label');
    if (careLabel) careLabel.textContent = product.sourceKind === 'clover-import' ? '조건 안내' : '관리주기';
    $('#generic-color').textContent = product.color || '상담 확인';
    $('#generic-tags').innerHTML = (product.tags || []).map(t => '<span>' + t + '</span>').join('');
    $('#generic-highlights').innerHTML = (product.highlights || product.tags || []).slice(0,8).map(t => '<span>' + t + '</span>').join('');
    const audience=$('#generic-recommend-audience');
    if(audience)audience.innerHTML=recommendAudience(product).map(t=>'<span>'+t+'</span>').join('');

    $('#summary-brand').textContent = brandLabel(product.brand) || '-';
    $('#summary-category').textContent = product.category || '-';
    const optionTitle = product.sourceKind === 'clover-import' ? '렌탈사 선택' : optionHeading(product.category);
    $('#generic-option-label').textContent = optionTitle;
    $('#summary-option-label').textContent = optionTitle;
    $('#summary-management').textContent = [...new Set((product.options || []).filter(isSellableOption).map(o => optionLabel(o.managementLabel || o.management)).filter(Boolean))].join(' / ') || '-';
    $('#summary-terms').textContent = [...new Set((product.options || []).filter(isSellableOption).map(o => termLabel(o)).filter(Boolean))].join(' / ') || '-';

    const img = $('#generic-image');
    const art = $('#generic-art');
    if(img){img.decoding='async';img.fetchPriority='high';}
    const imageCandidates = imageCandidatesFor(product);

    if (imageCandidates.length) {
      let imageIndex = 0;
      img.alt = product.name;
      img.hidden = true;
      art.hidden = false;

      const tryNextImage = () => {
        imageIndex += 1;
        if (imageIndex < imageCandidates.length) {
          img.src = imageCandidates[imageIndex];
        } else {
          img.hidden = true;
          art.hidden = false;
          img.removeAttribute('src');
        }
      };

      img.addEventListener('load', () => {
        if (img.naturalWidth > 0) {
          img.hidden = false;
          art.hidden = true;
        } else {
          tryNextImage();
        }
      });

      img.addEventListener('error', tryNextImage);
      img.src = imageCandidates[0];
    }

    if (product.sourceUrl) {
      $('#generic-source-note').textContent = product.sourceKind === 'clover-import'
        ? '상품 기본정보와 렌탈사별 공개 조건을 바탕으로 정리했습니다. 최종 접수 전 최신 조건을 다시 확인합니다.'
        : `상품 기본정보는 기존 웅비렌탈 판매자료를 바탕으로 정리했습니다. 선택 옵션의 사은품 기준월과 최신 조건은 위에서 확인하세요.`;
    }

    const detailImages = [...new Set((product.detailImages || []).filter(Boolean))].slice(0, 120)
      .map(src => {
        const value=String(src).trim();
        // GitHub Pages is HTTPS: load legacy HTTP manufacturer image assets through an HTTPS image proxy.
        return /^http:\/\//i.test(value)
          ? 'https://images.weserv.nl/?url='+encodeURIComponent(value.replace(/^https?:\/\//i,''))+'&w=1100&output=webp'
          : value;
      });
    const detailSection = $('#generic-source-detail');
    const detailBox = $('#generic-detail-images');
    if (detailSection && detailBox && detailImages.length) {
      detailBox.innerHTML = detailImages.map((src, index) =>
        '<img src="' + src + '" alt="' + product.name + ' 상세 이미지 ' + (index + 1) + '" width="920" height="1100" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
      ).join('');
      detailBox.querySelectorAll('img').forEach(image => image.addEventListener('error', () => image.remove()));
      detailSection.hidden = false;
      detailSection.style.scrollMarginTop = '96px';
      if (!document.getElementById('generic-detail-jump')) {
        const jump = document.createElement('a');
        jump.id = 'generic-detail-jump';
        jump.className = 'btn primary generic-detail-jump';
        jump.href = currentProductSectionUrl('generic-source-detail');
        jump.textContent = '제품 특징 이미지 자세히 보기 ↓';
        $('#generic-recommend-audience')?.closest('.generic-recommend-block')?.after(jump);
      }
    }

    const sellable=(product.options || []).filter(isSellableOption);
    const preferred = sellable.filter(o =>
      (!preferredManagement || o.management === preferredManagement)
      && (!preferredTerm || String(o.term) === String(preferredTerm))
      && (!preferredOpt || optionGroup(o) === preferredOpt)
    );
    const first = preferred[0] || sellable[0];
    if (!first) throw new Error('no options');
    ambiguousSharedOption=!!(preferredManagement||preferredTerm||preferredOpt) && (!preferred.length || ((preferredTerm||preferredOpt) && preferred.length!==1) || (!!preferredManagement && new Set(preferred.map(optionGroup)).size>1));
    chooseOption(first);
    showSharedOptionWarning(ambiguousSharedOption);

    if (aiEntryRequested) {
      try { sessionStorage.setItem(RENTAL_ENTRY_KEY, 'ai'); } catch (_) {}
    }

    // "웅비통신 통합검색"에서 들어온 상품이면 어떤 상품인지 바로 보이도록 잠깐 강조합니다.
    if (params.get('from') === 'search') {
      if (!document.getElementById('wb-search-target-style')) {
        const style = document.createElement('style');
        style.id = 'wb-search-target-style';
        style.textContent = '.wb-search-target{outline:3px solid #d69b30!important;outline-offset:4px;scroll-margin-top:110px;animation:wbSearchTargetPulse 1.7s ease-out 2;border-radius:14px}@keyframes wbSearchTargetPulse{0%{box-shadow:0 0 0 2px rgba(214,155,48,.8)}60%{box-shadow:0 0 0 14px rgba(214,155,48,0)}100%{box-shadow:0 0 0 0 rgba(214,155,48,0)}}@media(prefers-reduced-motion:reduce){.wb-search-target{animation:none;box-shadow:0 0 0 4px rgba(214,155,48,.35)}}';
        document.head.appendChild(style);
      }
      requestAnimationFrame(() => {
        const panel = document.getElementById('generic-panel');
        if (!panel) return;
        panel.classList.add('wb-search-target');
        panel.scrollIntoView({ behavior: 'auto', block: 'start' });
        setTimeout(() => panel.classList.remove('wb-search-target'), 5200);
      });
    }

    renderManagement();
    render();
    saveRecentProduct(product);
    applyProductSeo(product);

    trackRental('rental_product_view', {
      entry:rentalEntryLabel(),
      preselected:Boolean(preferredManagement || preferredTerm)
    });

    document.querySelectorAll('[data-rental-consult]').forEach(link => {
      link.addEventListener('click', () => {
        const v = currentVariant();
        copyConsultMessage();
        trackRental('rental_kakao_click', {
          entry:rentalEntryLabel(),
          management:v?.management || '',
          term:String(v?.term ?? '')
        });
      });
    });
    document.querySelectorAll('[data-rental-phone]').forEach(link => {
      link.addEventListener('click', () => {
        const v = currentVariant();
        trackRental('rental_phone_click', {
          entry:rentalEntryLabel(),
          management:v?.management || '',
          term:String(v?.term ?? '')
        });
      });
    });
    $('#rental-share-quote')?.addEventListener('click',shareQuote);
    $('#rental-compare-add')?.addEventListener('click',toggleRentalCompare);
    updateRentalCompareButton();
        $('#rental-apply-open')?.addEventListener('click',openRentalApplication);
    $('#rental-apply-sticky')?.addEventListener('click',openRentalApplication);
    $('#rental-apply-close')?.addEventListener('click',()=>closeDialog($('#rental-apply-dialog')));
    $('#rental-apply-dialog')?.addEventListener('click',event=>{if(event.target===$('#rental-apply-dialog'))closeDialog($('#rental-apply-dialog'));});
    $('#rental-apply-form')?.addEventListener('submit',submitRentalApplication);
    $('#card-fee-more')?.addEventListener('click',()=>{ if(currentAffiliateProvider) openAffiliateCardDialog(currentAffiliateProvider); });
    $('#affiliate-card-dialog-close')?.addEventListener('click',()=>closeDialog($('#affiliate-card-dialog')));
    $('#affiliate-card-dialog')?.addEventListener('click',event=>{if(event.target===$('#affiliate-card-dialog'))closeDialog($('#affiliate-card-dialog'));});
        $('#rental-apply-success-confirm')?.addEventListener('click',()=>closeDialog($('#rental-apply-success-dialog')));
    $('#rental-apply-success-dialog')?.addEventListener('click',event=>{if(event.target===$('#rental-apply-success-dialog'))closeDialog($('#rental-apply-success-dialog'));});

    if (autoApplyRequested && !ambiguousSharedOption) {
      requestAnimationFrame(() => openRentalApplication());
    }
  }

  Promise.all([
    fetch('data/products.json', {cache:'no-store'}).then(r => {
      if (!r.ok) throw new Error('data fetch failed');
      return r.json();
    }),
    fetch('data/appliance-gift-options.json', {cache:'no-store'})
      .then(r => r.ok ? r.json() : null)
      .catch(() => null),
    fetch('data/catalog-overrides.json', {cache:'no-store'})
      .then(r => r.ok ? r.json() : null)
      .catch(() => null),
    fetch('data/clover-detail-gallery.json', {cache:'no-store'})
      .then(r => r.ok ? r.json() : null)
      .catch(() => null),
    fetch('data/trade-in-policy.json', {cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null),
    fetch('data/contract-conditions.json', {cache:'no-store'})
      .then(r => r.ok ? r.json() : null)
      .catch(() => null)
  ])
    .then(([data, giftData, overrideData, galleryData, tradeData, contractData]) => {
      tradeInPolicy=tradeData;
      applyPolicyMonth(data?.policyMonth || '', giftData?.generatedAt || data?.updatedAt || '');
      (data.products || []).forEach(item => {
        const catalogOverride = overrideData?.products?.[item.id];
        if (catalogOverride) Object.assign(item, catalogOverride);
        const giftOverride = giftData?.products?.[item.id];
        if (giftOverride && item.sourceKind === 'clover-import') Object.assign(item, giftOverride);
        if(contractData?.products?.[item.id])item.contractConditions={...contractData.products[item.id],checkedAt:contractData.checkedAt};
        normalizeGiftOptions(item);
        const detailOverride = galleryData?.products?.[item.id];
        if (detailOverride?.detailImages?.length) {
          // The vendor's verified feature gallery comes before any former thumbnail.
          item.detailImages = [...new Set([...detailOverride.detailImages, ...(item.detailImages || [])])];
        }
      });
      initialize(data);
    })
    .catch(() => {
      $('#generic-title').textContent = '상품 정보를 불러오지 못했습니다.';
      $('#generic-model').textContent = '최신 조건은 상담으로 확인해 주세요.';
      $('#generic-description').textContent = '잠시 후 새로고침하거나 카카오톡·전화 상담을 이용해 주세요.';
      managementBox.innerHTML = '';
      termBox.innerHTML = '';
      const fallback = $('#product-load-fallback');
      if (fallback) fallback.hidden = false;
      const freshness = $('#product-freshness');
      if (freshness) {
        freshness.textContent = '상품 데이터 연결 상태를 확인 중입니다. 상담으로 최신 조건을 안내해 드립니다.';
        freshness.classList.add('is-stale');
      }
    });
})();
