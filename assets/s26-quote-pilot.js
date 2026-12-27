(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const pilot=$('s26-pilot'), grid=$('direct-mobile-grid'), panel=pilot?.closest('[data-panel="mobile"]');
  const form=$('mobile-form'), device=$('device-select'), plan=$('plan-select'), monthly=$('monthly-total');
  if(!pilot||!grid||!panel||!form||!device||!plan||!monthly)return;

  const format=new Intl.NumberFormat('ko-KR');
  const won=n=>format.format(Math.round(n))+'원';
  const valid=n=>n!==null&&n!==undefined&&n!==''&&Number.isFinite(Number(n))&&Number(n)>=0;
  const fields=['carrier','join-type','device-select','plan-select','discount-method','installment-months','welfare-type'];
  const keys=['device_id','plan_id','join_type','method','months','welfare_type'];
  const text=(id,value)=>{const el=$(id);if(el&&el.textContent!==value)el.textContent=value;};
  let expanded=false,queued=false,sharedKey='';
  function summaryState(){
    const label=device.selectedOptions[0]?.textContent?.split(' · ')[0].trim()||'';
    const match=label.match(/^갤럭시\s+S26(?:\s+5G)?(?:\s+(\d+\s*(?:GB|TB)))?(?:\s*\(NEW\))?$/i);
    if(!match||!device.value||grid.hidden||!panel.classList.contains('active'))return null;
    const api=window.WoongbiQuoteApi, state=api?.state(), status=api?.status();
    const settled=state?.device_id===device.value&&state.plan_id===plan.value&&keys.every(k=>state[k]===status?.state?.[k]);
    const current=settled&&status?.ready?api.getCurrent(state.method):null;
    const q=current?.known===true&&valid(current.monthly)&&monthly.textContent.trim()===won(current.monthly)?current:null;
    const canRetry=settled&&status?.unavailable;
    return {capacity:match[1]?.replace(/\s/g,'')||'',state,q,canRetry,unconfirmed:settled&&status?.ready&&!q};
  }
  function update(){
    queued=false;
    const view=summaryState();
    const active=!!view;
    if(!active){expanded=false;if(sharedKey){sharedKey='';clearShare();}}
    panel.classList.toggle('s26-pilot-active',active);
    panel.classList.toggle('s26-editing',active&&expanded);
    pilot.hidden=!active;
    const edit=$('s26-edit');
    edit.setAttribute('aria-expanded',String(active&&expanded));
    edit.textContent=expanded?'조건 접기':'조건 바꾸기';
    if(!view)return;
    const {capacity,state,q,canRetry,unconfirmed}=view;
    const nextShareKey=q?keys.map(k=>state[k]).join('|'):'';
    if(nextShareKey!==sharedKey){sharedKey=nextShareKey;clearShare();}

    const carrier=$('carrier').value.replace('LGU+','LG U+');
    const method=$('discount-method').value==='contract'?'선택약정 25%':'공시지원금';
    const term=$('installment-months').selectedOptions[0]?.textContent?.trim()||'';
    text('s26-title',['갤럭시 S26',capacity].filter(Boolean).join(' '));
    text('s26-context',[carrier,$('join-type').value,method].filter(Boolean).join(' · '));
    text('s26-plan-name',$('plan-picker-selected')?.textContent.trim()||'요금제를 선택해 주세요');
    text('s26-pilot-price',q?won(q.monthly):canRetry||unconfirmed?'금액 확인 필요':state?.plan_id?'계산 중…':'요금제 선택 전');
    text('s26-device-month',q&&valid(q.inst?.monthly)?won(q.inst.monthly):'확인 필요');
    text('s26-service-month',q&&valid(q.service)?won(q.service):'확인 필요');
    text('s26-installment-term',term&&plan.value?term:'조건 선택 후 확인');
    $('s26-summary-breakdown').hidden=!q;
    $('s26-actions').hidden=!q;
    $('s26-recovery').hidden=!canRetry;
    $('s26-quote-not-ready').hidden=Boolean(q||canRetry);
    text('s26-quote-not-ready',unconfirmed?'이 조건의 금액은 매장에 확인해 주세요. 위에서 다른 조건도 볼 수 있어요.':state?.plan_id?'선택한 조건으로 금액을 확인 중이에요.':'조건 바꾸기에서 요금제를 골라주세요.');
  }
  function queue(){if(!queued){queued=true;requestAnimationFrame(update);}}
  function focusScroll(el){
    if(!el)return;
    if(!el.hasAttribute('tabindex')&&el===form)el.setAttribute('tabindex','-1');
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'start'});
  }
  $('s26-edit').addEventListener('click',()=>{
    expanded=!expanded;
    update();
    if(expanded)focusScroll(form);
  });
  $('s26-close-edit').addEventListener('click',()=>{expanded=false;update();focusScroll($('s26-edit'));});
  $('s26-consult').addEventListener('click',()=>{if(summaryState()?.q)$('mobile-quote-apply')?.click();});
  $('s26-visit').addEventListener('click',()=>{if(summaryState()?.q)$('mobile-quote-choice')?.querySelector('[data-rate-quote-action="visit"]')?.click();});
  function clearShare(){
    $('s26-share-fallback').hidden=true;
    $('s26-share-url').value='';
    text('s26-share-status','');
  }
  $('s26-share').addEventListener('click',async()=>{
    const view=summaryState();
    if(!view?.q)return;
    clearShare();
    const quote=window.WoongbiQuoteSheet?.publicQuote?.('s26-quote-share');
    if(quote&&window.WoongbiQuoteHandoff?.preview?.(quote.text,{url:quote.url}))return;
    // Keep the established public link fallback when the quote sheet cannot load.
    const snapshot=sharedKey;
    const {state}=view, url=new URL('/rates.html',location.origin);
    url.search=new URLSearchParams({tab:'mobile',mode:'direct',src:'s26-quote-share',c:$('carrier').value,j:state.join_type,d:state.device_id,p:state.plan_id,m:state.method,mo:String(state.months)}).toString();
    const isCurrent=()=>snapshot===sharedKey&&Boolean(summaryState()?.q);
    if(typeof navigator.share==='function'){
      try{await navigator.share({title:'웅비통신 갤럭시 S26 견적 조건',text:'링크를 열면 최신 금액을 다시 계산해요. 복지할인은 포함되지 않아요.',url:url.href});return;}
      catch(error){if(error?.name==='AbortError'||!isCurrent())return;}
    }
    try{
      await navigator.clipboard.writeText(url.href);
      if(isCurrent())text('s26-share-status','조건 링크를 복사했어요. 복지할인은 공유하지 않아요.');
    }catch{
      if(!isCurrent())return;
      text('s26-share-status','자동 복사되지 않았어요. 아래 링크를 직접 복사해 주세요.');
      const input=$('s26-share-url');
      input.value=url.href;
      $('s26-share-fallback').hidden=false;
      input.focus();
      input.select();
    }
  });
  $('s26-current').addEventListener('click',()=>{
    const existing=$('mobile-current-compare');
    if(!summaryState()?.q||!existing||existing.hidden)return;
    existing.open=true;
    focusScroll(existing.querySelector('summary'));
  });
  $('s26-recovery').addEventListener('click',()=>focusScroll($('mobile-quote-retry')));
  document.addEventListener('change',e=>{if(fields.includes(e.target?.id))update();});
  for(const e of ['woongbi:quote-ready','woongbi:quote-unavailable','woongbi:quote-recovery-change'])window.addEventListener(e,queue);
  const observer=new MutationObserver(records=>{if(records.some(r=>r.target!==panel||r.oldValue?.replace(/\bs26-(?:pilot-active|editing)\b/g,'').trim()!==panel.className.replace(/\bs26-(?:pilot-active|editing)\b/g,'').trim()))queue();});
  for(const el of [device,plan,monthly,$('plan-picker-selected')].filter(Boolean))observer.observe(el,{childList:true,characterData:true,subtree:true});
  observer.observe(grid,{attributes:true,attributeFilter:['hidden']});
  observer.observe(panel,{attributes:true,attributeFilter:['class'],attributeOldValue:true});
  queue();
})();
