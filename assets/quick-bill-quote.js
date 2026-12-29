(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const root=$('wb-bill-diagnosis'), form=$('wb-bill-form'), status=$('wb-bill-status'), results=$('wb-bill-results');
  const format=n=>Number(n).toLocaleString('ko-KR')+'원';
  const amount=n=>Number.isSafeInteger(n)&&n>=0;
  function readBill(input){
    const raw=input.value.trim();
    if(!raw)return null;
    if(!/^\d{1,7}$/.test(raw)&&!/^\d{1,3}(,\d{3}){1,2}(원)?$/.test(raw)&&!/^\d{1,7}원$/.test(raw))return NaN;
    const n=Number(raw.replace(/[,원]/g,''));
    return amount(n)&&n<=9999999?n:NaN;
  }
  let catalogPromise=null;
  function catalog(){
    if(!catalogPromise) catalogPromise=fetch('/direct/catalog.json',{cache:'no-cache',credentials:'same-origin'}).then(response=>{
      if(!response.ok)throw Error('catalog unavailable');
      return response.json();
    }).then(data=>{
      if(!/^(20\d{2})-\d\d-\d\d$/.test(data?.date)||!Array.isArray(data?.plans)||data.count!==data.plans.length)throw Error('catalog invalid');
      const stamp=Date.parse(data.date+'T00:00:00+09:00');
      if(!Number.isFinite(stamp)||Date.now()-stamp>8*86400000||stamp-Date.now()>86400000)throw Error('catalog date unavailable');
      return data;
    }).catch(error=>{catalogPromise=null;throw error});
    return catalogPromise;
  }
  function candidate(plan){
    if(!plan||!amount(plan.price)||!amount(plan.after)||!Number.isFinite(plan.gb)||plan.gb<0||!/^\d+(?:\.\d+)?GB(?:\s*\(\+매일\s*\d+(?:\.\d+)?GB\))?$/.test(String(plan.data||''))||!plan.name||!['SKT','KT','LG U+'].includes(plan.net))return false;
    return plan.period==='평생'?plan.duration==null&&plan.price===plan.after:Number.isSafeInteger(plan.duration)&&plan.duration>0;
  }
  function append(parent,tag,text){
    const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
  }
  let run=0;
  function invalidate(){run++;results?.replaceChildren();if(status)status.textContent='';$('wb-bill-run').disabled=false;$('wb-bill-current').removeAttribute('aria-invalid');}
  if(root&&form&&status&&results){
    for(const field of [$('wb-bill-carrier'),$('wb-bill-current'),$('wb-bill-data')])field.addEventListener('input',invalidate);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const call=++run, bill=readBill($('wb-bill-current')), carrier=$('wb-bill-carrier').value, data=$('wb-bill-data').value;
      results.replaceChildren();
      $('wb-bill-current').removeAttribute('aria-invalid');
      if(Number.isNaN(bill)){
        $('wb-bill-current').setAttribute('aria-invalid','true');status.textContent='월 통신요금은 숫자로 입력해 주세요. 모르면 비워두셔도 돼요.';return;
      }
      if(!data||data==='more'){
        status.textContent=!data?'통신사 앱에서 최근 데이터 사용량을 확인해 주세요. 사용량을 모르면 요금제를 추천하지 않아요.':'200GB 초과 이용은 무제한 제공량과 소진 후 속도를 직접 확인해 주세요.';return;
      }
      $('wb-bill-run').disabled=true;status.textContent='등록된 온라인 특가 요금제 확인 중…';
      try{
        const dataSet=await catalog();if(call!==run)return;
        const needed=Number(data);
        const eligible=dataSet.plans.filter(p=>candidate(p)&&p.gb>=needed).sort((a,b)=>{
          // Prefer lower verified ongoing price; same network is a tie-breaker, not the same provider.
          return a.after-b.after || Number(b.net===carrier)-Number(a.net===carrier)||a.price-b.price||a.gb-b.gb;
        }).slice(0,3);
        if(!eligible.length){status.textContent='기본 데이터 조건을 충족하는 등록 특가가 없어요. 전체 요금제나 매장 상담을 확인해 주세요.';return;}
        status.textContent=dataSet.date+' 기준 · 종료 후 등록 월요금이 낮은 순서 · 실제 가입 가능 여부는 공식 페이지 확인';
        for(const p of eligible){
          const card=document.createElement('article');
          append(card,'small',p.net+'망 · 기본 데이터 '+p.data+(p.qos?' · 소진 후 최대 '+p.qos:''));
          append(card,'h4',p.name);
          append(card,'strong',p.period==='평생'?'등록 월 '+format(p.price):'첫 '+p.duration+'개월 월 '+format(p.price));
          if(p.period!=='평생')append(card,'p','할인 종료 후 등록 월 '+format(p.after));
          if(Array.isArray(p.details)&&p.details.length)append(card,'p','통화·문자: '+p.details.join(' · '));
          if(bill!==null){
            const diff=bill-p.after, prefix=p.period==='평생'?'등록 월요금 기준 ':'종료 후 등록 월요금 기준 ';
            append(card,'p',diff>0?prefix+format(diff)+' 낮음':diff<0?prefix+format(-diff)+' 높음':prefix+'동일');
          }
          if(/^[a-f0-9]{16}$/.test(p.id||'')){
            const link=append(card,'a','이 요금제 상세·가입 조건 보기 →');
            link.className='wb-bill-plan-link';
            const url=new URL('/direct/',location.origin);url.searchParams.set('plan','eyagi-'+p.id);url.searchParams.set('src','bill-diagnosis');url.hash='direct-results';link.href=url.pathname+url.search+url.hash;
          }
          results.append(card);
        }
      }catch(error){
        if(call===run)status.textContent='최신 온라인 특가 정보를 확인하지 못했어요. 금액을 추측하지 않고 전체 요금제 페이지로 안내해 드립니다.';
      }finally{if(call===run)$('wb-bill-run').disabled=false;}
    });
    if(location.hash==='#wb-bill-diagnosis'){
      $('wb-bill-details').open=true;
      window.addEventListener('load',()=>requestAnimationFrame(()=>root.scrollIntoView({block:'start'})),{once:true});
    }
  }
  // Existing server quote stays authoritative; summary merely shows the active conditions.
  const context=$('wb-quote-context'),quoteResult=$('mobile-result');
  const fields=['carrier','join-type','discount-method','device-select','plan-select','installment-months','welfare-type'];
  const keys=['device_id','plan_id','join_type','method','months','welfare_type'];
  const selected=id=>$(id)?.selectedOptions?.[0]?.textContent?.trim()||'';
  function clearContext(){if(context){context.hidden=true;context.textContent='';}quoteResult?.classList.remove('wb-quote-ready')}
  function setContext(){
    const api=window.WoongbiQuoteApi,state=api?.state(),snapshot=api?.status();
    if(!context||!state||!snapshot?.ready||!keys.every(key=>state[key]===snapshot.state?.[key])||!api.getCurrent(state.method)?.known){clearContext();return}
    context.textContent=[selected('device-select'),selected('carrier'),state.join_type,selected('plan-select'),state.method==='contract'?'선택약정 25%':'공시지원금'].filter(Boolean).join(' · ');
    context.hidden=false;quoteResult?.classList.add('wb-quote-ready');
  }
  fields.forEach(id=>$(id)?.addEventListener('change',clearContext));
  window.addEventListener('woongbi:quote-ready',setContext);
  window.addEventListener('woongbi:quote-unavailable',clearContext);
  setContext();
})();