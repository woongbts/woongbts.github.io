(() => {
  'use strict';
  const $=id=>document.getElementById(id),button=$('wb-best-discount'),note=$('wb-discount-note'),method=$('discount-method'),welfare=$('welfare-type');
  if(!button||!note||!method)return;
  const keys=['device_id','plan_id','join_type','method','months','welfare_type'];
  const won=n=>Math.round(n).toLocaleString('ko-KR')+'원';
  const label=m=>m==='support'?'공시지원금':'선택약정';
  const valid=q=>q?.known===true&&q.monthly!==null&&q.monthly!==''&&Number.isFinite(Number(q.monthly))&&Number(q.monthly)>=0;
  function confirmed(){
    const api=window.WoongbiQuoteApi,s=api?.state(),status=api?.status();
    if(!s?.device_id||!s.plan_id||!status?.ready||!keys.every(k=>s[k]===status.state?.[k]))return null;
    const {support,contract}=status.pair||{};
    if(!valid(support)||!valid(contract))return null;
    const a=Number(support.monthly),b=Number(contract.monthly);
    return {support:a,contract:b,best:a===b?s.method:a<b?'support':'contract'};
  }
  function render(){
    const q=confirmed();button.disabled=!q;
    if(q){
      const best=q.best;
      button.textContent=q.support===q.contract?'두 방식의 월 납부액이 같아요':label(best)+' 적용하기 · 월 '+won(q[best]);
      button.disabled=q.support===q.contract||method.value===best;
      note.textContent='공시지원금 월 '+won(q.support)+' / 선택약정 월 '+won(q.contract)+(q.support===q.contract?' · 동일 금액':method.value===best?' · 현재 월 납부액이 낮은 방법 선택 중':' · 월 납부액 기준 비교');
    }else{
      button.textContent='월 납부액이 더 낮은 방법 선택';
      note.textContent=$('device-select')?.value&&$('plan-select')?.value?'두 할인 금액이 모두 확인되면 비교할 수 있어요.':'기종과 요금제를 선택하면 두 할인 방식을 비교해요.';
    }
    if(welfare?.value&&welfare.value!=='none'){const section=welfare.closest('details');if(section)section.open=true;}
  }
  button.addEventListener('click',()=>{
    const q=confirmed();if(!q||method.value===q.best)return;
    method.value=q.best;
    method.dispatchEvent(new Event('change',{bubbles:true}));
    render();
  });
  for(const id of ['carrier','join-type','device-select','plan-select','discount-method','installment-months','welfare-type'])$(id)?.addEventListener('change',()=>{render();queueMicrotask(render)});
  for(const event of ['woongbi:quote-ready','woongbi:quote-unavailable','woongbi:quote-recovery-change'])window.addEventListener(event,render);
  function openBenefit(hash){
    if(hash!=='#store-extra-benefits'&&hash!=='#mobile-affiliate-cards')return;
    const target=$(hash.slice(1)),panel=target?.closest('details');
    if(panel)panel.open=true;
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('a[href="#store-extra-benefits"],a[href="#mobile-affiliate-cards"]');
    if(link)openBenefit(link.hash);
  });
  function openHash(){openBenefit(location.hash);}
  window.addEventListener('hashchange',openHash);openHash();render();
})();