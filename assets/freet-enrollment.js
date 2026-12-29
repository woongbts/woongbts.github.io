/* Freet partner signup entry points; public plan data is always source-backed. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const cssEscape = value => (window.CSS && typeof CSS.escape === 'function') ? CSS.escape(String(value)) : String(value).replace(/["\\]/g, '\\$&');
  function waitFor(check, timeout = 8000, interval = 120) {
    return new Promise(resolve => {
      const started = Date.now();
      const tick = () => {
        let value = null; try { value = check(); } catch (_) {}
        if (value) return resolve(value);
        if (Date.now() - started >= timeout) return resolve(null);
        setTimeout(tick, interval);
      };
      tick();
    });
  }
  let revealEyagi = null;
  const prepaidRevealers = [];
  const freet = value => /^FREET(?:SKT|KT|LG)/i.test(String(value || ''));
  const money = value => Number.isFinite(Number(value)) && Number(value) > 0
    ? Number(value).toLocaleString('ko-KR') + '원' : '요금 확인 필요';
  const href = (kind, planId) => '/freet/apply/?type=' + kind +
    (planId ? '&plan=' + encodeURIComponent(String(planId)) : '');
  const networkName = value => value === 'LGU+' ? 'LG U+' : String(value || '');
  const bookingHref = category => window.WoongbiNaverBooking?.href(category) || 'https://booking.naver.com/booking/6/bizes/281910/items/3498000';
  const BOOKING_TEL = 'tel:0513437677';
  const make = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = value;
    return node;
  };

  function updateSelected(kind) {
    const prefix = kind === 'postpaid' ? 'mvno' : 'prepaid';
    const provider = $(prefix + '-provider');
    const plan = $(prefix + '-plan');
    const area = $('freet-' + kind + '-selected');
    const link = $('freet-' + kind + '-selected-link');
    if (!area || !link || !provider) return;
    const providerId = plan?.selectedOptions?.[0]?.dataset?.providerId || provider.value;
    const eyagi = kind === 'postpaid' ? window.WoongbiEyagi?.lookup(plan?.value) : null;
    const eyagiPrepaid=kind==='prepaid'&&/^EYAGIPRE/.test(providerId);
    const visible = freet(providerId) || !!eyagi || eyagiPrepaid;
    const channel = $('mvno-enrollment-channel');
    if (kind === 'postpaid' && channel) channel.textContent = eyagi ? '이야기모바일 · 전국 온라인 개통신청 가능 · 본사 유심 배송 및 셀프개통' : visible
      ? '프리티 요금제 · 온라인 개통신청이 가능합니다. 신청 후 접수 확인과 유심 발송을 안내합니다.'
      : providerId && providerId !== 'all'
        ? '선택하신 통신사 요금제 · 웅비통신 매장 방문 개통이 가능합니다. 방문 전 가입 가능 여부를 문의해 주세요.'
        : '프리티·이야기모바일은 온라인 개통신청 가능 · 그 외 통신사는 매장 방문 개통으로 안내합니다.';
    area.hidden = !visible;
    if (visible) {
      link.href = eyagiPrepaid ? 'https://www.eyagi.co.kr/shop/agent/index.php?agent_code=GHS0251' : eyagi ? window.WoongbiEyagi.href(eyagi.network) : href(kind, plan?.value || '');
      if(kind==='prepaid'){
        link.textContent=eyagiPrepaid?'이야기모바일 선불 가입신청 →':'프리티 선불 가입신청 →';
        const note=area.querySelector('small');if(note)note.textContent=eyagiPrepaid?'제휴 페이지에서 선불 통신망·요금제 선택':'신청서 접수 후 웅비통신 확인 · 유심 발송';
      }
      if(kind==='postpaid'){
        link.textContent=eyagi?'이야기모바일 온라인 가입신청 →':'프리티 후불 개통 신청 →';
        const note=area.querySelector('small');if(note)note.textContent=eyagi?'공식 제휴 페이지에서 요금제 선택 · 본사 유심 배송 및 셀프개통':'신청서 접수 후 웅비통신 확인 · 유심 발송';
      }
    }
  }

  function bindSelected(kind) {
    const prefix = kind === 'postpaid' ? 'mvno' : 'prepaid';
    const provider = $(prefix + '-provider');
    const plan = $(prefix + '-plan');
    if (!provider || !plan) return;
    for (const node of [provider, plan]) node.addEventListener('change', () => {
      updateSelected(kind);
      queueMicrotask(() => updateSelected(kind));
    });
    updateSelected(kind);
    if(kind==='postpaid')window.addEventListener('woongbi:mvno-selection',()=>updateSelected(kind));
    // Existing pricing script hydrates the dropdown asynchronously.
    const observer = new MutationObserver(() => updateSelected(kind));
    observer.observe(provider, {childList: true});
    observer.observe(plan, {childList: true});
  }

  // The November 2026 partner table verifies these selected customer fees.
  // Internal activation/management commissions must never appear on public pages.
  const FEATURED = Object.freeze([
    {id:'FREETKT-202611-7G', fee:19800, tag:'월요금 가볍게',note:'7GB 이후 최대 1Mbps · 기본제공 통화'},
    {id:'FREETKT-202611-15G', fee:25300, tag:'가성비 데이터',note:'15GB 이후 최대 1Mbps · 기본제공 통화'},
    {id:'FREETSKT-2031', fee:29700, tag:'15GB · 3Mbps',note:'통화 100분 · 문자 100건 · 데이터 15GB 이후 최대 3Mbps'},
    {id:'FREETSKT-202611-11G', fee:37290, tag:'데이터 넉넉하게',note:'11GB+매일 2GB 이후 최대 3Mbps'},
    {id:'FREETLG-1425', fee:43890, tag:'대용량 데이터',note:'11GB+매일 2GB 이후 최대 3Mbps'}
  ]);
  function choosePlans(plans) {
    const available = new Map((plans||[]).map(plan => [plan.id,plan]));
    return FEATURED.map(feature => {
      const plan=available.get(feature.id);
      if(!plan || Number(plan.special_monthly_fee??plan.monthly_fee)!==feature.fee
        || plan.source_reviewed_at!=='2026-11-04') return null;
      return {...plan, customerTag:feature.tag, featuredNote:feature.note};
    }).filter(Boolean);
  }

  function pricingNote(plan) {
    const numeric = value => value == null || value === '' ? null : Number(value);
    const current = numeric(plan.special_monthly_fee ?? plan.monthly_fee);
    const regular = numeric(plan.regular_monthly_fee);
    const duration = numeric(plan.promotion_months ?? plan.promo_months ?? plan.discount_months);
    const valid = value => Number.isFinite(value) && value >= 0;
    const format = value => value.toLocaleString('ko-KR')+'원';
    const verifiedAfter=numeric(plan.post_promo_monthly_fee ?? plan.post_promotion_monthly_fee ?? plan.after_promotion_monthly_fee);
    const knownDuration=Number.isInteger(duration) && duration>0;
    const parts=[knownDuration?'첫 '+duration+'개월 할인':'할인 기간 상담 확인',
      valid(verifiedAfter)?'할인 종료 후 월 '+format(verifiedAfter):'할인 종료 후 요금 상담 확인'];
    if(valid(regular) && regular!==current && regular!==verifiedAfter)parts.push('등록 정상가 월 '+format(regular)+' (참고)');
    if(valid(current) && knownDuration && (duration>=12||valid(verifiedAfter))){
      const discounted=Math.min(duration,12);
      parts.push('첫 12개월 '+format(current*discounted+(verifiedAfter??0)*(12-discounted))+' (유심비 별도)');
    }
    return parts.join(' · ');
  }

  async function showPostpaid() {
    const list = $('freet-postpaid-list');
    if (!list) return;
    try {
      const api = window.WoongbiMvnoApi;
      if (!api || typeof api.loadCatalog !== 'function') throw Error('catalog API unavailable');
      const data = await api.loadCatalog();
      const plans = Array.isArray(data.plans) ? data.plans : [];
      const picked = choosePlans(plans);
      if (!picked.length) throw Error('No Freet postpaid plans found in verified catalog');
      list.replaceChildren();
      for (const plan of picked) {
        const card=make('article','freet-plan-card freet-readable-card');
        card.dataset.network=plan.network||'';
        card.dataset.planId=plan.id||'';
        card.dataset.providerId=plan.provider_id||'';
        const top=make('div','freet-readable-top');
        top.append(make('span','freet-readable-network',networkName(plan.network)+'망'),make('span','freet-readable-tag',plan.customerTag));
        const name=make('h4','freet-plan-name',plan.name||'프리티 후불 요금제');
        const dataLabel=make('strong','freet-readable-data',window.WoongbiMvnoDisplay.dataTerms(plan).base);
        const specs=make('div','freet-readable-specs');
        specs.append(make('span','','통화 '+(plan.voice||'확인 필요')),make('span','','문자 '+(plan.sms||'확인 필요')));
        const price=make('div','freet-readable-price');
        price.append(make('span','','월 기본료'),make('strong','freet-plan-price',money(plan.special_monthly_fee??plan.monthly_fee)));
        const actions=make('div','freet-readable-actions');
        const apply=make('a','freet-apply-link','가입신청 →');apply.href=href('postpaid',plan.id);
        actions.append(apply);
        // Preserve any verified material price changes without an expandable menu.
        const duration=Number(plan.promotion_months??plan.promo_months??plan.discount_months);
        const after=plan.post_promo_monthly_fee??plan.post_promotion_monthly_fee??plan.after_promotion_monthly_fee;
        const terms=[];
        if(Number.isInteger(duration)&&duration>0)terms.push('첫 '+duration+'개월 할인');
        if(after!=null&&after!==''&&Number.isFinite(Number(after))&&Number(after)>=0)terms.push('할인 종료 후 월 '+Number(after).toLocaleString('ko-KR')+'원');
        card.append(top,name,dataLabel,...(window.WoongbiMvnoDisplay.qosLabel(plan)?[make('p','mvno-qos-line',window.WoongbiMvnoDisplay.qosLabel(plan))]:[]),specs,price);
        if(terms.length)card.append(make('p','freet-visible-price-terms',terms.join(' · ')));
        card.append(actions);list.append(card);
      }
    } catch (err) {
      list.replaceChildren(make('p','freet-load-error',
        '11월 추천요금제 가격을 아직 확인하지 못했어요. 전체 요금제에서 프리티를 선택하거나 개통 신청 후 최신 요금을 확인해 주세요.'));
      console.warn('Freet highlighted postpaid data unavailable:',err?.message);
    }
  }


  // Other postpaid MVNOs use the same public catalogue as the full calculator.
  // This is a compact discovery view, not a separate set of published prices.
  const shareParams = new URLSearchParams(location.search);
  const sharedOther = shareParams.get('tab') === 'mvno' && shareParams.has('otherPlan') && shareParams.has('otherProvider')
    ? {id:shareParams.get('otherPlan'),provider:shareParams.get('otherProvider')} : null;
  const otherState = {
    plans:[], providers:[], usage:'all', price:'all', provider:'all', network:'all',
    shown:6, sort:'recommend', search:'', ready:false, pending:null, recommendedIds:new Set(), shared:sharedOther
  };
  const otherFee = plan => {
    const fee = Number(plan?.special_monthly_fee ?? plan?.monthly_fee);
    return Number.isFinite(fee) && fee > 0 ? fee : null;
  };
  const otherGb = plan => {
    const label = String(plan?.data || '');
    const gb = label.match(/(\d+(?:\.\d+)?)\s*GB/i);
    if (gb) return Number(gb[1]);
    const mb = label.match(/(\d+(?:\.\d+)?)\s*MB/i);
    return mb ? Number(mb[1]) / 1024 : null;
  };
  function clearOtherShare() {
    if (!otherState.shared) return;
    otherState.shared = null;
    const url = new URL(location.href);
    url.searchParams.delete('otherPlan'); url.searchParams.delete('otherProvider');
    history.replaceState(history.state,'',url);
  }
  function otherPlanShareUrl(plan) {
    const url = new URL('/rates.html',location.origin);
    url.searchParams.set('tab','mvno');
    url.searchParams.set('otherPlan',String(plan.id));
    url.searchParams.set('otherProvider',String(plan.provider_id));
    url.hash = 'mvno-other-feature';
    return url.href;
  }
  function addOtherShare(card, plan) {
    const button = make('button','mvno-other-plan-share','링크 복사');
    button.type = 'button';
    button.setAttribute('aria-label',(plan.name || '요금제')+' 링크 복사');
    const status = make('small','mvno-other-share-status');
    status.setAttribute('role','status'); status.hidden = true;
    const manual = make('input','mvno-other-share-url');
    manual.type='text'; manual.readOnly=true; manual.hidden=true;
    manual.setAttribute('aria-label','공유할 요금제 링크');
    manual.value=otherPlanShareUrl(plan);
    button.addEventListener('click',async()=>{
      let copied=false;
      try {
        if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(manual.value);copied=true;}
      } catch (_) {}
      if(!copied){
        manual.hidden=false;
        manual.focus();manual.select();
        try { copied=document.execCommand('copy'); } catch (_) {}
      }
      status.hidden=false;
      manual.hidden=copied;
      status.textContent=copied?'링크가 복사됐어요. 카카오톡·문자에 붙여넣으세요.':'아래 링크를 선택해 직접 복사해 주세요.';
      if(copied)button.focus({preventScroll:true});
    });
    card.append(button,status,manual);
  }
  function filteredOtherPlans() {
    return otherState.plans.filter(plan => {
      if (otherState.shared) return String(plan.id) === otherState.shared.id && String(plan.provider_id) === otherState.shared.provider;
      if (otherState.provider !== 'all' && plan.provider_id !== otherState.provider) return false;
      if (otherState.network !== 'all' && plan.network !== otherState.network) return false;
      if(otherState.search){
        const provider=otherState.providers.find(p=>p.id===plan.provider_id);
        const hay=[provider?.name,plan.name,networkName(plan.network),plan.data,plan.voice,plan.sms].join(' ').toLowerCase().replace(/\s+/g,'');
        if(!hay.includes(otherState.search.toLowerCase().replace(/\s+/g,'')))return false;
      }
      const fee = otherFee(plan);
      if (otherState.price === 'under10' && !(fee !== null && fee < 10000)) return false;
      return window.WoongbiMvnoDisplay.matchesDataBucket(plan,otherState.usage);
    });
  }
  function diverseOtherPlans(plans) {
    // Rotate carriers first, then their next-lowest prices, rather than showing
    // five offers from one carrier simply because its prices sort first.
    const groups = new Map();
    for (const plan of plans) {
      if (!groups.has(plan.provider_id)) groups.set(plan.provider_id,[]);
      groups.get(plan.provider_id).push(plan);
    }
    const byPrice = (a,b) => (Number(otherState.recommendedIds.has(String(b.id))) - Number(otherState.recommendedIds.has(String(a.id)))) ||
      (otherFee(a) ?? Infinity) - (otherFee(b) ?? Infinity) ||
      String(a.name || '').localeCompare(String(b.name || ''),'ko');
    for (const group of groups.values()) group.sort(byPrice);
    const sorted = [...groups.keys()].sort((a,b) => {
      const af = otherFee(groups.get(a)[0]) ?? Infinity;
      const bf = otherFee(groups.get(b)[0]) ?? Infinity;
      const ar = Number(otherState.recommendedIds.has(String(groups.get(a)[0].id)));
      const br = Number(otherState.recommendedIds.has(String(groups.get(b)[0].id)));
      return br - ar || af - bf || String(a).localeCompare(String(b),'ko');
    });
    const result = [];
    while (sorted.some(id => groups.get(id).length)) {
      for (const id of sorted) {
        if (groups.get(id).length) result.push(groups.get(id).shift());
      }
    }
    return result;
  }
  function renderOtherPlans() {
    const list = $('mvno-other-results');
    const counter = $('mvno-other-count');
    const more = $('mvno-other-more');
    if (!list || !counter || !more || !otherState.ready) return;
    const providerNames = new Map(otherState.providers.map(provider => [provider.id,provider.name]));
    const matching=filteredOtherPlans();
    const filtered=otherState.sort==='data-fit'?matching.sort((a,b)=>(window.WoongbiMvnoDisplay.dataAllowance(a).gb??Infinity)-(window.WoongbiMvnoDisplay.dataAllowance(b).gb??Infinity)||(otherFee(a)??Infinity)-(otherFee(b)??Infinity)):otherState.sort==='price'?matching.sort((a,b)=>(otherFee(a)??Infinity)-(otherFee(b)??Infinity)):otherState.sort==='data'?matching.sort((a,b)=>(otherGb(b)??-1)-(otherGb(a)??-1)||(otherFee(a)??Infinity)-(otherFee(b)??Infinity)):diverseOtherPlans(matching);
    const count = filtered.length;
    const providerCount = new Set(filtered.map(plan => plan.provider_id)).size;
    counter.textContent = count ?
      providerCount.toLocaleString('ko-KR') + '개 통신사 · ' + count.toLocaleString('ko-KR') + '개 요금제 중 ' +
      Math.min(count,otherState.shown).toLocaleString('ko-KR') + '개 표시' :
      '현재 선택 조건에 맞는 요금제가 없습니다. 다른 조건을 선택해 주세요.';
    if(otherState.shared)counter.textContent=count?'공유받은 요금제 · 현재 등록 조건':'공유받은 요금제를 찾을 수 없습니다. 가격·상품 변경 가능성이 있어 다른 요금제를 대신 표시하지 않습니다. 초기화를 눌러 전체 요금제를 확인하세요.';
    list.replaceChildren();
    for (const plan of filtered.slice(0,otherState.shown)) {
      const card=make('article','mvno-other-card other-readable-card');card.dataset.network=plan.network||'';card.dataset.planId=plan.id||'';card.dataset.providerId=plan.provider_id||'';
      const providerName=providerNames.get(plan.provider_id)||String(plan.provider_id||'등록 통신사');
      const top=make('div','other-readable-top');
      top.append(make('span','other-readable-provider',providerName+(plan.network?' · '+networkName(plan.network)+'망':'')));
      if(otherState.recommendedIds.has(String(plan.id)))top.append(make('span','other-readable-recommended','웅비통신 추천'));
      const name=make('h4','other-readable-name',plan.name||'요금제');
      const data=make('strong','other-readable-data',window.WoongbiMvnoDisplay.dataTerms(plan).base);
      const specs=make('div','other-readable-specs');
      specs.append(make('span','','통화 '+(plan.voice||'확인 필요')),make('span','','문자 '+(plan.sms||'확인 필요')));
      const price=make('div','other-readable-price');
      price.append(make('span','','월 기본료'),make('strong','',otherFee(plan)===null?'요금 확인 필요':money(otherFee(plan))));
      const terms=[];
      const duration=Number(plan.promotion_months??plan.promo_months??plan.discount_months);
      const after=plan.post_promo_monthly_fee??plan.post_promotion_monthly_fee??plan.after_promotion_monthly_fee;
      if(Number(plan.contract_months)>0)terms.push(Number(plan.contract_months)+'개월 약정');
      if(Number.isInteger(duration)&&duration>0)terms.push('첫 '+duration+'개월 할인');
      if(after!=null&&after!==''&&Number.isFinite(Number(after))&&Number(after)>=0)terms.push('할인 종료 후 월 '+Number(after).toLocaleString('ko-KR')+'원');
      else if(Number(plan.regular_monthly_fee)>otherFee(plan)&&otherFee(plan)!==null)terms.push('할인 기간·종료 후 요금 확인 필요');
      card.append(top,name,data,...(window.WoongbiMvnoDisplay.qosLabel(plan)?[make('p','mvno-qos-line',window.WoongbiMvnoDisplay.qosLabel(plan))]:[]),specs,price);
      if(terms.length)card.append(make('p','other-readable-note',terms.join(' · ')));
      if(plan.customer_note)card.append(make('p','other-readable-note',String(plan.customer_note)));
      // Three actions: 상담신청 (existing store application dialog), 방문예약 (Naver Booking), 전화상담.
      const actions = make('div','mvno-other-plan-actions');
      const apply = make('button','mvno-other-plan-apply','상담신청');
      apply.type = 'button';
      apply.setAttribute('aria-label',(plan.name || '요금제') + ' 상담신청');
      apply.addEventListener('click', () => {
        const open = window.WoongbiStoreApplication?.open;
        if (typeof open !== 'function') { window.location.href = 'tel:0513437677'; return; }
        open({
          category: 'mvno',
          product_id: 'mvno:' + String(plan.provider_id) + ':' + String(plan.id),
          product_name: plan.name || '알뜰폰 요금제',
          provider: providerName,
          monthly: otherFee(plan),
          gift: null,
          detail: [
            plan.network ? networkName(plan.network) + '망' : '',
            plan.data ? '데이터 ' + String(plan.data) : '',
            window.WoongbiMvnoDisplay.qosLabel(plan),
            plan.voice ? '통화 ' + String(plan.voice) : '',
            plan.sms ? '문자 ' + String(plan.sms) : ''
          ].filter(Boolean).join(' · ')
        });
      });
      const visit = make('a','mvno-other-plan-visit','방문예약');
      visit.href = bookingHref('postpaid');
      visit.target = '_blank';
      visit.rel = 'noopener noreferrer';
      visit.dataset.bookingCategory = 'mvno';
      visit.dataset.bookingProductId = 'mvno:' + String(plan.provider_id) + ':' + String(plan.id);
      visit.setAttribute('aria-label',(plan.name || '요금제') + ' 방문예약');
      const action = make('a','mvno-other-plan-consult','전화상담');
      action.href = BOOKING_TEL;
      action.setAttribute('aria-label',(plan.name || '요금제') + ' 전화상담');
      if(plan.eyagi_online && window.WoongbiEyagi){
        const online=make('a','freet-apply-link','온라인 가입신청 →');online.href=window.WoongbiEyagi.href(plan.network);actions.append(online);
      }else actions.append(apply,visit,action);
      card.append(actions);
      addOtherShare(card,plan);
      list.append(card);
    }
    more.hidden = count <= otherState.shown;
    if (!more.hidden) more.textContent = '다른 요금제 더 보기 (' + (count - otherState.shown).toLocaleString('ko-KR') + '개 남음)';
  }
  async function loadOtherPlans() {
    if (otherState.ready || otherState.pending) return otherState.pending;
    const counter = $('mvno-other-count');
    if (counter) counter.textContent = '통신사와 요금제를 확인하고 있습니다.';
    otherState.pending = (async () => {
      try {
        const api = window.WoongbiMvnoApi;
        if (!api || typeof api.loadCatalog !== 'function') throw Error('catalog API unavailable');
        const data = await api.loadCatalog();
        const providers = Array.isArray(data.providers) ? data.providers : [];
        const map = new Map(providers.map(p => [p.id,p]));
        const plans = Array.isArray(data.plans) ? data.plans : [];
        otherState.providers = providers;
        const curated = data.recommendations && typeof data.recommendations === 'object' ? data.recommendations : {};
        otherState.recommendedIds = new Set(Object.values(curated).flatMap(group => Array.isArray(group) ? group : [])
          .map(item => item?.plan?.id ?? item?.id ?? (typeof item === 'string' ? item : null))
          .filter(Boolean).map(String));
        otherState.plans = plans.filter(plan => {
          if (!plan?.id || !plan.provider_id || freet(plan.provider_id) || plan.eyagi_online) return false;
          const provider = map.get(plan.provider_id);
          return !/프리티|프리텔레콤/i.test(String(provider?.name || ''));
        });
        const picker = $('mvno-other-provider');
        if (picker) {
          for (const id of new Set(otherState.plans.map(plan => plan.provider_id))) {
            const option = document.createElement('option');
            option.value = id;
            option.textContent = map.get(id)?.name || id;
            picker.append(option);
          }
        }
        otherState.ready = true;
        if(otherState.shared){
          const plan=otherState.plans.find(item=>String(item.id)===otherState.shared.id&&String(item.provider_id)===otherState.shared.provider);
          if(plan){otherState.provider=plan.provider_id;if(picker)picker.value=plan.provider_id;}
        }
        renderOtherPlans();
        if(otherState.shared)requestAnimationFrame(()=>{
          const target=$('mvno-other-results')?.querySelector('.mvno-other-card')||counter;
          target?.scrollIntoView({behavior:'auto',block:'start'});
        });
      } catch (err) {
        if (counter) counter.textContent = '요금제 데이터를 현재 불러오지 못했습니다. 아래 상세 검색이나 전화 상담을 이용해 주세요.';
        console.warn('Other MVNO menu unavailable:',err?.message);
      } finally {
        otherState.pending = null;
      }
    })();
    return otherState.pending;
  }
  function initOtherPlans() {
    const disclosure = $('mvno-other-disclosure');
    if (!disclosure) return;
    disclosure.addEventListener('toggle',() => {
      if (disclosure.open) loadOtherPlans();
    });
    if (location.hash === '#mvno-other-feature' || otherState.shared) disclosure.open = true;
    if (disclosure.open) loadOtherPlans();
    document.querySelectorAll('[data-mvno-other-usage]').forEach(button => {
      button.addEventListener('click',() => {
        clearOtherShare();
        otherState.usage = button.dataset.mvnoOtherUsage;
        if(otherState.usage!=='all')otherState.sort='data-fit';
        else if(otherState.sort==='data-fit')otherState.sort='recommend';
        if($('mvno-other-sort'))$('mvno-other-sort').value=otherState.sort;
        otherState.shown = 6;
        document.querySelectorAll('[data-mvno-other-usage]').forEach(item => {
          const selected = item === button;
          item.classList.toggle('active',selected);
          item.setAttribute('aria-pressed',String(selected));
        });
        renderOtherPlans();
      });
    });
    document.querySelectorAll('[data-mvno-other-price]').forEach(button=>{
      button.addEventListener('click',()=>{
        clearOtherShare();
        otherState.price=button.dataset.mvnoOtherPrice;
        otherState.shown=6;
        document.querySelectorAll('[data-mvno-other-price]').forEach(item=>{
          const active=item===button;item.classList.toggle('active',active);item.setAttribute('aria-pressed',String(active));
        });
        renderOtherPlans();
      });
    });
    $('mvno-other-provider')?.addEventListener('change',event => {
      clearOtherShare();
      otherState.provider = event.target.value;
      otherState.shown = 6;
      renderOtherPlans();
    });
    $('mvno-other-network')?.addEventListener('change',event => {
      clearOtherShare();
      otherState.network = event.target.value;
      otherState.shown = 6;
      renderOtherPlans();
    });
    $('mvno-other-sort')?.addEventListener('change',event=>{clearOtherShare();otherState.sort=event.target.value;otherState.shown=6;renderOtherPlans();});
    $('mvno-other-search')?.addEventListener('input',event=>{clearOtherShare();otherState.search=event.target.value.trim();otherState.shown=6;renderOtherPlans();});
    $('mvno-other-reset')?.addEventListener('click',()=>{
      clearOtherShare();
      Object.assign(otherState,{usage:'all',price:'all',provider:'all',network:'all',sort:'recommend',search:'',shown:6});
      for(const [id,value] of [['mvno-other-provider','all'],['mvno-other-network','all'],['mvno-other-sort','recommend'],['mvno-other-search','']]){const el=$(id);if(el)el.value=value;}
      document.querySelectorAll('[data-mvno-other-usage],[data-mvno-other-price]').forEach(b=>{const active=(b.dataset.mvnoOtherUsage||b.dataset.mvnoOtherPrice)==='all';b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
      renderOtherPlans();
    });
    $('mvno-other-more')?.addEventListener('click',() => {
      otherState.shown += 6;
      renderOtherPlans();
    });
    $('mvno-other-full')?.addEventListener('click',() => {
      clearOtherShare();
      document.querySelector('[data-mvno-mode="all"]')?.click();
      requestAnimationFrame(() => $('mvno-all-grid')?.scrollIntoView({behavior:'auto',block:'start'}));
    });
  }

  function attachPrepaidButtons() {
    const list = $('prepaid-recommend-list');
    if (!list) return;
    for (const btn of list.querySelectorAll('button[data-prepaid-recommend]')) {
      const card = btn.closest('.prepaid-recommend-card');
      if (!card || card.querySelector('.freet-apply-link')) continue;
      const apply = make('a','freet-apply-link','프리티 선불 개통 신청 →');
      apply.href = href('prepaid',btn.dataset.prepaidRecommend);
      card.append(apply);
    }
  }

  function initEyagi(){
    const host=$('eyagi-postpaid-list'),api=window.WoongbiEyagi;if(!host||!api)return;
    let network='all',shown=6;
    const more=$('eyagi-more'),sort=$('eyagi-sort');
    const gb=p=>Number(String(p.data||'').match(/(\d+(?:\.\d+)?)\s*GB/i)?.[1]||0);
    const render=()=>{
      host.replaceChildren();
      const rows=api.plans.filter(p=>network==='all'||p.network===network);
      if(sort?.value==='price')rows.sort((a,b)=>a.monthly_fee-b.monthly_fee);
      if(sort?.value==='data')rows.sort((a,b)=>gb(b)-gb(a)||a.monthly_fee-b.monthly_fee);
      const status=$('eyagi-postpaid-count');if(status)status.textContent=rows.length+'개 요금제 · '+Math.min(shown,rows.length)+'개 표시';
      if(more){more.hidden=shown>=rows.length;more.textContent='요금제 더 보기 ('+Math.max(0,rows.length-shown)+'개 남음)';}
      for(const p of rows.slice(0,shown)){
        const card=make('article','eyagi-plan-card');card.dataset.network=p.network;card.dataset.planId=p.id||'';card.dataset.providerId=p.provider_id||'';
        const top=make('div','eyagi-card-top');
        top.append(make('span','eyagi-network',networkName(p.network)+'망'),make('span','eyagi-online-label','온라인 개통 가능'));
        const name=make('h4','eyagi-name',p.name);
        const data=make('strong','eyagi-data',window.WoongbiMvnoDisplay.dataTerms(p).base);
        const specs=make('div','eyagi-specs');
        specs.append(make('span','','통화 '+p.voice),make('span','','문자 '+p.sms));
        const price=make('div','eyagi-price');
        price.append(make('span','','월 기본료'),make('strong','',money(p.monthly_fee)));
        const actions=make('div','eyagi-card-actions');
        const apply=make('a','freet-apply-link','가입신청 →');apply.href=api.href(p.network);
        actions.append(apply);
        card.append(top,name,data,...(window.WoongbiMvnoDisplay.qosLabel(p)?[make('p','mvno-qos-line',window.WoongbiMvnoDisplay.qosLabel(p))]:[]),specs,price,actions);host.append(card);
      }
    };
    revealEyagi=planId=>{
      const target=api.plans.find(item=>String(item.id)===String(planId));
      if(!target)return null;
      network=target.network||'all';
      if(sort)sort.value='source';
      document.querySelectorAll('[data-eyagi-network]').forEach(b=>{const active=b.dataset.eyagiNetwork===network;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
      const rows=api.plans.filter(item=>network==='all'||item.network===network);
      const index=rows.findIndex(item=>String(item.id)===String(planId));
      if(index<0)return null;
      if(shown<=index)shown=index+1;
      render();
      const disclosure=$('eyagi-postpaid-disclosure');if(disclosure)disclosure.open=true;
      return host.querySelector('.eyagi-plan-card[data-plan-id="'+cssEscape(planId)+'"]');
    };
    document.querySelectorAll('[data-eyagi-network]').forEach(btn=>btn.addEventListener('click',()=>{
      network=btn.dataset.eyagiNetwork;shown=6;
      document.querySelectorAll('[data-eyagi-network]').forEach(b=>{b.classList.toggle('active',b===btn);b.setAttribute('aria-pressed',String(b===btn));});render();
    }));
    sort?.addEventListener('change',()=>{shown=6;render();});
    more?.addEventListener('click',()=>{shown+=6;render();});
    if(location.hash==='#eyagi-postpaid-feature')$('eyagi-postpaid-disclosure').open=true;
    render();
  }
  function initPrepaidPartners(){
    const root=$('prepaid-partners');if(!root)return;
    fetch('/data/prepaid.json?v=20261208-partners1').then(r=>{if(!r.ok)throw Error('catalog');return r.json()}).then(data=>{
      for(const brand of ['freet','eyagi']){
        const section=$('prepaid-'+brand+'-feature'),host=$('prepaid-'+brand+'-list');if(!section||!host)continue;
        const plans=data.plans.filter(p=>p.online_partner===brand&&p.prepaid_kind==='fixed');
        let network='all',shown=6;
        const sort=section.querySelector('select'),more=section.querySelector('[data-prepaid-more]'),status=section.querySelector('[data-prepaid-count]');
        function render(){
          const rows=plans.filter(p=>network==='all'||p.network===network);
          if(sort?.value==='price')rows.sort((a,b)=>a.monthly_fee-b.monthly_fee);
          host.replaceChildren();status.textContent=rows.length+'개 요금제 · '+Math.min(shown,rows.length)+'개 표시';
          more.hidden=shown>=rows.length;more.textContent='요금제 더 보기 ('+Math.max(0,rows.length-shown)+'개 남음)';
          for(const p of rows.slice(0,shown)){
            const card=make('article','prepaid-online-card');card.dataset.network=p.network;card.dataset.planId=p.id||'';card.dataset.providerId=p.provider_id||'';
            const top=make('div','prepaid-online-top');
            top.append(make('span','prepaid-online-network',networkName(p.network)+'망'),make('span','prepaid-online-type','정액형 · 30일'));
            const name=make('h4','prepaid-online-name',p.name);
            const data=make('strong','prepaid-online-data',window.WoongbiMvnoDisplay.dataTerms(p).base);
            const specs=make('div','prepaid-online-specs');
            specs.append(make('span','','통화 '+p.voice),make('span','','문자 '+p.sms));
            const price=make('div','prepaid-online-price');price.append(make('span','','30일 기본료'),make('strong','',money(p.monthly_fee)));
            card.append(top,name,data,...(window.WoongbiMvnoDisplay.qosLabel(p)?[make('p','mvno-qos-line',window.WoongbiMvnoDisplay.qosLabel(p))]:[]),specs,price);
            if(p.daily_fee)card.append(make('p','prepaid-online-note','일 '+money(p.daily_fee)+' 차감'));
            if(p.customer_note)card.append(make('p','prepaid-online-note',p.customer_note));
            const actions=make('div','prepaid-online-actions');
            const apply=make('button','prepaid-online-apply','상담신청');
            apply.type='button';
            apply.setAttribute('aria-label',p.name+' 상담신청');
            apply.addEventListener('click',()=>{
              const open=window.WoongbiStoreApplication?.open;
              if(typeof open!=='function'){alert('상담신청 창을 불러오지 못했습니다. 새로고침 후 다시 이용해 주세요.');return;}
              open({category:'prepaid',product_id:'prepaid:'+p.id,product_name:p.name,provider:(brand==='freet'?'프리티':'이야기모바일')+' '+networkName(p.network)+'망',monthly:p.monthly_fee,gift:null,detail:['30일 기본료','데이터 '+p.data,window.WoongbiMvnoDisplay.qosLabel(p),'통화 '+p.voice,'문자 '+p.sms,p.daily_fee?'일 차감 '+money(p.daily_fee):'',p.customer_note||''].filter(Boolean).join(' · ')});
            });
            const visit=make('a','prepaid-online-visit','방문예약');
            visit.href=bookingHref('prepaid');
            visit.target='_blank';
            visit.rel='noopener noreferrer';
            visit.dataset.bookingCategory='prepaid';
            visit.dataset.bookingProductId='prepaid:'+p.id;
            visit.setAttribute('aria-label',p.name+' 방문예약');
            const phone=make('a','prepaid-online-phone','전화상담');
            phone.href=BOOKING_TEL;
            phone.setAttribute('aria-label',p.name+' 전화상담');
            actions.append(apply,visit,phone);
            card.append(actions);host.append(card);
          }
          if(!rows.length)host.append(make('p','prepaid-online-note','선택한 조건에 해당하는 요금제가 없습니다.'));
        }
        for(const [selector,key] of [['[data-prepaid-network]','network']]){
          section.querySelectorAll(selector).forEach(btn=>btn.addEventListener('click',()=>{
            network=btn.dataset.prepaidNetwork;
            shown=6;section.querySelectorAll(selector).forEach(b=>{b.classList.toggle('active',b===btn);b.setAttribute('aria-pressed',String(b===btn));});render();
          }));
        }
        sort?.addEventListener('change',()=>{shown=6;render();});more.addEventListener('click',()=>{shown+=6;render();});render();
        prepaidRevealers.push({brand,reveal(planId){
          const target=plans.find(item=>String(item.id)===String(planId));
          if(!target)return null;
          network=target.network||'all';
          if(sort)sort.value='source';
          section.querySelectorAll('[data-prepaid-network]').forEach(btn=>{const active=btn.dataset.prepaidNetwork===network;btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',String(active));});
          const rows=plans.filter(item=>network==='all'||item.network===network);
          const index=rows.findIndex(item=>String(item.id)===String(planId));
          if(index<0)return null;
          if(shown<=index)shown=index+1;
          render();
          const details=section.querySelector('details');if(details)details.open=true;
          return host.querySelector('.prepaid-online-card[data-plan-id="'+cssEscape(planId)+'"]');
        }});
      }
    }).catch(()=>{root.querySelectorAll('[data-prepaid-count]').forEach(n=>n.textContent='요금제 정보를 불러오지 못했습니다. 매장에 문의해 주세요.');});
  }
  async function revealMvnoPlan(planId, providerId = '') {
    if (!planId) return null;
    const provider = String(providerId || '');
    const freetCard = async () => {
      const result = await waitFor(() => {
        const list = $('freet-postpaid-list'); if (!list) return 'missing';
        const card = list.querySelector('.freet-plan-card[data-plan-id="' + cssEscape(planId) + '"]');
        if (card) return card;
        return list.querySelector('.freet-plan-card, .freet-load-error') ? 'notfound' : null;
      }, 7000);
      if (result && result !== 'notfound' && result !== 'missing') {
        const disclosure = $('freet-postpaid-disclosure'); if (disclosure) disclosure.open = true;
        return result;
      }
      return null;
    };
    if (/^EYAGI/i.test(provider)) {
      const reveal = revealEyagi || await waitFor(() => revealEyagi, 2500);
      return reveal ? reveal(planId) : null;
    }
    if (/^FREET/i.test(provider)) return freetCard();
    if (!provider) {
      const eyagiCard = revealEyagi ? revealEyagi(planId) : null;
      if (eyagiCard) return eyagiCard;
      const featured = await freetCard();
      if (featured) return featured;
    }
    return revealOtherPlan(planId);
  }

  async function revealOtherPlan(planId) {
    if (!otherState.ready) await loadOtherPlans();
    if (!otherState.ready) return null;
    clearOtherShare();
    const plan = otherState.plans.find(item => String(item.id) === String(planId));
    if (!plan) return null;
    const set = (id, value) => { const el = $(id); if (el) el.value = value; };
    const pressUsage = value => document.querySelectorAll('[data-mvno-other-usage]').forEach(button => {
      const active = button.dataset.mvnoOtherUsage === value;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    // Narrow the accordion to the clicked provider and plan name so the card is visible.
    otherState.provider = plan.provider_id; otherState.network = 'all'; otherState.usage = 'all'; otherState.price = 'all'; otherState.sort = 'recommend';
    document.querySelectorAll('[data-mvno-other-price]').forEach(b=>{const active=b.dataset.mvnoOtherPrice==='all';b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    otherState.search = String(plan.name || '');
    set('mvno-other-provider', plan.provider_id); set('mvno-other-network', 'all'); set('mvno-other-sort', 'recommend'); set('mvno-other-search', otherState.search);
    pressUsage('all');
    let matching = filteredOtherPlans();
    let index = matching.findIndex(item => String(item.id) === String(planId));
    if (index < 0) {
      otherState.search = ''; set('mvno-other-search', '');
      matching = filteredOtherPlans();
      index = diverseOtherPlans(matching).findIndex(item => String(item.id) === String(planId));
      if (index < 0) return null;
    }
    otherState.shown = Math.max(otherState.shown, matching.length);
    renderOtherPlans();
    const disclosure = $('mvno-other-disclosure'); if (disclosure) disclosure.open = true;
    return $('mvno-other-results')?.querySelector('.mvno-other-card[data-plan-id="' + cssEscape(planId) + '"]') || null;
  }

  async function revealPrepaidPlan(planId) {
    if (!planId) return null;
    const ready = await waitFor(() => prepaidRevealers.length || null, 8000);
    if (!ready) return null;
    for (const revealer of prepaidRevealers) {
      const card = revealer.reveal(planId);
      if (card) return card;
    }
    return null;
  }

  window.WoongbiRateReveal = { mvno: revealMvnoPlan, prepaid: revealPrepaidPlan };

  function init() {
    const grid = $('mvno-all-grid');
    const feature = $('freet-postpaid-feature');
    const otherFeature = $('mvno-other-feature');
    const compact = $('freet-postpaid-compact');
    const disclosure = $('freet-postpaid-disclosure');
    if (disclosure && location.hash === '#freet-postpaid-feature') disclosure.open = true;
    const syncMode = () => {
      const all = grid && !grid.hidden;
      if (feature) feature.hidden = !!all;
      if (otherFeature) otherFeature.hidden = !!all;
      const eyagiFeature=$('eyagi-postpaid-feature');if(eyagiFeature)eyagiFeature.hidden=!!all;
      if (compact) compact.hidden = !all;
    };
    if (grid) new MutationObserver(syncMode).observe(grid,{attributes:true,attributeFilter:['hidden']});
    syncMode();
    // Switching views must not wait for the calculator's catalog requests.
    document.querySelectorAll('[data-mvno-mode]').forEach(button => {
      button.addEventListener('click', () => {
        const all = button.dataset.mvnoMode === 'all';
        if (grid) grid.hidden = !all;
        const recommendations = $('mvno-recommend');
        if (recommendations) recommendations.hidden = all;
        document.querySelectorAll('[data-mvno-mode]').forEach(item => {
          const active = item === button;
          item.classList.toggle('active',active);
          item.setAttribute('aria-selected',String(active));
        });
        syncMode();
      });
    });
    document.querySelector('[data-mvno-mode="all"]')?.addEventListener('click', () => {
      requestAnimationFrame(() => {
        syncMode();
        if (grid && !grid.hidden) {
          grid.setAttribute('tabindex','-1');
          grid.focus({preventScroll:true});
          grid.scrollIntoView({behavior:'auto',block:'start'});
        }
      });
    });
    $('freet-show-recommendations')?.addEventListener('click', () => {
      if (disclosure) disclosure.open = true;
      document.querySelector('[data-mvno-mode="recommend"]')?.click();
      requestAnimationFrame(() => {
        syncMode();
        feature?.setAttribute('tabindex','-1');
        feature?.focus({preventScroll:true});
        feature?.scrollIntoView({behavior:'auto',block:'start'});
      });
    });
    initOtherPlans();
    initEyagi();
    bindSelected('postpaid');
    // Prepaid enrollment is handled through store visits.
    initPrepaidPartners();
    showPostpaid();
    // Legacy prepaid online recommendations are not mounted.
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init,{once:true});
  else init();
})();
