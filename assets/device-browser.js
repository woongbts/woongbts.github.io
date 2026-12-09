(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const won=v=>Number.isFinite(Number(v))?Math.max(0,Math.round(Number(v))).toLocaleString('ko-KR')+'원':'확인 필요';
  const state={catalog:null,plans:[],supports:[],carrier:'SKT',join:'번호이동',brand:'all',sort:'recommended',planId:'',query:'',limit:12};
  const chosenStorage=new Map();
  let cardObserver, pendingQuotes=[], activeQuotes=0;
  function drainCardQuotes(){
    while(activeQuotes<3&&pendingQuotes.length){
      const {node,input}=pendingQuotes.shift();
      if(!node.isConnected)continue;
      activeQuotes++;
      Promise.resolve().then(()=>window.WoongbiQuoteApi?.fetchQuote?.(input)).then(quote=>{
        const value=quote?.monthly;
        node.textContent=quote?.known===true&&value!=null&&value!==''&&Number.isFinite(Number(value))&&Number(value)>=0?won(value):'금액 확인 필요';
      }).catch(()=>{node.textContent='금액 확인 필요';}).finally(()=>{activeQuotes--;drainCardQuotes();});
    }
  }
  function queueCardQuote(card,node,d,planId){
    const input={device_id:d.id,plan_id:planId,join_type:state.join,method:'support',months:24,welfare_type:'none'};
    const request=()=>{pendingQuotes.push({node,input});drainCardQuotes();};
    if(!cardObserver){request();return;}
    card.quoteRequest=request;
    cardObserver.observe(card);
  }
  const normalized=v=>String(v||'').toLowerCase().replace(/[\s_-]+/g,'');
  const familyName=d=>String(d.name||'').replace(/\s+\d+\s*(GB|TB)\s*(?=\(|$)/i,' ').replace(/\(NEW\)/gi,'').replace(/\s+/g,' ').trim();
  const searchable=d=>normalized([d.name,d.model,d.model_code,d.source_name].join(' '));
  function storageInfo(d){
    const name=String(d.name||'').trim();
    const match=name.match(/\s+(\d+)\s*(GB|TB)\s*(?=\(|$)/i);
    if(!match)return null;
    const size=Number(match[1])*(match[2].toUpperCase()==='TB'?1024:1);
    const family=name.replace(match[0],' ').replace(/\s+/g,' ').trim();
    return {size,label:match[1]+match[2].toUpperCase(),key:d.carrier+'|'+String(d.manufacturer||'')+'|'+normalized(family)};
  }
  function groupedRows(rows){
    const groups=new Map();
    for(const row of rows){
      const info=storageInfo(row.d);
      const key=info?.key||row.d.id;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push({...row,info});
    }
    const result=[];
    for(const [key,variants] of groups){
      // Do not merge duplicate same-capacity offers with distinct product IDs.
      if(new Set(variants.map(v=>v.info?.size)).size!==variants.length){for(const v of variants){if((!state.family||normalized(familyName(v.d))===normalized(state.family))&&(!state.query||searchable(v.d).includes(normalized(state.query))))result.push({...v,key:v.d.id,variants:[v]});}continue;}
      const matches=variants.filter(v=>(!state.family||normalized(familyName(v.d))===normalized(state.family))&&(!state.query||searchable(v.d).includes(normalized(state.query))));
      if(!matches.length)continue;
      variants.sort((a,b)=>(a.info?.size||0)-(b.info?.size||0));
      const preferred=chosenStorage.get(key);
      const selected=variants.find(v=>v.d.id===preferred)||matches.find(v=>v.info?.size===256)||matches.slice().sort((a,b)=>(a.info?.size||0)-(b.info?.size||0))[0];
      result.push({...selected,key,variants});
    }
    return result;
  }
  const brandOf=d=>{
    const t=`${d?.name||''} ${d?.manufacturer||''} ${d?.model||''} ${d?.model_code||''}`.toLowerCase();
    if(/아이폰|iphone|apple|애플/.test(t))return'apple';
    if(/갤럭시|galaxy|samsung|삼성/.test(t))return'samsung';
    return'other';
  };
  const visibleDevice=d=>{
    if(window.WoongbiSalePolicy?.available&&!window.WoongbiSalePolicy.available(d))return false;
    const t=`${d?.name||''} ${d?.manufacturer||''} ${d?.model||''} ${d?.model_code||''}`.toLowerCase();
    if(d?.carrier==='LGU+'&&(t.includes('모토로라')||t.includes('motorola')||t.includes('moto ')))return false;
    return true;
  };
  const eligiblePlans=d=>{
    const by=d?.eligible_plan_ids_by_join_type||{};
    const ids=Array.isArray(by[state.join])?by[state.join]:d?.eligible_plan_ids;
    return Array.isArray(ids)?ids:[];
  };
  const supportFor=(d,planId)=>{
    const vals=[];
    for(const row of state.supports){
      if(row?.carrier!==state.carrier)continue;
      if(!Array.isArray(row.device_ids)||!row.device_ids.includes(d.id))continue;
      if(!Array.isArray(row.join_types)||!row.join_types.includes(state.join))continue;
      const amount=Number(row?.amounts?.[planId]);
      if(Number.isFinite(amount))vals.push(amount);
    }
    return vals.length?Math.max(...vals):null;
  };
  const planById=id=>state.plans.find(p=>p.id===id)||null;
  const carrierPlans=()=>{
    const list=state.plans.filter(p=>p.carrier===state.carrier);
    return list.slice().sort((a,b)=>Number(a.monthly_fee||0)-Number(b.monthly_fee||0)||((a.age_limit==='ALL'||!a.age_limit)?-1:1)-((b.age_limit==='ALL'||!b.age_limit)?-1:1)||Number(a.source_order||9999)-Number(b.source_order||9999));
  };
  const closestPlan=(plans,target=55000)=>{
    if(!plans.length)return null;
    return plans.reduce((best,p)=>Math.abs(Number(p.monthly_fee||0)-target)<Math.abs(Number(best.monthly_fee||0)-target)?p:best,plans[0]);
  };
  function fillPlanSelect(preserve=true){
    const select=$('device-browser-plan'); if(!select)return;
    const plans=carrierPlans();
    const before=preserve?state.planId:'';
    select.innerHTML='';
    const automatic=document.createElement("option");automatic.value="";automatic.textContent="기종별 기준 요금제 (자동)";select.append(automatic);
    for(const p of plans){
      const o=document.createElement('option');o.value=p.id;o.textContent=`${p.name} · ${won(p.monthly_fee)}`;select.append(o);
    }
    const valid=plans.some(p=>p.id===before);
    const picked=valid?before:'';
    state.planId=picked;select.value=picked;
  }
  function detailUrl(d,planId){
    const q=new URLSearchParams();
    q.set('tab','mobile');q.set('mode','direct');q.set('c',d.carrier);q.set('j',state.join);q.set('m','support');q.set('d',d.id);q.set('p',planId);q.set('mo','24');
    return '/rates.html?'+q.toString();
  }
  function sortRows(rows){
    return rows.sort((a,b)=>{
      if(state.sort==='effective')return (a.effective??Number.MAX_SAFE_INTEGER)-(b.effective??Number.MAX_SAFE_INTEGER)||Number(a.d.source_order||9999)-Number(b.d.source_order||9999);
      if(state.sort==='support')return (b.support??-1)-(a.support??-1)||Number(a.d.source_order||9999)-Number(b.d.source_order||9999);
      if(state.sort==='price')return Number(a.d.retail_price||0)-Number(b.d.retail_price||0)||Number(a.d.source_order||9999)-Number(b.d.source_order||9999);
      if(state.sort==='latest')return String(b.d.release_date||'').localeCompare(String(a.d.release_date||''))||Number(a.d.source_order||9999)-Number(b.d.source_order||9999);
      return Number(a.d.source_order||9999)-Number(b.d.source_order||9999);
    });
  }

  // Exact model/capacity name matching only; do not guess an unregistered variant.
  const compareKey=d=>String(d.name||'').normalize('NFKC').replace(/\(NEW\)/gi,'').replace(/[\s_-]+/g,'').toLowerCase();
  function compareData(plan,level){
    const raw=String(plan.data||'').replace(/\s+/g,'');
    if(level==='unlimited')return /무제한|unlimited/i.test(raw);
    if(/^(?:매일|일)/.test(raw))return false;
    const m=raw.match(/^(\d+(?:\.\d+)?)(GB|MB|TB)/i);
    if(!m)return false;
    const gb=Number(m[1])*(m[2].toUpperCase()==='MB'?1/1024:m[2].toUpperCase()==='TB'?1024:1);
    return gb>={low:1,mid:10,high:50}[level];
  }
  let compareDevice=null,compareJoin='',compareSeq=0;
  const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;};
  async function runCompare(){
    const target=compareDevice,join=compareJoin,level=$('wb-carrier-data').value,host=$('wb-carrier-results'),seq=++compareSeq;
    if(!target||!host)return;
    host.replaceChildren();
    const jobs=['SKT','KT','LGU+'].map(async carrier=>{
      const card=node('article','','wb-compare-card');host.append(card);card.append(node('h4',carrier==='LGU+'?'LG U+':carrier));
      const candidates=(state.catalog.devices||[]).filter(x=>x.carrier===carrier&&visibleDevice(x)&&compareKey(x)===compareKey(target));
      const device=candidates.find(x=>x.id===target.id)|| (candidates.length===1?candidates[0]:null);
      if(!device){card.append(node('p','동일 기종·용량 확인 필요'));return;}
      if(!Array.isArray(device.installment_months)||!device.installment_months.includes(24)){card.append(node('p','24개월 할부 조건 확인 필요'));return;}
      const ids=device.eligible_plan_ids_by_join_type?.[join]||device.eligible_plan_ids||[];
      const plans=state.plans.filter(p=>p.carrier===carrier&&ids.includes(p.id)&&window.WoongbiPlanEligibility?.allowed?.(p)&&Number.isFinite(Number(p.monthly_fee))&&Number(p.monthly_fee)>0&&compareData(p,level)&&!/태블릿|워치|데이터쉐어|데이터셰어|함께쓰기|포켓파이/i.test(p.name||'')).sort((a,b)=>Number(a.monthly_fee)-Number(b.monthly_fee));
      const plan=plans[0];if(!plan){card.append(node('p','해당 데이터 조건 요금제 확인 필요'));return;}
      card.append(node('p',plan.name+' · 월 기본료 '+won(plan.monthly_fee)),node('p','데이터 '+(plan.data||'확인 필요')));
      const status=node('p','견적 계산 중…');card.append(status);
      try{
        const pair=await window.WoongbiQuoteApi.quotePair({device_id:device.id,plan_id:plan.id,join_type:join,months:24,welfare_type:'none'});
        if(seq!==compareSeq)return;
        status.remove();
        for(const method of ['support','contract']){
          const quote=pair[method],known=quote?.known===true&&quote.monthly!=null&&quote.monthly!==''&&Number.isFinite(Number(quote.monthly))&&Number(quote.monthly)>=0;
          const line=node('p',(method==='support'?'공시지원금':'선택약정')+' · '+(known?'월 '+won(quote.monthly):'금액 확인 필요'),'wb-compare-amount');card.append(line);
          if(known){const link=node('a','이 조건 상세 견적 →');link.href='/rates.html?'+new URLSearchParams({tab:'mobile',mode:'direct',c:carrier,j:join,d:device.id,p:plan.id,m:method,mo:'24',src:'carrier-compare'});card.append(link);}
        }
      }catch{if(seq===compareSeq)status.textContent='견적 확인 필요';}
    });
    await Promise.allSettled(jobs);
    if(seq===compareSeq)window.woongbiTrackConversion?.('mobile_quote_result_view',{category:'carrier-compare',product_id:target.id});
  }
  function openCompare(d){
    compareDevice=d;compareJoin=state.join;
    const panel=$('wb-carrier-compare');if(!panel)return;
    $('wb-carrier-compare-title').textContent=d.name+' · '+compareJoin+' · 24개월';
    $('wb-carrier-data').value=Number(d.retail_price)<=500000?'low':'mid';
    panel.hidden=false;panel.scrollIntoView({behavior:'auto',block:'start'});void runCompare();
    window.woongbiTrackConversion?.('rate_calculator_start',{category:'carrier-compare',product_id:d.id});
  }

  function render(){
    const list=$('device-browser-list'),count=$('device-browser-count'),more=$('device-browser-more'),note=$('device-browser-note');
    if(!list||!state.catalog)return;
    const preset=planById(state.planId);
    const plans=carrierPlans().filter(p=>window.WoongbiPlanEligibility?.allowed?.(p)??(!p.age_limit||p.age_limit==='ALL'));
    let rows=(state.catalog.devices||[])
      .filter(d=>visibleDevice(d)&&d.carrier===state.carrier)
      .filter(d=>state.brand==='all'||brandOf(d)===state.brand)
      .map(d=>{
        const ids=eligiblePlans(d);
        const compatible=plans.filter(p=>ids.includes(p.id));
        const p=preset?(ids.includes(preset.id)?preset:null):
          window.WoongbiPlanEligibility?.budgetPlans?.(d,compatible,state.join)?.[0]||closestPlan(compatible);
        if(!p)return null;
        const support=supportFor(d,p.id);
        return {d,p,support,effective:support==null?null:Math.max(0,Number(d.retail_price||0)-support)};
      }).filter(Boolean);
    rows=groupedRows(rows);
    sortRows(rows);
    const shown=rows.slice(0,state.limit);
    pendingQuotes=[];
    cardObserver?.disconnect();
    if(typeof IntersectionObserver==='function')cardObserver=new IntersectionObserver((entries,observer)=>{
      for(const {target,isIntersecting} of entries)if(isIntersecting){
        observer.unobserve(target);
        if(target.isConnected)target.quoteRequest?.();
      }
    },{rootMargin:'180px 0px'});
    list.innerHTML='';
    for(const row of shown){
      const d=row.d,p=row.p,article=document.createElement('article');article.className='device-browser-card';
      const image=window.woongbiDeviceImage?.(d)||'';
      const visual=document.createElement('div');visual.className='device-browser-image';
      if(image){const img=document.createElement('img');img.src=image;img.alt=d.name||'휴대폰';img.loading='lazy';img.decoding='async';visual.append(img)}
      else{const fallback=document.createElement('span');fallback.textContent=(d.manufacturer||d.carrier||'PHONE').slice(0,8);visual.append(fallback)}
      const carrier=document.createElement('span');carrier.className='device-browser-carrier';carrier.textContent=d.carrier;
      const name=document.createElement('h4');name.textContent=d.name||'휴대폰';
      const model=document.createElement('p');model.className='device-browser-model';model.textContent=[d.model_code,d.release_date?('출시 '+d.release_date):''].filter(Boolean).join(' · ');
      const facts=document.createElement('div');facts.className='device-browser-facts';
      const f1=document.createElement('div');f1.innerHTML='<span>출고가</span><b>'+won(d.retail_price)+'</b>';
      const f2=document.createElement('div');f2.innerHTML='<span>공시지원금</span><b>'+(row.support==null?'매장 확인':('-'+won(row.support)))+'</b>';
      const f3=document.createElement('div');f3.className='device-browser-effective';f3.innerHTML='<span>공시지원 반영가</span><strong>'+(row.effective==null?'매장 확인':won(row.effective))+'</strong>';
      facts.append(f1,f2,f3);
      const monthly=document.createElement('div');monthly.className='device-browser-monthly';
      const caption=document.createElement('span');caption.textContent='예상 월 납부액';
      const amount=document.createElement('strong');amount.textContent='계산 중…';
      const basis=document.createElement('small');basis.textContent='월 기기 할부금 + 월 통신요금';
      monthly.append(caption,amount,basis);
      const costs=document.createElement('details');costs.className='device-browser-costs';
      const costsLabel=document.createElement('summary');costsLabel.textContent='기기값·지원금 상세';
      costs.append(costsLabel,facts);
      const plan=document.createElement('p');plan.className='device-browser-plan';plan.textContent=p?`기준 요금제 · ${p.name} · ${won(p.monthly_fee)}`:'기준 요금제 확인 필요';
      const a=document.createElement('a');a.className='device-browser-calc';a.href=detailUrl(d,p.id);a.textContent='이 기종 월요금 자세히 보기';
      a.addEventListener('click',()=>{try{window.woongbiTrackConversion?.('rate_open',{label:'device-browser',product_id:d.id,category:'mobile'})}catch{}});
      article.append(visual,carrier,name,model);
      if(row.variants.length>1){
        const label=document.createElement('label');label.className='device-storage-label';label.textContent='저장 용량';
        const select=document.createElement('select');select.className='device-storage-select';select.dataset.storageKey=row.key;select.setAttribute('aria-label',name.textContent+' 저장 용량');
        for(const variant of row.variants){
          const option=document.createElement('option');option.value=variant.d.id;option.textContent=variant.info.label;select.append(option);
        }
        select.value=d.id;
        select.addEventListener('change',()=>{chosenStorage.set(row.key,select.value);render();Array.from(list.querySelectorAll('.device-storage-select')).find(el=>el.dataset.storageKey===row.key)?.focus({preventScroll:true});});
        label.append(select);article.append(label);
      }
      const compare=node('button','통신 3사 비교','wb-compare-trigger');compare.type='button';compare.addEventListener('click',()=>openCompare(d));article.append(monthly,plan,a,compare,costs);list.append(article);
      queueCardQuote(article,amount,d,p.id);
    }
    count.textContent=`${rows.length.toLocaleString('ko-KR')}개 기종 · ${preset?preset.name:'기종별 요금제 자동 선택'} 기준`;
    more.hidden=state.limit>=rows.length;
    if(!rows.length){const empty=document.createElement('p');empty.className='device-browser-error';empty.textContent='현재 통신사·가입유형·요금제에 맞는 기종이 없습니다. 다른 조건을 선택하거나 검색어를 지워보세요.';list.append(empty);}
    if(note){
      const sortLabel={recommended:'추천순',effective:'공시지원 반영가 낮은 순',support:'공시지원금 높은 순',price:'출고가 낮은 순',latest:'최신폰 순'}[state.sort]||'추천순';
      note.textContent=`${state.carrier} · ${state.join} · ${sortLabel}. 공시지원금·24개월 할부 기준 예상액입니다. 매장 추가지원금·복지·제휴카드·결합할인은 미반영이에요.`;
    }
  }
  function setBrand(value,button){
    state.brand=value;state.limit=12;
    document.querySelectorAll('[data-device-browser-brand]').forEach(b=>{const active=b===button;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
    render();
  }
  function bind(){
    $('device-browser-carrier')?.addEventListener('change',e=>{state.carrier=e.target.value;state.limit=12;fillPlanSelect(false);render()});
    $('device-browser-join')?.addEventListener('change',e=>{state.join=e.target.value;state.limit=12;render()});
    $('device-browser-plan')?.addEventListener('change',e=>{state.planId=e.target.value;state.limit=12;render()});
    $('device-browser-sort')?.addEventListener('change',e=>{state.sort=e.target.value;state.limit=12;render()});
    $('device-browser-search')?.addEventListener('input',e=>{state.query=e.target.value.trim();state.family='';chosenStorage.clear();state.limit=12;render()});
    document.querySelectorAll('[data-device-browser-brand]').forEach(b=>b.addEventListener('click',()=>setBrand(b.dataset.deviceBrowserBrand,b)));
    $('device-browser-more')?.addEventListener('click',()=>{state.limit+=12;render()});
  }
  async function init(){
    const root=$('device-browser'); if(!root)return;
    const params=new URLSearchParams(location.search);
    const deepLinked=Boolean(params.get('d')&&params.get('p'));
    if(deepLinked){
      const searchNote=$('store-search-quote-note');
      if(searchNote&&params.get('src')==='store-search')searchNote.hidden=false;
      root.hidden=true;
      root.dataset.deeplink='1';
      const reveal=$('device-browser-reveal');
      if(reveal){reveal.hidden=false;reveal.addEventListener('click',()=>{root.hidden=false;reveal.hidden=true;root.scrollIntoView({behavior:'smooth',block:'start'});});}
    }
    root.dataset.state='loading';
    try{
      const [catalog,plans,supports,extra,iphone]=await Promise.all([
        fetch('data/catalog.json?v=20260918-5').then(r=>r.json()),
        fetch('data/plans.json?v=20260922-1').then(r=>r.json()),
        fetch('data/supports.json?v=20260918-4').then(r=>r.json()),
        fetch('data/devices-extra.json?v=20260916-1').then(r=>r.json()).catch(()=>({devices:[]})),
        fetch('data/iphone18.json?v=20260916-1').then(r=>r.json()).catch(()=>({devices:[]}))
      ]);
      const map=new Map();
      [...(catalog.devices||[]),...(extra.devices||[]),...(iphone.devices||[])].forEach(d=>map.set(d.id,d));
      catalog.devices=[...map.values()];
      state.catalog=catalog;state.plans=plans.mobile_plans||catalog.mobile_plans||[];state.supports=supports.support_schedules||[];
      const q=new URLSearchParams(location.search);
      if(['SKT','KT','LGU+'].includes(q.get('c')))state.carrier=q.get('c');
      if(['기기변경','번호이동','신규가입'].includes(q.get('j')))state.join=q.get('j');
      $('device-browser-carrier').value=state.carrier;$('device-browser-join').value=state.join;
      fillPlanSelect(false);
      const qp=q.get('p');if(qp&&state.plans.some(p=>p.id===qp&&p.carrier===state.carrier)){state.planId=qp;$('device-browser-plan').value=qp}
      const search=q.get('q'),targetId=q.get('device'),family=q.get('family');
      const target=catalog.devices.find(d=>d.id===targetId&&d.carrier===state.carrier&&visibleDevice(d));
      if(family||target){
        state.family=target?familyName(target):family;
        state.query='';
        $('device-browser-search').value=state.family;
        if(target){
          const info=storageInfo(target);if(info)chosenStorage.set(info.key,target.id);
          if(state.planId&&!eligiblePlans(target).includes(state.planId)){
            state.planId='';$('device-browser-plan').value='';
          }
        }
      }else if(search){state.query=search;$('device-browser-search').value=search;}
      bind();$('wb-carrier-run')?.addEventListener('click',runCompare);$('wb-carrier-close')?.addEventListener('click',()=>{compareSeq++;$('wb-carrier-compare').hidden=true;});render();root.dataset.state='ready';
      if(q.get('src')==='store-search'&&!deepLinked){
        const advanced=$('mobile-easy-advanced');if(advanced)advanced.open=true;
        document.querySelector('[data-mobile-mode="direct"]')?.click();
        requestAnimationFrame(()=>root.scrollIntoView({behavior:'auto',block:'start'}));
      }
    }catch(e){
      root.dataset.state='error';
      const list=$('device-browser-list');if(list)list.innerHTML='<p class="device-browser-error">기종 목록을 불러오지 못했습니다. 아래 상세 계산에서 직접 선택해 주세요.</p>';
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();