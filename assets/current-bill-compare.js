(() => {
  'use strict';
  const byId=id=>document.getElementById(id);
  const panel=byId('mobile-current-compare'), input=byId('mobile-current-bill');
  const result=byId('mobile-current-values'), status=byId('mobile-current-difference');
  const oldAmount=byId('mobile-current-before'), newAmount=byId('mobile-current-after');
  const displayed=byId('monthly-total');
  if(!panel||!input||!result||!status||!oldAmount||!newAmount||!displayed)return;

  const money=new Intl.NumberFormat('ko-KR');
  const won=value=>money.format(value)+'원';
  const stateKeys=['device_id','plan_id','join_type','method','months','welfare_type'];
  const quoteFields=new Set(['carrier','join-type','discount-method','device-select','plan-select','installment-months','welfare-type']);

  function verifiedMonthly(){
    const api=window.WoongbiQuoteApi;
    const state=api?.state(), live=api?.status();
    if(!state?.device_id||!state.plan_id||!live?.ready||!stateKeys.every(k=>state[k]===live.state?.[k]))return null;
    const quote=api.getCurrent(state.method), amount=Number(quote?.monthly);
    return quote?.known===true&&quote.monthly!=null&&quote.monthly!==''&&Number.isFinite(amount)&&amount>=0&&displayed.textContent.trim()===won(Math.round(amount))
      ?Math.round(amount):null;
  }
  function render(){
    const next=verifiedMonthly();
    if(next!==null)panel.hidden=false;
    const raw=input.value.normalize('NFKC').trim().replace(/\s*원$/u,'').trim();
    const present=input.value.trim()!=='';
    const valid=present&&/^(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})$/.test(raw);
    const before=valid?Number(raw.replace(/,/g,'')):null;
    if(present&&!valid)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
    const show=valid&&next!==null;
    result.hidden=!show;
    oldAmount.textContent=show?won(before):'';
    newAmount.textContent=show?won(next):'';
    let message='';
    if(present&&!valid)message='월 납부액을 원 단위 숫자로 입력해 주세요. 예: 58,000';
    else if(next===null)message='새 견적이 확인되면 비교할 수 있어요.';
    else if(show){
      const delta=next-before;
      message=delta===0?'비교한 월 납부액이 같아요.':('새 견적이 월 '+won(Math.abs(delta))+(delta>0?' 더 높아요.':' 더 낮아요.'));
    }
    if(status.textContent!==message)status.textContent=message;
  }
  input.addEventListener('input',render);
  document.addEventListener('change',event=>{if(quoteFields.has(event.target?.id))render();});
  window.addEventListener('woongbi:quote-ready',render);
  window.addEventListener('woongbi:quote-unavailable',render);
  new MutationObserver(render).observe(displayed,{childList:true,characterData:true,subtree:true});
  window.addEventListener('pagehide',()=>{input.value='';panel.open=false;render();});
  window.addEventListener('pageshow',()=>{input.value='';render();});
  render();
})();
