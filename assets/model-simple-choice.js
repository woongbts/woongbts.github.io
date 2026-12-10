(() => {
  'use strict';
  const root=document.getElementById('model-page');
  if(!root)return;
  const $=id=>document.getElementById(id),cap=$('model-capacity'),status=$('model-status'),summary=$('model-summary');
  const cards=[...root.querySelectorAll('.model-card')],pattern=new RegExp(root.dataset.pattern,'i');
  const carriers=['SKT','KT','LGU+'],names={SKT:'SKT',KT:'KT','LGU+':'LG U+'},usageNames={light:'전화·문자·카톡 위주',medium:'인터넷·영상 가끔',heavy:'데이터 많이 사용'};
  const source='https://woongbi-quote-api.woongbts.workers.dev/quote/mobile';
  const methods={support:'휴대폰 가격 할인',contract:'매달 통신요금 25% 할인'};
  const joinNames={'기기변경':'통신사 그대로','번호이동':'통신사 변경','신규가입':'새 번호 가입'};
  const won=n=>Math.round(n).toLocaleString('ko-KR')+'원';
  let devices=[],plans=[],ready=false,generation=0,controller,cache=new Map();
  const choice=name=>root.querySelector('input[name="'+name+'"]:checked')?.value;
  function joinFor(c,current){return current==='new'?'신규가입':current===c?'기기변경':'번호이동';}
  function dataGB(p){
    const data=String(p.data||'').trim();
    if(/^(완전\s*무제한|데이터\s*완전\s*무제한|무제한)$/.test(data))return Infinity;
    const m=data.match(/^(\d+(?:\.\d+)?)\s*(GB|MB)\b/i);
    return m?Number(m[1])/(m[2].toUpperCase()==='MB'?1024:1):0;
  }
  function selectPlan(d,j,usage){
    const eligibility=window.WoongbiPlanEligibility;
    if(!eligibility)return null;
    const ids=d.eligible_plan_ids_by_join_type?.[j]||d.eligible_plan_ids||[],eligible=new Set(ids);
    const list=plans.filter(p=>p.carrier===d.carrier&&eligible.has(p.id)&&Number(p.monthly_fee)>0&&eligibility.allowed(p,'general')&&/무제한/.test(String(p.voice||''))&&!/온라인|다이렉트|태블릿|스마트기기|워치|데이터\s*함께|이월/.test(p.name||''));
    if(usage==='light'){
      const budget=eligibility.budgetPlans(d,list,j)||[];
      if(budget.length)return budget[0];
      return list.filter(p=>[33000,37000].includes(Number(p.monthly_fee))&&dataGB(p)>=1).sort((a,b)=>a.monthly_fee-b.monthly_fee)[0]||list.filter(p=>dataGB(p)>=1).sort((a,b)=>a.monthly_fee-b.monthly_fee)[0]||null;
    }
    const min=usage==='heavy'?100:10,target=usage==='heavy'?70000:55000;
    return list.filter(p=>dataGB(p)>=min).sort((a,b)=>Math.abs(a.monthly_fee-target)-Math.abs(b.monthly_fee-target)||a.monthly_fee-b.monthly_fee)[0]||null;
  }
  function deviceFor(carrier,capacity){return devices.find(d=>d.carrier===carrier&&pattern.test(d.name||'')&&(capacity==='기본'||new RegExp('(?:^|\\s)'+capacity+'(?=\\s|\\(|$)','i').test(d.name||''))&&window.WoongbiSalePolicy?.available(d));}
  function detailUrl(d,p,j,m){return '/rates.html?'+new URLSearchParams({tab:'mobile',mode:'direct',src:'model-detail',c:d.carrier,device:d.id,d:d.id,p:p.id,j,m,mo:'24',w:'none'}).toString();}
  function fallback(card,j,d,p){
    card.classList.remove('model-best');card.querySelector('.model-recommend-badge').hidden=true;
    card.querySelector('.model-join-label').textContent=joinNames[j];
    card.querySelector('.model-monthly').textContent='금액 확인 필요';
    card.querySelector('.model-condition').textContent='계산기에서 조건을 확인해 주세요.';
    card.querySelector('.model-method').textContent='';
    card.querySelector('.model-button').href=d&&p?detailUrl(d,p,j,'contract'):'/rates.html?'+new URLSearchParams({tab:'mobile',mode:'direct',c:card.dataset.carrier,src:'model-detail',family:root.dataset.name}).toString();
  }
  async function quote(d,p,j,m,signal){
    const key=[d.id,p.id,j,m].join('|'),existing=cache.get(key);
    if(existing&&Date.now()-existing.at<120000)return existing.value;
    const response=await fetch(source,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({device_id:d.id,plan_id:p.id,join_type:j,method:m,months:24,welfare_type:'none'}),signal});
    if(!response.ok)throw Error('quote');
    const data=await response.json(),q=data.quote;
    if(data.ok!==true||!q?.known||Number(q.planFee)!==Number(p.monthly_fee)||!Number.isFinite(Number(q.monthly))||Number(q.monthly)<=0)return null;
    const value={method:m,monthly:Number(q.monthly)};
    cache.set(key,{at:Date.now(),value});return value;
  }
  async function render(){
    if(!ready)return;
    const run=++generation;controller?.abort();controller=new AbortController();
    const active=controller,signal=active.signal,current=choice('model-current')||'unknown',usage=choice('model-usage')||'medium',capacity=cap?.value||'기본';
    summary.textContent=(current==='unknown'?'통신사 변경 예시':current==='new'?'새 번호 가입':current==='other'?'다른 통신사에서 변경 예시':names[current]+' 이용 중')+' · '+usageNames[usage]+(capacity==='기본'?'':' · '+capacity);
    status.textContent='예상 월 납부액을 확인하고 있어요.';
    const timer=setTimeout(()=>active.abort(),12000);
    const results=await Promise.all(cards.map(async card=>{
      const c=card.dataset.carrier,j=joinFor(c,current),d=deviceFor(c,capacity),p=d?selectPlan(d,j,usage):null;
      fallback(card,j,d,p);
      if(!d||!p)return null;
      card.querySelector('.model-condition').textContent=p.name+' · 월 '+won(Number(p.monthly_fee))+' · 데이터 '+(p.data||'상세 확인');
      card.querySelector('.model-monthly').textContent='확인 중…';
      const outcomes=await Promise.allSettled(['support','contract'].map(m=>quote(d,p,j,m,signal)));
      if(run!==generation)return null;
      const valid=outcomes.filter(x=>x.status==='fulfilled'&&x.value).map(x=>x.value).sort((a,b)=>a.monthly-b.monthly);
      if(!valid.length){card.querySelector('.model-monthly').textContent='금액 확인 필요';card.querySelector('.model-method').textContent='현재 견적을 불러오지 못했어요.';return null;}
      const best=valid[0],compared=valid.length===2;
      card.querySelector('.model-monthly').textContent='월 '+won(best.monthly);
      card.querySelector('.model-method').textContent=methods[best.method]+(compared?' · 두 할인 비교':' · 확인된 할인 기준');
      card.querySelector('.model-button').href=detailUrl(d,p,j,best.method);
      return {card,monthly:best.monthly,compared};
    }));
    clearTimeout(timer);
    if(run!==generation)return;
    const shown=results.filter(Boolean);
    if(shown.length===cards.length&&shown.every(x=>x.compared)){
      const min=Math.min(...shown.map(x=>x.monthly));shown.filter(x=>x.monthly===min).forEach(x=>{x.card.classList.add('model-best');x.card.querySelector('.model-recommend-badge').hidden=false;});
      status.textContent='현재 선택 조건에서 확인한 3사 예상 월 납부액입니다.';
    }else if(shown.length){status.textContent='확인된 견적만 표시했어요. 확인되지 않은 조건은 상세 계산기에서 비교해 주세요.';}
    else status.textContent='현재 견적을 불러오지 못했어요. 아래 계산기 또는 매장 상담으로 확인해 주세요.';
  }
  root.querySelectorAll('input[name="model-current"],input[name="model-usage"],#model-capacity').forEach(el=>el.addEventListener('change',render));
  $('model-edit')?.addEventListener('toggle',()=>{const t=$('model-edit');t.querySelector('summary span').textContent=t.open?'조건 변경 접기':'내 조건에 맞게 바꾸기';});
  Promise.all(['/data/catalog.json','/data/plans.json'].map(path=>fetch(path,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('catalog');return r.json()}))).then(([c,p])=>{
    devices=Array.isArray(c.devices)?c.devices:[];plans=Array.isArray(p.mobile_plans)?p.mobile_plans:[];
    ready=true;render();
  }).catch(()=>{status.textContent='요금 데이터 연결이 원활하지 않아요. 계산기나 매장 상담으로 확인해 주세요.';cards.forEach(card=>fallback(card,joinFor(card.dataset.carrier,'unknown')));});
})();