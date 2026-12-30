/* 24-month support comparison uses only real catalog identities and server quote totals.
   The lower-plan scenario assumes zero settlement and is NOT an activation offer. */
(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const floors={SKT:45000,KT:50000,'LGU+':47000};
  const carriers=Object.keys(floors);
  const amount=v=>(typeof v==='number'||typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim()))&&Number.isSafeInteger(Math.round(Number(v)))&&Number(v)>=0?Math.round(Number(v)):null;
  const won=v=>v===null?'상담 확인':v.toLocaleString('ko-KR')+'원';
  const nameKey=d=>String(d?.name||'').normalize('NFKC').replace(/\(NEW\)/gi,'').replace(/[\s_-]+/g,'').toLowerCase();
  const eligible=(d,join)=>Array.isArray(d?.eligible_plan_ids_by_join_type?.[join])?d.eligible_plan_ids_by_join_type[join]:d?.eligible_plan_ids||[];
  const allowed=p=>window.WoongbiPlanEligibility?.allowed?.(p)===true&&!/태블릿|워치|데이터\s*쉐어|데이터\s*셰어|함께쓰기|포켓파이|전용|구독/i.test(p.name||'')&&amount(p.monthly_fee)>0;
  const fee=p=>amount(p?.monthly_fee);
  function lower(plan,available,carrier){
    const start=fee(plan);if(start===null)return null;
    if(start<=floors[carrier])return plan;
    return available.filter(p=>allowed(p)&&fee(p)>=floors[carrier]&&fee(p)<start).sort((a,b)=>fee(a)-fee(b)||Number(a.source_order||99999)-Number(b.source_order||99999))[0]||plan;
  }
  function calculate(q,plan,next){
    const first=fee(plan),after=fee(next),monthly=amount(q?.monthly),total=amount(q?.total24),principal=amount(q?.principal),service=amount(q?.service);
    if(q?.known!==true||first===null||after===null||after>first||[monthly,total,principal,service].some(x=>x===null)||service!==first||amount(q.planFee)!==first||monthly<service)return null;
    const savings=(first-after)*18;
    if(total<savings)return null;
    return {principal,monthly,later:monthly-(first-after),total:total-savings,baseline:total,savings};
  }
  const load=()=>Promise.all([
    fetch('/data/catalog.json?v=20260918-5').then(r=>{if(!r.ok)throw Error('catalog');return r.json()}),
    fetch('/data/plans.json?v=20260922-1').then(r=>{if(!r.ok)throw Error('plans');return r.json()}),
    fetch('/data/devices-extra.json?v=20260916-1').then(r=>r.json()).catch(()=>({devices:[]})),
    fetch('/data/iphone18.json?v=20260916-1').then(r=>r.json()).catch(()=>({devices:[]}))
  ]).then(([catalog,plans,extra,iphone])=>({devices:[...new Map([...(catalog.devices||[]),...(extra.devices||[]),...(iphone.devices||[])].map(d=>[d.id,d])).values()],plans:plans.mobile_plans||catalog.mobile_plans||[]}));
  function init(){
    const root=$('wb-term-comparison'); if(!root)return;
    const summary=$('wb-term-summary'),host=$('wb-term-carriers'),status=$('wb-term-status'),interest=$('wb-interest-average');
    let generation=0,lastKey='',catalogPromise,copyFact=null;
    window.WoongbiTermComparison={quoteLine:()=>copyFact&&signature(ready())===copyFact.key?copyFact.text:''};
    const signature=s=>s&&[s.device_id,s.plan_id,s.join_type,s.months,s.method,s.welfare_type].join('|');
    const ready=()=>{const api=window.WoongbiQuoteApi,s=api?.state(),st=api?.status();return st?.ready&&signature(s)===signature(st.state)?s:null};
    function node(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e}
    function lines(el,rows){const dl=node('dl');for(const [label,value] of rows){const row=node('div');row.append(node('dt',label),node('dd',value));dl.append(row)}el.append(dl)}
    function card(carrier,plan,next,quote,selected){
      const e=node('article','', 'wb-term-carrier');e.dataset.carrier=carrier;
      if(selected)e.classList.add('is-selected');
      e.append(node('h4',(carrier==='LGU+'?'LG U+':carrier)+(selected?' · 선택 중':'')));
      if(!plan||!next||!quote){e.append(node('p','동일 기종 또는 견적 확인 필요'));return e}
      e.append(node('p',`초기: ${plan.name} · ${won(fee(plan))}`),node('p',`7개월차~: ${next.name} · ${won(fee(next))}`));
      lines(e,[['할부원금',won(quote.principal)],['1~6개월 월 납부액',won(quote.monthly)],['7~24개월 월 납부액',won(quote.later)],['24개월 총액 (가정)',won(quote.total)]]);
      return e;
    }
    async function refresh(force=false){
      const api=window.WoongbiQuoteApi,s=ready();
      if(interest){const q=s&&api?.getCurrent?.(s.method),f=amount(q?.inst?.fee);interest.textContent=q?.known===true&&f!==null&&s.months>0?` (월 평균 약 ${won(Math.round(f/s.months))})`:'';}
      if(!s?.device_id||!s.plan_id||s.months!==24){generation++;lastKey='';root.hidden=true;summary.replaceChildren();host.replaceChildren();return}
      const key=signature(s);if(!force&&key===lastKey)return;lastKey=key;
      const run=++generation;root.hidden=false;summary.replaceChildren();host.replaceChildren();status.textContent='3사 견적을 확인하고 있어요.';
      copyFact=null;const still=()=>run===generation&&signature(ready())===key;
      try{
        const catalog=await (catalogPromise||=(load().catch(e=>{catalogPromise=null;throw e})));if(!still())return;
        const selected=catalog.devices.find(d=>d.id===s.device_id),initial=catalog.plans.find(p=>p.id===s.plan_id);
        if(!selected||!initial){status.textContent='기종·요금제 원본을 확인할 수 없어 비교하지 않았어요.';return}
        const jobs=carriers.map(async carrier=>{
          const matches=catalog.devices.filter(d=>d.carrier===carrier&&nameKey(d)===nameKey(selected)&&d.manufacturer===selected.manufacturer&&(!window.WoongbiSalePolicy?.available||window.WoongbiSalePolicy.available(d)));
          const device=matches.find(d=>d.id===selected.id)||(matches.length===1?matches[0]:null);
          if(!device||!device.installment_months?.includes(24))return{carrier};
          const ids=eligible(device,s.join_type);const available=catalog.plans.filter(p=>p.carrier===carrier&&ids.includes(p.id));
          const plan=carrier===selected.carrier?available.find(p=>p.id===initial.id):available.filter(allowed).sort((a,b)=>Math.abs(fee(a)-fee(initial))-Math.abs(fee(b)-fee(initial))||fee(a)-fee(b)||Number(a.source_order||99999)-Number(b.source_order||99999))[0];
          if(!plan)return{carrier};const next=lower(plan,available,carrier);if(!next)return{carrier};
          const input={device_id:device.id,plan_id:plan.id,join_type:s.join_type,method:'support',months:24,welfare_type:'none'};
          try{const q=api.get(input)||await api.fetchQuote(input);return{carrier,plan,next,quote:calculate(q,plan,next)}}catch{return{carrier,plan,next}}
        });
        const rows=await Promise.all(jobs);if(!still())return;
        const own=rows.find(r=>r.carrier===selected.carrier);
        if(own?.quote){const q=own.quote;
          if(s.method==='support'&&s.welfare_type==='none')copyFact={key,text:`6개월 후 요금제 하향 가정: ${own.next.name} / 7~24개월 월 ${won(q.later)} / 24개월 총 ${won(q.total)} (지원금 차액정산 면제 조건 충족 가정, 상담 시 확인)`};
          summary.append(node('p',`현재 선택 통신사 · ${selected.carrier==='LGU+'?'LG U+':selected.carrier} · 공시지원금 기준`));
          lines(summary,[['현재 요금제 24개월 유지',won(q.baseline)],['6개월 후 하향 가정 총액',won(q.total)],['예상 차이',won(q.savings)]]);
          summary.append(node('p',own.plan.id===own.next.id?'현재 요금제가 기준 이하이거나 더 낮은 등록 요금제를 확인할 수 없어 유지로 비교했어요.':`${own.plan.name} → ${own.next.name} (${won(fee(own.next))}/월)`));
        }else summary.append(node('p','선택한 통신사의 지원금·24개월 총액을 확인한 뒤 표시합니다.'));
        for(const r of rows)host.append(card(r.carrier,r.plan,r.next,r.quote,r.carrier===selected.carrier));
        status.textContent='선택한 기종·용량과 가입유형 · 공시지원금 · 24개월 할부 기준'+(s.method==='contract'||s.welfare_type!=='none'?' (현재 선택한 할인·복지와 별도의 비교)':'');
      }catch{if(still()){status.textContent='비교 자료를 불러오지 못했어요. 잠시 후 조건을 다시 선택해 주세요.';lastKey=''}}
    }
    for(const id of ['carrier','join-type','discount-method','device-select','plan-select','installment-months','welfare-type'])$(id)?.addEventListener('change',()=>{generation++;lastKey='';root.hidden=true;summary.replaceChildren();host.replaceChildren();if(interest)interest.textContent=''});
    window.addEventListener('woongbi:quote-ready',()=>refresh());
    window.addEventListener('woongbi:quote-unavailable',()=>{generation++;lastKey='';root.hidden=true;summary.replaceChildren();host.replaceChildren();if(interest)interest.textContent=''});
    const total=$('monthly-total');if(total)new MutationObserver(()=>{if(total.textContent==='—'){generation++;lastKey='';copyFact=null;root.hidden=true;summary.replaceChildren();host.replaceChildren();if(interest)interest.textContent=''}}).observe(total,{childList:true,subtree:true,characterData:true});
    refresh();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
