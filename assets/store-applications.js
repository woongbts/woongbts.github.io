(() => {
  'use strict';
  const API='https://woongbi-consent.woongbts.workers.dev';
  const $=id=>document.getElementById(id);
  const prepaidBookingHref=()=>window.WoongbiNaverBooking?.href('prepaid')||'https://booking.naver.com/booking/6/bizes/281910/items/3498000';
  const PREPAID_CONSULT_TEL='tel:0513437677';
  const CATEGORY_LABEL={mobile:'휴대폰',studyphone:'공신폰',mvno:'알뜰폰',prepaid:'선불폰',internet:'인터넷·TV'};
  let policy=null,current=null,openedAt=0,lastSubmit=null;
  let salesSignals=new Map();
  let selectedInternetCard=null;

  function digits(value){return String(value||'').replace(/\D/g,'');}
  function hasSensitivePaymentNumber(value){return /(?:\d[ -]?){12,19}/.test(String(value||''));}
  function moneyValue(text){
    const raw=String(text||'');
    if(/미지급/.test(raw))return 0;
    const d=raw.replace(/[^0-9]/g,'');
    return d?Number(d):null;
  }
  function selectedText(id){
    const el=$(id); return el?.selectedOptions?.[0]?.textContent?.trim()||'';
  }
  function cleanPlanName(text){
    return String(text||'').replace(/\s*·\s*[0-9,]+원.*$/,'').trim();
  }
  function safeText(el){return el?.textContent?.trim()||'';}
  function categoryLabel(category){return CATEGORY_LABEL[category]||category||'상담';}
  function acquisitionContext(){
    try{
      const c=window.woongbiSiteAnalyticsContext?.()||{};
      return {source:c.source||'direct',campaign:c.campaign||'',landing_path:c.landing_path||location.pathname};
    }catch{return {source:'direct',campaign:'',landing_path:location.pathname};}
  }
  function trackStore(type,ctx={}){
    try{window.woongbiTrackConversion?.(type,{product_id:ctx.product_id||'',category:ctx.category||''});}catch{}
  }
  function quoteLines(ctx, quick=false){
    const isInternet=ctx.category==='internet';
    return [
      '[웅비통신 '+categoryLabel(ctx.category)+(quick?' 견적 문의]':' 상담 신청]'),
      '상품: '+ctx.product_name,
      ctx.provider?'통신사/사업자: '+ctx.provider:'',
      ctx.monthly!=null?(isInternet?'예상 월요금(매달): ':'예상 월요금: ')+Number(ctx.monthly).toLocaleString('ko-KR')+'원':'',
      isInternet?'첫 청구서 설치·출동비: 발생 시 별도 · 주소, 시간대와 추가 작업 확인 후 안내':'',
      ctx.gift!=null?'고객사은품: '+Number(ctx.gift).toLocaleString('ko-KR')+'원'+(isInternet?' (별도 지급 · 요금 차감 아님)':''):'',
      ctx.detail?'조건: '+ctx.detail:'',
      (quick?'※ 실제 가입 조건은 상담 시 확인합니다.':'※ 신청 후 웅비통신 덕천만덕점에서 확인 후 연락드립니다.')
    ].filter(Boolean).join('\n');
  }

  async function loadSalesSignals(){
    try{
      const res=await fetch(API+'/api/recommendation-signals',{headers:{accept:'application/json'},cache:'no-store'});
      const data=await res.json();
      salesSignals=new Map((data?.signals?.store||[]).map(row=>[String(row.product_id),row]));
      decorateAll();
    }catch{salesSignals=new Map();}
  }

  async function loadPolicy(){
    try{
      const response=await fetch(API+'/api/store-application-policy',{headers:{accept:'application/json'},cache:'no-store'});
      const data=await response.json();
      if(!response.ok||!data.ok)throw Error(data.error||'개인정보 안내를 불러오지 못했습니다.');
      policy=data.policy;
      renderPolicy();
    }catch(e){
      policy=null;
      const state=$('store-application-policy-state');
      if(state)state.textContent='개인정보 처리 안내를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
    }
  }
  function renderPolicy(){
    const box=$('store-application-policy-text'),state=$('store-application-policy-state');
    if(!box||!policy)return;
    box.innerHTML='';
    const rows=[
      ['이용 목적',policy.purpose],
      ['필수 항목',policy.items?.required],
      ['선택 항목',policy.items?.optional],
      ['보유 기간',policy.retention],
      ['동의 거부 안내',policy.refusal]
    ];
    rows.forEach(([label,value])=>{
      if(!value)return;
      const p=document.createElement('p'),b=document.createElement('b');
      b.textContent=label+' · ';p.append(b,document.createTextNode(String(value)));box.append(p);
    });
    if(state)state.textContent='개인정보 처리 안내 '+policy.version;
  }

  function openApplication(ctx){
    if(!ctx?.product_id||!ctx?.product_name)return;
    current={...ctx,quote_text:ctx.quote_text||quoteLines(ctx),page_url:location.href};
    trackStore('store_apply_open',ctx);
    const dialog=$('store-application-dialog');
    if(!dialog)return;
    $('store-application-category').textContent=ctx.category==='internet'?'인터넷·TV 가입·설치 상담':categoryLabel(ctx.category);
    $('store-application-title').textContent=ctx.product_name;
    $('store-application-summary').textContent=[
      ctx.provider,
      ctx.monthly!=null?(ctx.category==='prepaid'?'30일 기본료 ':'월 ')+Number(ctx.monthly).toLocaleString('ko-KR')+'원':'',
      ctx.gift!=null?'사은품 '+Number(ctx.gift).toLocaleString('ko-KR')+'원':'',
      ctx.detail
    ].filter(Boolean).join(' · ');
    $('store-application-name').value='';
    $('store-application-phone').value='';
    $('store-application-inquiry').value='';
    const easyTitle=$('store-application-intro-title'),easyDescription=$('store-application-intro-description');
    if(easyTitle)easyTitle.textContent=ctx.onlineQuote?'이 견적으로 온라인 접수':'먼저 연락받으실 정보를 입력하세요.';
    if(easyDescription)easyDescription.textContent=ctx.category==='prepaid'?'이름과 연락처만 남겨 주세요. 매장에서 유심비·초기 충전액·개통 조건을 확인하고 연락드립니다. 신청만으로 개통되지 않습니다.':ctx.category==='internet'
      ?'가입·설치 상담에는 연락처, 이메일, 설치주소와 자동이체 방식이 필요합니다. 요금만 궁금하면 아래 카톡 상담으로 개인정보 입력 없이 문의할 수 있어요.'
      :ctx.onlineQuote?'선택한 조건과 예상 금액을 접수해요. 매장 추가지원금 문의는 필수가 아니에요. 매장에서 최종 조건과 재고를 확인한 뒤 안내하며, 접수만으로 개통·결제되지 않아요.'
      :'매장에서 정확한 요금·재고·가입조건을 확인하고 연락드립니다. 개통·결제는 확정되지 않습니다.';
    const internetFields=$('store-internet-fields');
    const submitBtn=$('store-application-submit');
    if(submitBtn)submitBtn.textContent=ctx.category==='internet'?'다음 · 정식 설치정보 입력':ctx.onlineQuote?'이 견적 접수하기':'이 조건으로 상담 신청';
    const quickKakao=$('store-application-quick-kakao');
    if(quickKakao)quickKakao.hidden=ctx.category!=='internet';
    const fallback=$('store-application-fallback');if(fallback)fallback.hidden=true;
    if(dialog)dialog.dataset.applicationCategory=ctx.category;
    const isInternet=ctx.category==='internet';
    if(internetFields)internetFields.hidden=!isInternet;
    if(isInternet && internetFields && 'open' in internetFields)internetFields.open=false;
    const carrierInput=$('store-application-internet-carrier');
    const emailInput=$('store-application-email');
    const addressInput=$('store-application-address');
    if(carrierInput)carrierInput.value=isInternet?(ctx.provider||''):'';
    if(emailInput){emailInput.value='';emailInput.required=false;}
    if(addressInput){addressInput.value='';addressInput.required=false;}
    document.querySelectorAll('input[name="store_billing_method"]').forEach(input=>{input.checked=false;input.required=false;});
    $('store-application-consent').checked=false;
    $('store-application-honeypot').value='';
    clearQuoteFallback($('store-application-status'));
    $('store-application-status').textContent=policy?'':'개인정보 처리 안내를 확인하는 중입니다.';
    openedAt=Date.now();
    if(typeof dialog.showModal==='function')dialog.showModal(); else dialog.setAttribute('open','');
    $('store-application-name').focus({preventScroll:true});
  }
  function closeApplication(){
    const dialog=$('store-application-dialog');
    if(dialog?.open)dialog.close(); else dialog?.removeAttribute('open');
  }
  function showSuccess(receipt){
    const dialog=$('store-application-success');
    const id=$('store-application-receipt');
    if(id)id.textContent=receipt?.id?'신청번호 '+String(receipt.id).slice(0,8):'';
    const statusLink=$('store-application-status-link');
    if(statusLink){
      if(receipt?.lookup_token){
        statusLink.href='/application-status.html?t='+encodeURIComponent(receipt.lookup_token);
        statusLink.hidden=false;
      }else{
        statusLink.hidden=true;
        statusLink.removeAttribute('href');
      }
    }
    const number=String(receipt?.id||'').slice(0,8);
    const lookup=statusLink?.getAttribute('href')||'';
    import('/assets/receipt-copy.js?v=20261207-1').then(({mountReceiptCopy})=>{
      if((statusLink?.getAttribute('href')||'')===lookup&&id?.textContent===(number?'신청번호 '+number:''))mountReceiptCopy(statusLink,number);
    }).catch(()=>{});
    if(typeof dialog?.showModal==='function')dialog.showModal(); else dialog?.setAttribute('open','');
  }

  function studyphoneContext(planId){
    const option=[...($('studyphone-plan')?.options||[])].find(x=>x.value===planId);
    const planName=cleanPlanName(option?.textContent||safeText(document.querySelector('.studyphone-plan-card[data-studyphone-plan="'+CSS.escape(planId)+'"] span')));
    const monthly=moneyValue(safeText($('studyphone-total'))) ?? moneyValue(safeText($('studyphone-plan-fee')));
    const detail=safeText($('studyphone-summary'))||safeText(document.querySelector('.studyphone-plan-card[data-studyphone-plan="'+CSS.escape(planId)+'"] small'));
    return {category:'studyphone',product_id:'studyphone:'+planId,product_name:'갤럭시 A17 공신폰 · '+(planName||'공신폰 요금제'),provider:'KT M모바일',monthly,gift:null,detail};
  }
  function selectedMobileContext(){
    const model=$('device-select'),plan=$('plan-select');
    if(!model?.value || !plan?.value)return null;
    const provider=selectedText('carrier');
    const join=selectedText('join-type');
    const discount=selectedText('discount-method');
    const monthly=moneyValue(safeText($('monthly-total')));
    const term=selectedText('installment-months');
    const detail=[join,selectedText('plan-select'),discount,term?'기기값 '+term+' 할부':'','요금제 유지기간: 가입 조건별 상담 확인',safeText($('quote-action-status'))].filter(Boolean).join(' · ');
    const total24=mobileTotal24(monthly);
    return {
      category:'mobile',product_id:'mobile:'+provider+':'+model.value+':'+plan.value,
      product_name:selectedText('device-select')||'휴대폰',provider,monthly,gift:null,visitReturn:mobileVisitURL($('carrier')?.value,model.value,plan.value,$('join-type')?.value,$('discount-method')?.value,$('installment-months')?.value,$('welfare-type')?.value),detail:[detail,total24===null?'':'24개월 예상 총액 '+total24.toLocaleString('ko-KR')+'원 (현재 요금제 유지 가정 · 카드 미적용)'].filter(Boolean).join(' · ')
    };
  }
  function purposeMobileContext(card){
    const purpose=document.querySelector('[data-purpose-category].active')?.dataset.purposeCategory||'senior';
    const cards=[...card.parentElement.querySelectorAll('.purpose-card')];
    const index=Math.max(0,cards.indexOf(card));
    const productName=safeText(card.querySelector(':scope > strong, h3, h4'))||'추천 휴대폰';
    const provider=safeText(card.querySelector('.purpose-card-top span'))||selectedText('purpose-carrier');
    const deviceId=card.dataset.deviceId||'';
    const planId=card.dataset.planId||'';
    const monthly=moneyValue(safeText(card.querySelector('.purpose-card-total b')));
    const discount=card.dataset.selectedMethod==='support'?'공시지원금'
      :card.dataset.selectedMethod==='contract'?'선택약정 25%'
      :card.dataset.selectedMethod==='promo'?'신규가입 특가':'할인방식 상담 확인';
    const detail=[purpose==='senior'?'효도폰':purpose==='kids'?'키즈폰':purpose==='value'?'가성비폰':'프리미엄폰',
      selectedText('purpose-join'),safeText(card.querySelector('em')),discount,
      safeText(card.querySelector('.quote-amount-note'))].filter(Boolean).join(' · ');
    const identity=deviceId&&planId?deviceId+':'+planId+':'+(card.dataset.selectedMethod||'') : purpose+':'+index;
    const network=provider.split('·')[0].trim();
    const method=card.dataset.selectedMethod;
    const join=$('purpose-join')?.value;
    const welfare=card.dataset.seniorKind!=='folder'&&$('purpose-pension')?.checked?'basic_pension':'none';
    const exact=['support','contract'].includes(method)&&mobileVisitURL(network,deviceId,planId,join,method,'24',welfare);
    const visitReturn=exact||'/rates.html?'+new URLSearchParams({tab:'mobile',purpose});
    return {category:'mobile',product_id:'mobile-purpose:'+identity,product_name:productName,provider,monthly,gift:null,detail,visitReturn,visitRestoreHistory:!exact};
  }

  function selectedMvnoContext(){
    const plan=$('mvno-plan'),id=plan?.value;
    if(!id)return null;
    const planName=cleanPlanName(selectedText('mvno-plan'));
    const provider=selectedText('mvno-provider').replace(/^전체 통신사$/,'')||safeText(document.querySelector('#mvno-plan-picker-selected-detail'))?.split(' · ')[0];
    return {category:'mvno',product_id:'mvno:'+id,product_name:planName||'알뜰폰 요금제',provider,monthly:moneyValue(safeText($('mvno-total'))),gift:null,detail:[safeText($('mvno-detail'))||safeText($('mvno-summary')),$('mvno-price-breakdown')?.dataset.quoteFacts].filter(Boolean).join(' · ')};
  }
  function mvnoCardContext(card,planId){
    const provider=safeText(card.querySelector('.mvno-recommend-card-head small'));
    const name=safeText(card.querySelector('h4'))||'알뜰폰 요금제';
    const detail=[...card.querySelectorAll('.mvno-easy-specs p')].map(safeText).filter(Boolean).join(' · ');
    return {category:'mvno',product_id:'mvno:'+planId,product_name:name,provider,monthly:moneyValue(safeText(card.querySelector('.mvno-recommend-price strong'))),gift:null,detail};
  }
  function prepaidContext(planId){
    const option=[...($('prepaid-plan')?.options||[])].find(x=>x.value===planId);
    return {
      category:'prepaid',
      product_id:'prepaid:'+planId,
      product_name:cleanPlanName(option?.textContent||'선불폰 요금제'),
      provider:selectedText('prepaid-provider'),
      monthly:moneyValue(safeText($('prepaid-total')))||moneyValue(option?.textContent),
      gift:null,
      detail:safeText($('prepaid-detail'))||safeText($('prepaid-summary'))
    };
  }
  function selectedInternetContext(){
    const id=$('internet-product')?.value;
    if(!id)return null;
    const tv=$('tv-product')?.value;
    const count=$('tv-count')?.value||'1';
    const productName=selectedText('internet-product')+(tv&&tv!=='none'?' + '+selectedText('tv-product')+' · TV '+count+'대':'');
    return {
      category:'internet',product_id:'internet:'+id+':'+(tv||'none')+':'+count,
      product_name:productName||'인터넷·TV',
      provider:selectedText('internet-carrier'),
      monthly:moneyValue(safeText($('internet-total'))),
      gift:moneyValue(safeText($('internet-customer-gift'))),
      detail:safeText($('internet-detail'))||safeText($('internet-summary'))
    };
  }
  function internetCardContext(card){
    const detailButton=card.querySelector('[data-wired-provider]');
    if(!detailButton)return null;
    const provider=safeText(card.querySelector(':scope > span'));
    const detail=safeText(card.querySelector('p'));
    const id=[detailButton.dataset.wiredProduct,detailButton.dataset.wiredTv||'none',detailButton.dataset.wiredCount||'1'].join(':');
    return {
      category:'internet',product_id:'internet:'+id,
      product_name:(detail||provider+' 인터넷·TV').replace(/\s+/g,' '),
      provider,
      monthly:moneyValue(safeText(card.querySelector(':scope > strong'))),
      gift:moneyValue(safeText(card.querySelector('div b'))),
      detail,
      visitReturn:localRateURL({tab:'internet',ic:detailButton.dataset.wiredProvider,ip:detailButton.dataset.wiredProduct,itv:detailButton.dataset.wiredTv||'none',itvc:detailButton.dataset.wiredCount||'1',iwb:'auto-combo',imb:'none'})
    };
  }

  function localRateURL(values){
    const p=new URLSearchParams();
    for(const [key,value] of Object.entries(values))if(typeof value==='string'&&value)p.set(key,value);
    return '/rates.html?'+p.toString();
  }
  function mobileVisitURL(c,d,p,j,m,mo,w){
    if(!c||!d||!p||!j||!m)return '';
    return localRateURL({tab:'mobile',mode:'direct',c,d,p,j,m,mo,w});
  }

  function buildConditionShareUrl(category,includeShareMetadata=true){
    const u=new URL('/rates.html',location.origin);
    if(includeShareMetadata)['src','utm_source','utm_medium','utm_campaign','utm_term'].forEach(key=>{const value=new URLSearchParams(location.search).get(key);if(value)u.searchParams.set(key,value);});
    if(category==='studyphone'){
      const id=$('studyphone-plan')?.value;if(!id)return '';
      u.searchParams.set('tab','studyphone');u.searchParams.set('sp',id);
    }else if(category==='mvno'){
      const id=$('mvno-plan')?.value;if(!id)return '';
      u.searchParams.set('tab','mvno');u.searchParams.set('mp',id);
      const provider=$('mvno-provider')?.value;if(provider)u.searchParams.set('mprov',provider);
    }else if(category==='prepaid'){
      const id=$('prepaid-plan')?.value;if(!id)return '';
      u.searchParams.set('tab','prepaid');u.searchParams.set('pp',id);
      const provider=$('prepaid-provider')?.value;if(provider)u.searchParams.set('pprov',provider);
    }else if(category==='internet'){
      const id=$('internet-product')?.value;if(!id)return '';
      u.searchParams.set('tab','internet');
      u.searchParams.set('ic',$('internet-carrier')?.value||'');
      u.searchParams.set('ip',id);
      u.searchParams.set('itv',$('tv-product')?.value||'none');
      u.searchParams.set('itvc',$('tv-count')?.value||'1');
      u.searchParams.set('iwb',$('wired-bundle')?.value||'none');
      u.searchParams.set('imb',$('mobile-bundle')?.value||'none');
      const q=safeText($('wired-quote-number'));if(includeShareMetadata&&q&&q!=='견적 생성 전')u.searchParams.set('iq',q);
    }else return '';
    return u.toString();
  }
  async function shareCondition(category,getContext){
    const ctx=getContext(),url=buildConditionShareUrl(category);
    if(!ctx||!url){alert('먼저 상품이나 요금제를 선택해 주세요.');return}
    const text=(ctx.quote_text||quoteLines(ctx))+'\n같은 조건 다시 보기: '+url;
    try{
      if(navigator.share)await navigator.share({title:'웅비통신 '+categoryLabel(category)+' 견적',text,url});
      else if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
      else{
        const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();document.execCommand('copy');area.remove();
      }
      const status=category==='internet'?$('wired-quote-status'):category==='mvno'?$('mvno-quote-status'):category==='prepaid'?$('prepaid-quote-status'):$('studyphone-quote-status');
      if(status)status.textContent=navigator.share?'견적을 공유했습니다.':'같은 조건 링크와 견적을 복사했습니다.';
    }catch(e){
      if(e?.name!=='AbortError')alert('견적을 공유하지 못했습니다.');
    }
  }

  function makeApplyButton(label='상담 요청하기'){
    const button=document.createElement('button');
    button.type='button';button.className='store-apply-btn';button.textContent=label;
    return button;
  }
  function prepaidActionRow(name,productId,onConsult){
    const row=document.createElement('div');row.className='store-apply-row';
    const consult=makeApplyButton('상담신청');consult.classList.add('store-apply-primary');
    if(name)consult.setAttribute('aria-label',name+' 상담신청');
    consult.addEventListener('click',onConsult);
    const visit=document.createElement('a');
    visit.className='store-apply-btn store-booking-btn';
    visit.href=prepaidBookingHref();
    visit.target='_blank';visit.rel='noopener noreferrer';
    visit.textContent='방문예약';
    visit.dataset.bookingCategory='prepaid';visit.dataset.bookingProductId=productId;
    if(name)visit.setAttribute('aria-label',name+' 방문예약');
    const phone=document.createElement('a');
    phone.className='store-apply-btn store-phone-btn';
    phone.href=PREPAID_CONSULT_TEL;phone.textContent='전화상담';
    if(name)phone.setAttribute('aria-label',name+' 전화상담');
    row.append(consult,visit,phone);
    return {row,consult,visit,phone};
  }
  function decorateStudyphone(){
    const list=$('studyphone-plan-list'); if(!list)return;
    [...list.querySelectorAll(':scope > .studyphone-plan-card')].forEach(card=>{
      if(card.dataset.storeWrapped)return;
      card.dataset.storeWrapped='1';
      const wrap=document.createElement('div');wrap.className='store-studyphone-item';
      card.before(wrap);wrap.append(card);
      const apply=makeApplyButton('이 상품 상담 요청');
      apply.addEventListener('click',event=>{
        event.preventDefault();event.stopPropagation();
        card.click();
        setTimeout(()=>openApplication(studyphoneContext(card.dataset.studyphonePlan)),50);
      });
      wrap.append(apply);
    });
  }
  function decorateMvno(){
    document.querySelectorAll('.mvno-recommend-card').forEach(card=>{
      const actions=card.querySelector('.mvno-recommend-actions');
      if(!actions||actions.querySelector('.store-apply-btn'))return;
      const source=actions.querySelector('[data-mvno-recommend-detail],[data-mvno-recommend-consult]');
      if(!source)return;
      const planId=source.dataset.mvnoRecommendDetail||source.dataset.mvnoRecommendConsult;
      const eyagi=window.WoongbiEyagi?.lookup(planId);
      if(eyagi){
        actions.querySelector('[data-mvno-recommend-consult]')?.remove();
        const link=document.createElement('a');link.className='store-apply-btn';link.textContent='온라인 가입신청 →';link.href=window.WoongbiEyagi.href(eyagi.network);actions.append(link);return;
      }
      const signal=salesSignals.get('mvno:'+planId);
      if(signal && !card.querySelector('.store-sales-signal')){
        const badge=document.createElement('small');badge.className='store-sales-signal';
        badge.textContent='실제 완료 데이터 반영 · '+Number(signal.completed||0)+'건';
        card.querySelector('.mvno-recommend-card-head')?.append(badge);
      }
      const apply=makeApplyButton('이 상품 상담 요청');
      apply.addEventListener('click',event=>{
        event.stopPropagation();
        openApplication(mvnoCardContext(card,source.dataset.mvnoRecommendDetail||source.dataset.mvnoRecommendConsult));
      });
      actions.append(apply);
    });
    const recommendList=$('mvno-recommend-list');
    if(recommendList && !recommendList.dataset.salesSorted){
      const cards=[...recommendList.querySelectorAll(':scope > .mvno-recommend-card')];
      const signaled=cards.filter(card=>{
        const source=card.querySelector('[data-mvno-recommend-detail],[data-mvno-recommend-consult]');
        const id=source?.dataset.mvnoRecommendDetail||source?.dataset.mvnoRecommendConsult||'';
        return salesSignals.has('mvno:'+id);
      });
      if(signaled.length>=2){
        const original=new Map(cards.map((card,index)=>[card,index]));
        cards.sort((a,b)=>{
          const sa=a.querySelector('[data-mvno-recommend-detail],[data-mvno-recommend-consult]');
          const sb=b.querySelector('[data-mvno-recommend-detail],[data-mvno-recommend-consult]');
          const ia=sa?.dataset.mvnoRecommendDetail||sa?.dataset.mvnoRecommendConsult||'';
          const ib=sb?.dataset.mvnoRecommendDetail||sb?.dataset.mvnoRecommendConsult||'';
          const aa=salesSignals.get('mvno:'+ia),bb=salesSignals.get('mvno:'+ib);
          const boostA=aa?Math.min(12,Number(aa.completed||0)*2+Number(aa.conversion||0)/25):0;
          const boostB=bb?Math.min(12,Number(bb.completed||0)*2+Number(bb.conversion||0)/25):0;
          return boostB-boostA || original.get(a)-original.get(b);
        }).forEach(card=>recommendList.append(card));
        recommendList.dataset.salesSorted='1';
      }
    }

    const list=$('mvno-plan-picker-list'); if(!list)return;
    [...list.querySelectorAll(':scope > .plan-option-card')].forEach(card=>{
      if(card.dataset.storeWrapped)return;
      card.dataset.storeWrapped='1';
      const wrap=document.createElement('div');wrap.className='store-mvno-picker-item';
      card.before(wrap);wrap.append(card);
      const eyagi=window.WoongbiEyagi?.lookup(card.dataset.planId);
      if(eyagi){const link=document.createElement('a');link.className='store-apply-btn';link.textContent='온라인 가입신청 →';link.href=window.WoongbiEyagi.href(eyagi.network);wrap.append(link);return;}
      const apply=makeApplyButton('이 상품 상담 요청');
      apply.addEventListener('click',event=>{
        event.preventDefault();event.stopPropagation();
        card.click();
        setTimeout(()=>{const ctx=selectedMvnoContext();if(ctx)openApplication(ctx);},60);
      });
      wrap.append(apply);
    });
  }
  function renderPrepaidProducts(){
    const select=$('prepaid-plan'),provider=$('prepaid-provider'),host=$('store-prepaid-products');
    if(!select||!host)return;
    const plans=[...select.options].filter(x=>x.value);
    host.hidden=!provider?.value||!plans.length;
    if(host.hidden){host.innerHTML='';return}
    // Prepaid consultations reuse the existing minimal store application, with Naver Booking and phone actions alongside.
    const title=document.createElement('div');title.className='store-prepaid-head';title.innerHTML='<strong>매장 방문 상담 가능한 선불 요금제</strong><small>원하시는 요금제를 고르고 상담신청·방문예약·전화상담 중 편한 방법으로 문의해 주세요. 매장에서 개통 조건을 안내합니다.</small>';
    const list=document.createElement('div');list.className='store-prepaid-list';
    plans.forEach(option=>{
      const row=document.createElement('article');
      const name=cleanPlanName(option.textContent),price=(option.textContent.match(/[0-9,]+원/)||[])[0]||'요금 상담 확인';
      row.innerHTML='<div><strong></strong><small></small></div>';
      row.querySelector('strong').textContent=name;row.querySelector('small').textContent=price;
      const actions=prepaidActionRow(name,'prepaid:'+option.value,()=>{
        select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));
        openApplication(prepaidContext(option.value));
      });
      row.append(actions.row);list.append(row);
    });
    host.replaceChildren(title,list);
  }
  function ensureInternetSelectionBar(){
    let bar=$('desktop-internet-selection');
    if(bar)return bar;
    bar=document.createElement('div');
    bar.id='desktop-internet-selection';
    bar.className='desktop-internet-selection';
    bar.hidden=true;
    bar.innerHTML='<div><span>현재 선택</span><strong id="desktop-internet-selection-title">인터넷·TV 조건을 선택해 주세요.</strong><small id="desktop-internet-selection-detail"></small></div><button type="button" id="desktop-internet-selection-apply">가입·설치 상담 신청</button>';
    document.body.append(bar);
    $('desktop-internet-selection-apply')?.addEventListener('click',()=>{
      const ctx=selectedInternetCard?internetCardContext(selectedInternetCard):null;
      if(ctx)openApplication(ctx);
    });
    return bar;
  }
  function selectInternetCard(card){
    if(!card)return;
    document.querySelectorAll('.wired-compare-card.is-selected').forEach(el=>el.classList.remove('is-selected'));
    selectedInternetCard=card;
    card.classList.add('is-selected');
    const ctx=internetCardContext(card),bar=ensureInternetSelectionBar();
    if(!ctx||!bar)return;
    const price=ctx.monthly!=null?'월 '+Number(ctx.monthly).toLocaleString('ko-KR')+'원':'월요금 확인';
    $('desktop-internet-selection-title').textContent=[ctx.provider,price].filter(Boolean).join(' · ');
    $('desktop-internet-selection-detail').textContent=ctx.detail||'선택한 조건으로 신청할 수 있습니다.';
    bar.hidden=false;
  }
  function enhanceInternetRecommendations(){
    const cards=[...document.querySelectorAll('.wired-compare-card')];
    if(!cards.length){const bar=$('desktop-internet-selection');if(bar)bar.hidden=true;selectedInternetCard=null;return}
    if(selectedInternetCard&&!cards.includes(selectedInternetCard)){selectedInternetCard=null;const bar=$('desktop-internet-selection');if(bar)bar.hidden=true;}
    const rows=cards.map((card,index)=>({
      card,index,
      price:moneyValue(safeText(card.querySelector(':scope > strong'))),
      gift:moneyValue(safeText(card.querySelector(':scope > div b')))
    })).filter(row=>row.price!=null);
    if(!rows.length)return;
    const priced=rows.filter(row=>row.price>0);
    const gifted=rows.filter(row=>row.gift!=null);
    const low=priced.length?priced.reduce((a,b)=>b.price<a.price?b:a):null;
    const high=gifted.length?gifted.reduce((a,b)=>Number(b.gift||0)>Number(a.gift||0)?b:a):null;
    const prices=priced.map(x=>x.price),gifts=gifted.map(x=>Number(x.gift||0));
    const minP=prices.length?Math.min(...prices):0,maxP=prices.length?Math.max(...prices):0;
    const minG=gifts.length?Math.min(...gifts):0,maxG=gifts.length?Math.max(...gifts):0;
    const balanced=rows.reduce((best,row)=>{
      const priceScore=row.price&&maxP>minP?(maxP-row.price)/(maxP-minP):.5;
      const giftScore=row.gift!=null&&maxG>minG?(Number(row.gift)-minG)/(maxG-minG):.5;
      const score=priceScore+giftScore;
      return !best||score>best.score?{row,score}:best;
    },null)?.row||null;
    rows.forEach(row=>{
      const labels=[];
      if(low&&row.card===low.card)labels.push('월요금 낮음');
      if(high&&row.card===high.card)labels.push('사은품 높음');
      if(balanced&&row.card===balanced.card)labels.push('균형형');
      const key=labels.join('|');
      if(row.card.dataset.recommendBadges===key)return;
      row.card.dataset.recommendBadges=key;
      let box=row.card.querySelector('.wired-recommend-badges');
      if(!labels.length){box?.remove();return}
      if(!box){box=document.createElement('div');box.className='wired-recommend-badges';row.card.prepend(box);}
      box.innerHTML=labels.map(label=>'<span>'+label+'</span>').join('');
    });
  }
  function visitHandoff(ctx){
    if(!ctx?.product_name){alert('먼저 상품을 선택해 주세요.');return;}
    // Store only product/quote details on this device. Never store name or phone.
    const selection={
      category:String(ctx.category||'').slice(0,40),
      product_id:String(ctx.product_id||'').slice(0,120),
      product_name:String(ctx.product_name||'').slice(0,150),
      provider:String(ctx.provider||'').slice(0,100),
      detail:String(ctx.detail||'').slice(0,550),
      monthly:Number.isFinite(Number(ctx.monthly))&&ctx.monthly!=null?Number(ctx.monthly):null
    };
    const destination=new URL('/visit.html?src=rates',location.origin);
    const returnURL=ctx.visitReturn||buildConditionShareUrl(selection.category,false);
    if(returnURL)selection.return_url=returnURL;
    selection.restore_history=Boolean(ctx.visitRestoreHistory);
    const handoffId=globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2);
    selection.handoff_id=handoffId;
    try{
      sessionStorage.setItem('wb_visit_selection_v1',JSON.stringify(selection));
      destination.searchParams.set('selection',handoffId);
    }catch{}
    try{window.woongbiTrackConversion?.('visit_handoff_start',{category:selection.category,product_id:selection.product_id});}catch{}
    location.assign(destination.pathname+destination.search);
  }
  function visitButton(ctx){
    const button=document.createElement('button');button.type='button';
    button.className='store-visit-btn';button.textContent='이 상품 방문 예약';
    button.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      const selected=typeof ctx==='function'?ctx():ctx;
      visitHandoff(selected);
    });
    return button;
  }
  function decorateMobile(){
    const host=$('mobile-form');
    if(host && !host.querySelector('[data-store-mobile-apply]')){
      const button=makeApplyButton('이 조건으로 상담신청');
      button.dataset.storeMobileApply='1';
      button.type='button';
      button.addEventListener('click',()=>{
        const ctx=selectedMobileContext();
        if(!ctx){alert('휴대폰 기종과 요금제를 먼저 선택해 주세요.');return;}
        openApplication(ctx);
      });
      const trust=document.createElement('small');
      trust.className='store-apply-trust';
      trust.textContent='접수만으로 개통·결제되지 않습니다. 실제 가입 조건은 매장에서 확인합니다.';
      host.append(button,visitButton(selectedMobileContext),trust);
    }
    const container=$('purpose-results');
    if(container)container.querySelectorAll('.purpose-card').forEach(card=>{
      if(card.querySelector('[data-store-purpose-apply]'))return;
      const button=makeApplyButton('이 상품 상담신청');
      button.dataset.storePurposeApply='1';button.type='button';
      button.addEventListener('click',event=>{
        event.preventDefault();event.stopPropagation();
        openApplication(purposeMobileContext(card));
      });
      const actions=card.querySelector('.purpose-card-actions')||card;
      actions.append(button,visitButton(()=>purposeMobileContext(card)));
    });
  }

  function decorateInternet(){
    document.querySelectorAll('.wired-compare-card').forEach(card=>{
      if(!card.querySelector('.store-apply-btn')){
        const apply=makeApplyButton('이 상품 가입·설치 상담');
        apply.addEventListener('click',event=>{
          event.preventDefault();event.stopPropagation();
          selectInternetCard(card);
          const ctx=internetCardContext(card);if(ctx)openApplication(ctx);
        });
        card.append(apply,visitButton(()=>internetCardContext(card)));
      }
    });
    enhanceInternetRecommendations();
  }
  function addSelectedApplyButtons(){
    const specs=[
      ['studyphone','.rate-panel[data-panel="studyphone"] .consult-copy-tools',()=>{const id=$('studyphone-plan')?.value;return id?studyphoneContext(id):null;}],
      ['mvno','.rate-panel[data-panel="mvno"] .consult-copy-tools',selectedMvnoContext],
      ['prepaid','.rate-panel[data-panel="prepaid"] .consult-copy-tools',()=>{const id=$('prepaid-plan')?.value;return id?prepaidContext(id):null;}]
    ];
    specs.forEach(([category,selector,getContext])=>{
      const host=document.querySelector(selector);if(!host||host.querySelector('[data-store-selected-apply="'+category+'"]'))return;
      let button,actionRow=null;
      if(category==='prepaid'){
        // 상담신청 restores the store-application dialog; 방문예약 and 전화상담 sit beside it.
        actionRow=prepaidActionRow('', 'prepaid:'+($('prepaid-plan')?.value||''), ()=>{
          const ctx=getContext();
          if(!ctx){alert('먼저 상품이나 요금제를 선택해 주세요.');return}
          openApplication(ctx);
        });
        actionRow.visit.addEventListener('click',()=>{actionRow.visit.dataset.bookingProductId='prepaid:'+($('prepaid-plan')?.value||'');});
        button=actionRow.consult;
      }else{
        button=makeApplyButton('상담 요청하기');
        button.addEventListener('click',()=>{
          const ctx=getContext();
          if(!ctx){alert('먼저 상품이나 요금제를 선택해 주세요.');return}
          openApplication(ctx);
        });
      }
      button.dataset.storeSelectedApply=category;
      const share=document.createElement('button');share.type='button';share.className='store-share-btn';share.dataset.storeShare=category;share.textContent='같은 조건 공유';
      share.addEventListener('click',()=>shareCondition(category,getContext));
      if(category==='prepaid')host.append(actionRow.row,share);
      else host.append(button,share,visitButton(getContext));
      if(!host.querySelector('.store-apply-trust')){
        const trust=document.createElement('small');trust.className='store-apply-trust';
        trust.textContent=category==='prepaid'
          ?'상담신청·방문예약·전화상담으로 문의하실 수 있습니다. 상담신청만으로 개통되지 않습니다.'
          :'신청만으로 개통·계약 확정 X · 개인정보 암호화 저장 · 매장에서 최종 조건 재확인';
        host.append(trust);
      }
    });
  }
  function decorateAll(){
    decorateMobile();decorateStudyphone();decorateMvno();decorateInternet();addSelectedApplyButtons();renderPrepaidProducts();
  }

  function revealInternetStep(){
    const section=$('store-internet-fields');
    if(current?.category!=='internet'||!section||section.open)return false;
    const name=$('store-application-name')?.value?.trim()||'';
    const phone=digits($('store-application-phone')?.value||'');
    const status=$('store-application-status');
    if(name.length<2){if(status)status.textContent='먼저 성함을 입력해 주세요.';$('store-application-name')?.focus();return true;}
    if(!/^01[016789]\d{7,8}$/.test(phone)){if(status)status.textContent='연락받으실 휴대폰 번호를 확인해 주세요.';$('store-application-phone')?.focus();return true;}
    section.open=true;
    const email=$('store-application-email'),address=$('store-application-address');
    if(email)email.required=true;
    if(address)address.required=true;
    document.querySelectorAll('input[name="store_billing_method"]').forEach(input=>input.required=true);
    const button=$('store-application-submit');
    if(button)button.textContent='정보 확인 후 상담 신청';
    if(status)status.textContent='마지막으로 인터넷 설치정보를 입력해 주세요.';
    section.scrollIntoView({behavior:'smooth',block:'start'});
    return true;
  }
  function quickKakaoConsultation(){
    if(!current)return;
    openQuoteKakao(current,$('store-application-status'));
  }
  function showApplicationFallback(){
    const box=$('store-application-fallback');
    if(box)box.hidden=false;
  }
  async function copyApplicationQuote(){
    const quote=current?.quote_text||'';
    if(!quote)return;
    const status=$('store-application-status');
    try{await navigator.clipboard.writeText(quote);if(status)status.textContent='선택하신 상품 조건만 복사했어요. 카카오톡에 붙여넣어 주세요.';}
    catch{if(status)status.textContent='조건을 복사하지 못했습니다. 카카오톡 상담에서 상품명을 알려주세요.';}
  }

  async function submit(event){
    event.preventDefault();
    const status=$('store-application-status'),button=$('store-application-submit');
    if(!current)return;
    if(revealInternetStep())return;
    if(!policy){status.textContent='개인정보 처리 안내를 불러온 뒤 다시 신청해 주세요.';await loadPolicy();return}
    if(Date.now()-openedAt<600){status.textContent='신청 내용을 확인한 뒤 다시 눌러 주세요.';return}
    if($('store-application-honeypot').value){status.textContent='신청을 처리할 수 없습니다.';return}
    const name=$('store-application-name').value.trim();
    const phone=digits($('store-application-phone').value);
    const inquiry=$('store-application-inquiry').value.trim();
    const isInternet=current.category==='internet';
    const email=isInternet?$('store-application-email').value.trim():'';
    const installAddress=isInternet?$('store-application-address').value.trim():'';
    const billingMethod=isInternet?(document.querySelector('input[name="store_billing_method"]:checked')?.value||''):'';
    if(name.length<2){status.textContent='이름을 확인해 주세요.';return}
    if(!/^01[016789]\d{7,8}$/.test(phone)){status.textContent='연락처를 확인해 주세요.';return}
    if(isInternet&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){status.textContent='이메일주소를 확인해 주세요.';$('store-application-email')?.focus();return}
    if(isInternet&&installAddress.length<5){status.textContent='설치주소를 확인해 주세요.';$('store-application-address')?.focus();return}
    if(isInternet&&!['bank','card'].includes(billingMethod)){status.textContent='자동이체 방식을 선택해 주세요.';return}
    if(hasSensitivePaymentNumber(inquiry)){status.textContent='계좌번호·카드번호는 문의사항에 입력하지 마세요. 실제 결제정보는 통신사 공식 접수 단계에서 확인합니다.';return}
    if(!$('store-application-consent').checked){status.textContent='개인정보 수집·이용 동의가 필요합니다.';return}
    const signature=current.product_id+'|'+phone;
    if(lastSubmit&&lastSubmit.signature===signature&&Date.now()-lastSubmit.at<120000){status.textContent='같은 상품 신청이 이미 접수되었습니다. 잠시 후 매장에서 연락드리겠습니다.';return}

    const payload={
      policy_version:policy.version,processing_consent:true,
      category:current.category,name,phone,
      inquiry,
      email,install_address:installAddress,billing_method:billingMethod,
      internet_carrier:isInternet?(current.provider||''):'',
      product_id:current.product_id,product_name:current.product_name,
      provider:current.provider||'',monthly:current.monthly,gift:current.gift,
      detail:current.detail||'',quote_text:current.quote_text||quoteLines(current),page_url:current.page_url||location.href,
      attribution:acquisitionContext()
    };
    button.disabled=true;status.textContent='신청을 접수하고 있습니다.';
    trackStore('store_apply_submit',current);
    try{
      const response=await fetch(API+'/api/store-application',{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)
      });
      const data=await response.json();
      if(!response.ok||!data.ok)throw Error(data.error||'신청을 접수하지 못했습니다.');
      lastSubmit={signature,at:Date.now()};
      trackStore('store_apply_success',current);
      closeApplication();showSuccess(data.receipt);
    }catch(e){status.textContent=(e.message||'접수 오류가 발생했습니다.')+' 카카오톡이나 전화로도 상담하실 수 있어요.';showApplicationFallback();}
    finally{button.disabled=false}
  }

  function syncCrossSell(){
    const active=document.querySelector('.rate-tab.active')?.dataset.tab||new URLSearchParams(location.search).get('wbtab')||new URLSearchParams(location.search).get('tab')||'mobile';
    const link=$('rate-cross-sell-primary');if(!link)return;
    if(active==='internet'){
      link.href='/rates.html?tab=mobile&src=internet-crosssell';
      link.querySelector('b').textContent='휴대폰 요금도 같이 계산';
      link.querySelector('small').textContent='인터넷과 묶을 휴대폰 요금까지 같이 확인해 보세요.';
      link.querySelector('span').textContent='휴대폰 계산 →';
    }else{
      link.href='/rates.html?tab=internet&src=telecom-crosssell';
      link.querySelector('b').textContent='인터넷·TV 결합 확인';
      link.querySelector('small').textContent='휴대폰과 함께 쓰는 결합조건을 같이 비교해 보세요.';
      link.querySelector('span').textContent='인터넷·TV 확인 →';
    }
  }
  document.addEventListener('click',e=>{if(e.target.closest('.rate-tab'))setTimeout(syncCrossSell,80);});

  // Other site components may hand off a selected product to the same
  // secure, consent-gated form; no PII is put in query strings.
  window.WoongbiStoreApplication={open:openApplication};
  function mobileTotal24(monthly){
    return monthly!=null&&Number.isFinite(monthly)&&$('installment-months')?.value==='24'?monthly*24:null;
  }
  const quoteFallbacks=new WeakMap();
  function clearQuoteFallback(status){
    if(!status)return;
    quoteFallbacks.get(status)?.remove();
    quoteFallbacks.delete(status);
  }
  async function copyQuickQuote(quote){
    try{
      if(!navigator.clipboard?.writeText)return false;
      await navigator.clipboard.writeText(quote);
      return true;
    }catch{return false;}
  }
  function openQuoteKakao(ctx,status){
    trackStore('kakao_click',ctx);
    const quote=quoteLines(ctx,true);
    clearQuoteFallback(status);
    let fallback,area;
    if(status){
      status.textContent='';
      fallback=document.createElement('div');
      fallback.className='quick-quote-manual-copy';
      fallback.hidden=true;
      fallback.style.cssText='width:100%;flex:1 0 100%;margin-top:.4rem;grid-column:1/-1';
      area=document.createElement('textarea');
      area.readOnly=true;
      area.rows=5;
      area.setAttribute('aria-label','직접 복사할 견적 내용');
      area.style.cssText='box-sizing:border-box;width:100%;min-height:6rem;font-size:16px';
      fallback.append(area);
      status.after(fallback);
      quoteFallbacks.set(status,fallback);
    }
    // Invoke copy and open during the original click, before the other tab takes focus.
    const copying=copyQuickQuote(quote);
    window.open('https://pf.kakao.com/_nWwNT/chat','_blank','noopener,noreferrer');
    copying.then(ok=>{
      if(!status||quoteFallbacks.get(status)!==fallback)return;
      if(ok){
        clearQuoteFallback(status);
        status.textContent='견적을 복사했어요. 카카오톡 대화창에 붙여 넣어 주세요.';
      }else{
        area.value=quote;
        fallback.hidden=false;
        status.textContent='자동 복사가 되지 않았어요. 아래 견적을 길게 누르거나 선택해 직접 복사한 뒤 카카오톡에 붙여 넣어 주세요.';
      }
    });
  }
  function currentOnlineMobileContext(){
    const api=window.WoongbiQuoteApi;
    const state=api?.state?.(), status=api?.status?.();
    if(!state?.device_id||!state.plan_id||!status?.ready)return null;
    if(!['device_id','plan_id','join_type','method','months','welfare_type'].every(key=>state[key]===status.state?.[key]))return null;
    const quote=api.getCurrent?.(state.method);
    const amount=quote?.monthly;
    if(quote?.known!==true||amount==null||amount===''||!Number.isFinite(Number(amount))||Number(amount)<0)return null;
    const ctx=selectedMobileContext();
    if(!ctx||ctx.monthly!==Math.round(Number(amount)))return null;
    return {...ctx,onlineQuote:true,detail:'온라인 견적 접수 (매장 추가지원금 미반영) · '+ctx.detail};
  }
  function setupMobileOnlineApplication(){
    const section=$('mobile-online-application'), total=$('monthly-total'), sticky=$('mobile-quote-online-bar');
    if(!section||!total)return;
    const refresh=()=>{
      const ready=Boolean(currentOnlineMobileContext());
      section.hidden=!ready;
      if(sticky)sticky.disabled=!ready;
    };
    const open=()=>{
      const ctx=currentOnlineMobileContext();
      if(ctx)openApplication(ctx);
      else refresh();
    };
    $('mobile-quote-apply')?.addEventListener('click',open);
    sticky?.addEventListener('click',open);
    const fields=['carrier','device-select','plan-select','join-type','discount-method','installment-months','welfare-type'];
    document.addEventListener('change',event=>{if(fields.includes(event.target?.id))refresh();});
    for(const event of ['woongbi:quote-ready','woongbi:quote-unavailable','woongbi:quote-api-loaded','woongbi:quote-recovery-change'])window.addEventListener(event,refresh);
    new MutationObserver(refresh).observe(total,{childList:true,subtree:true,characterData:true});
    refresh();
  }
  function setupDirectQuoteChoices(){
    const mobileFields=new Set(['carrier','device-select','plan-select','join-type','discount-method','installment-months','welfare-type']);
    const internetFields=new Set(['internet-carrier','internet-product','tv-product','tv-count','wired-bundle','mobile-bundle']);
    document.addEventListener('change',event=>{
      const id=event.target?.id;
      const ids=mobileFields.has(id)?['mobile-quick-quote-status']:internetFields.has(id)?['wired-quote-status','internet-quick-quote-status']:[];
      for(const name of ids){
        const node=$(name);
        if(node&&quoteFallbacks.has(node)){clearQuoteFallback(node);node.textContent='';}
      }
    });
    const recoveryStatus=$('mobile-quote-recovery-status');
    window.addEventListener('woongbi:quote-recovery-change',()=>clearQuoteFallback(recoveryStatus));
    $('mobile-quote-fallback-kakao')?.addEventListener('click',()=>{
      if(!window.WoongbiQuoteApi?.canRecover?.())return;
      const model=$('device-select'),plan=$('plan-select');
      if(!model?.value||!plan?.value)return;
      const noMoney=value=>String(value||'').replace(/\s*(?:[·/|–-]\s*)?(?:월\s*)?[0-9,]+\s*원(?:\s*\/\s*월)?/g,'').trim();
      const provider=noMoney(selectedText('carrier')),productName=noMoney(selectedText('device-select'));
      const detail=['가입유형: '+noMoney(selectedText('join-type')),'요금제: '+noMoney(selectedText('plan-select')),'할인방식: '+noMoney(selectedText('discount-method')),'할부: '+noMoney(selectedText('installment-months')),'금액은 상담에서 확인해 주세요.'].join(' · ');
      openQuoteKakao({category:'mobile',product_id:'mobile:'+provider+':'+model.value+':'+plan.value,product_name:productName||'휴대폰',provider,monthly:null,gift:null,detail},recoveryStatus);
    });
    $('internet-quick-kakao')?.addEventListener('click',()=>{
      const ctx=selectedInternetContext(),status=$('wired-quote-status');
      if(!ctx){if(status)status.textContent='상품을 먼저 선택해 주세요.';return;}
      const choiceOnly=ctx.monthly==null;
      const extras=[selectedText('wired-bundle'),selectedText('mobile-bundle')].filter(v=>v&&!/^미적용|^선택해/.test(v)).map(v=>v.replace(/[-+]?\s*[0-9,]+원(?:\s*할인)?/g,'').trim()).filter(Boolean);
      openQuoteKakao(choiceOnly?{...ctx,monthly:null,gift:null,detail:extras.join(' · ')||'금액 조회 전 · 조건만 문의'}:ctx,status);
    });
    for(const kind of ['mobile','internet']){
      const box=$(kind+'-quote-choice');
      const amount=$(kind==='mobile'?'monthly-total':'internet-total');
      if(!box||!amount)continue;
      const update=()=>{
        const value=String(amount.textContent||'').trim();
        const ctx=kind==='mobile'?selectedMobileContext():selectedInternetContext();
        box.hidden=!(ctx&&ctx.product_name&&ctx.monthly!=null&&/^[0-9,]+원$/.test(value));
        const total=kind==='mobile'&&!box.hidden?mobileTotal24(ctx.monthly):null;
        if(kind==='mobile'){
          const term=$('mobile-payment-term'),months=$('installment-months')?.value;
          if(term)term.textContent=ctx&&/^[1-9][0-9]*$/.test(months||'')?months+'개월 분할 납부':'기기값을 나눠 내는 기간';
        }
        const totalNode=kind==='mobile'?$('mobile-total-24'):null;
        if(totalNode){totalNode.hidden=total===null;totalNode.textContent=total===null?'':'24개월 예상 총액 '+total.toLocaleString('ko-KR')+'원 (현재 요금제 유지 가정)';}
      };
      new MutationObserver(update).observe(amount,{childList:true,subtree:true,characterData:true});
      for(const id of (kind==='mobile'?['device-select','plan-select','installment-months']:['internet-carrier','internet-product','tv-product','tv-count'])){
        $(id)?.addEventListener('change',update);
      }
      update();
      box.addEventListener('click',event=>{
        const button=event.target.closest('[data-rate-quote-action]');
        if(!button)return;
        const ctx=kind==='mobile'?selectedMobileContext():selectedInternetContext();
        if(!ctx||ctx.monthly==null||!Number.isFinite(Number(ctx.monthly))){event.preventDefault();alert('상품 조건을 먼저 선택해 주세요.');return;}
        const action=button.dataset.rateQuoteAction;
        if(action==='visit'){event.preventDefault();visitHandoff(ctx);return;}
        if(action==='install'&&kind==='internet'){event.preventDefault();openApplication(ctx);return;}
        // Phone links are already handled by the site's global conversion tracker.
        if(action==='kakao'){
          event.preventDefault();
          openQuoteKakao(ctx,$(kind+'-quick-quote-status'));
        }
      });
    }
  }

  function boot(){
    const form=$('store-application-form');
    form?.addEventListener('submit',submit);
    form?.addEventListener('click',event=>{
      if(!event.target.closest('#store-application-submit'))return;
      if(current?.category==='internet' && !$('store-internet-fields')?.open){
        event.preventDefault();
        revealInternetStep();
      }
    },true);
    $('store-application-fallback-copy')?.addEventListener('click',copyApplicationQuote);
    $('store-application-quick-kakao')?.addEventListener('click',quickKakaoConsultation);
    $('store-internet-fields')?.addEventListener('toggle',()=>{
      if(current?.category!=='internet')return;
      const open=$('store-internet-fields').open;
      const email=$('store-application-email'),address=$('store-application-address');
      if(email)email.required=open;
      if(address)address.required=open;
      document.querySelectorAll('input[name="store_billing_method"]').forEach(input=>input.required=open);
    });
    $('store-application-close')?.addEventListener('click',closeApplication);
    $('store-application-cancel')?.addEventListener('click',closeApplication);
    $('store-application-dialog')?.addEventListener('click',e=>{if(e.target===$('store-application-dialog'))closeApplication();});
    $('store-application-success-confirm')?.addEventListener('click',()=>$('store-application-success')?.close());
    document.querySelectorAll('[data-prepaid-consult-brand]').forEach(button=>button.addEventListener('click',()=>{
      const brand=button.dataset.prepaidConsultBrand;
      const provider=brand==='freet'?'프리티':'이야기모바일';
      openApplication({category:'prepaid',product_id:'prepaid:'+brand+':general-consultation',product_name:provider+' 선불폰 상담신청',provider,monthly:null,gift:null,detail:'희망 통신망·요금제 및 개통 조건은 상담 시 확인'});
    }));
    $('prepaid-provider')?.addEventListener('change',()=>setTimeout(renderPrepaidProducts,0));
    $('prepaid-plan')?.addEventListener('change',()=>setTimeout(renderPrepaidProducts,0));
    $('wired-compare-results')?.addEventListener('click',event=>{
      const detail=event.target.closest('[data-wired-provider]');
      const card=event.target.closest('.wired-compare-card');
      if(detail&&card)selectInternetCard(card);
    });
    // A general phone enquiry can be submitted without selecting a device first.
    $('mobile-start-application')?.addEventListener('click',()=>{
      openApplication({
        category:'mobile',
        product_id:'mobile:general-consultation',
        product_name:'휴대폰 상담신청',
        provider:'',
        monthly:null,
        gift:null,
        detail:'희망 기종·통신사·가입유형은 상담 시 확인'
      });
    });
    setupMobileOnlineApplication();
    ensureInternetSelectionBar();
    setupDirectQuoteChoices();

    const observer=new MutationObserver(()=>queueMicrotask(decorateAll));
    ['studyphone-plan-list','mvno-recommend-list','mvno-plan-picker-list','wired-compare-results','purpose-results'].forEach(id=>{
      const el=$(id);if(el)observer.observe(el,{childList:true,subtree:true});
    });
    loadPolicy();loadSalesSignals();decorateAll();syncCrossSell();
  }
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot,{once:true}):boot();
})();
