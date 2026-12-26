(() => {
  'use strict';
  let promise=null;
  function load(){
    if(promise)return promise;
    promise=new Promise((resolve,reject)=>{
      if(window.woongbiRentalAiLoaded)return resolve();
      const s=document.createElement('script');
      s.src='assets/ai-recommend.js?v=20261226-policy-coverage';
      s.defer=true;
      s.onload=()=>{window.woongbiRentalAiLoaded=true;resolve();};
      s.onerror=()=>{s.remove();promise=null;reject(new Error('추천 자료 연결 실패'));};
      document.head.appendChild(s);
    });
    return promise;
  }
  window.woongbiLoadRentalAi=load;
  document.querySelectorAll('[data-ai-recommend-open]').forEach(btn=>{
    btn.addEventListener('pointerenter',()=>{load().catch(()=>{});},{once:true,passive:true});
    btn.addEventListener('focus',()=>{load().catch(()=>{});},{once:true});
    btn.addEventListener('click',async event=>{
      if(window.woongbiRentalAiLoaded)return;
      event.preventDefault();event.stopImmediatePropagation();
      try{await load();setTimeout(()=>btn.click(),0);}catch(_){}
    },{capture:true});
  });
  if(new URLSearchParams(location.search).get('ai')==='1'){
    load().catch(()=>{});
  }
})();