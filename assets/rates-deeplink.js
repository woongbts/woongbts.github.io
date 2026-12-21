(() => {
  'use strict';
  const params=new URLSearchParams(location.search);
  const requested=params.get('tab')||params.get('wbtab');
  const allowed=new Set(['mobile','studyphone','mvno','prepaid','internet']);
  if(!allowed.has(requested))return;

  function waitFor(test,done,tries=40){
    let count=0;
    const tick=()=>{
      let value=null;try{value=test()}catch{}
      if(value)return done(value);
      if(++count<tries)setTimeout(tick,150);
    };
    tick();
  }
  function setSelect(id,value){
    const el=document.getElementById(id);
    if(!el||!value||![...el.options].some(o=>o.value===value))return false;
    el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));return true;
  }
  const cssEscape=value=>(window.CSS&&typeof CSS.escape==='function')?CSS.escape(String(value)):String(value).replace(/["\\]/g,'\\$&');
  let wbPulseTimer=null,wbPulseTarget=null;
  function pulse(target){
    if(!target||!target.isConnected)return;
    if(wbPulseTarget&&wbPulseTarget!==target)wbPulseTarget.classList.remove('wb-search-target');
    clearTimeout(wbPulseTimer);
    wbPulseTarget=target;
    target.classList.add('wb-search-target');
    const rect=target.getBoundingClientRect();
    const block=rect.height>innerHeight*0.7?'start':'center';
    requestAnimationFrame(()=>target.scrollIntoView({behavior:'auto',block}));
    wbPulseTimer=setTimeout(()=>{target.classList.remove('wb-search-target');if(wbPulseTarget===target)wbPulseTarget=null;},5200);
  }
  function waitForDom(check,done,timeout=8000,interval=120,onTimeout){
    const started=Date.now();
    const tick=()=>{let value=null;try{value=check()}catch{}if(value)return done(value);if(Date.now()-started<timeout)setTimeout(tick,interval);else if(onTimeout)onTimeout();};
    tick();
  }
  function revealMvnoPlan(planId,provider){
    waitForDom(()=>window.WoongbiRateReveal?.mvno,reveal=>{
      Promise.resolve().then(()=>reveal(planId,provider||'')).then(card=>{
        if(card)pulse(card);else fallbackMvnoPicker(planId);
      }).catch(()=>fallbackMvnoPicker(planId));
    },9000,120);
  }
  function fallbackMvnoPicker(planId){
    const resultCard=()=>document.querySelector('.rate-panel[data-panel="mvno"] #mvno-all-grid .rate-result')||document.querySelector('.rate-panel[data-panel="mvno"] .rate-result');
    const planSelect=document.getElementById('mvno-plan');
    const mode=document.querySelector('[data-mvno-mode="all"]');
    const picker=document.getElementById('mvno-plan-picker-open');
    if(!planSelect||!mode||!picker){pulse(resultCard());return;}
    waitForDom(()=>[...planSelect.options].some(option=>option.value===planId)&&mode,()=>{
      if(!mode.classList.contains('active'))mode.click();
      waitForDom(()=>{const grid=document.getElementById('mvno-all-grid');return grid&&!grid.hidden&&picker&&!picker.disabled&&picker;},button=>{
        const backdrop=document.getElementById('mvno-plan-picker-backdrop');
        if(backdrop&&backdrop.hidden)button.click();
        const search=document.getElementById('mvno-plan-picker-search');
        const option=[...planSelect.options].find(item=>item.value===planId);
        const label=option?.textContent||'';
        if(search){const name=label.split(' · ').slice(0,-1).join(' · ')||label;search.value=name;search.dispatchEvent(new Event('input',{bubbles:true}));}
        waitForDom(()=>document.querySelector('#mvno-plan-picker-list [data-plan-id="'+cssEscape(planId)+'"]'),card=>pulse(card),2200,150);
        setTimeout(()=>{const card=document.querySelector('#mvno-plan-picker-list [data-plan-id="'+cssEscape(planId)+'"]');if(!card)pulse(resultCard());},2500);
      },6000,120,()=>pulse(resultCard()));
    },8000,120,()=>pulse(resultCard()));
  }
  function revealPrepaidCard(planId){
    const resultCard=()=>document.querySelector('.rate-panel[data-panel="prepaid"] .rate-result');
    if(!/^PRE-(FREET|EYAGI)/i.test(planId)){setTimeout(()=>pulse(resultCard()),250);return;}
    waitForDom(()=>window.WoongbiRateReveal?.prepaid,reveal=>{
      Promise.resolve().then(()=>reveal(planId)).then(card=>{
        if(card)pulse(card);else pulse(resultCard());
      }).catch(()=>pulse(resultCard()));
    },9000,120);
  }
  function restoreSelection(){
    if(requested==='studyphone'&&params.get('sp')){
      const studyId=params.get('sp');
      waitFor(()=>setSelect('studyphone-plan',studyId),()=>{
        waitForDom(()=>document.querySelector('.studyphone-plan-card[data-studyphone-plan="'+cssEscape(studyId)+'"]'),card=>pulse(card),8000,150);
      });
    }
    if(requested==='mvno'&&params.get('mp')){
      const planId=params.get('mp'),provider=params.get('mprov');
      const selectPlan=()=>waitFor(()=>setSelect('mvno-plan',planId),()=>{});
      if(provider)waitFor(()=>setSelect('mvno-provider',provider),()=>setTimeout(selectPlan,80));else selectPlan();
      revealMvnoPlan(planId,provider||'');
    }
    if(requested==='prepaid'&&params.get('pp')){
      const requestedPlanId=params.get('pp');
      const provider=document.getElementById('prepaid-provider');
      const plan=document.getElementById('prepaid-plan');
      if(!provider||!plan)return;
      // This must work even if the large phone catalog or its UI handler never finishes.
      const fallbackCatalog={
        providers:[{id:'FREETLG',name:'프리티(LGU+망)',network:'LGU+'}],
        plans:[
          {id:'PRE-FREETLG-1521',provider_id:'FREETLG',name:'선불데이터300MB+1Mbps',network:'LGU+',monthly_fee:29700,data:'300MB+1Mbps 무제한',voice:'무제한',sms:'무제한'},
          {id:'PRE-FREETLG-1879',provider_id:'FREETLG',name:'선불 데이터 10.3G',network:'LGU+',monthly_fee:38300,data:'10.3GB+3Mbps 무제한',voice:'무제한',sms:'문자무제한'},
          {id:'PRE-FREETLG-1523',provider_id:'FREETLG',name:'선불 데이터안심 11G',network:'LGU+',monthly_fee:55000,data:'11GB+일 2GB+3Mbps 무제한',voice:'무제한',sms:'무제한'}
        ]
      };
      let catalog=fallbackCatalog;
      let fromLiveCatalog=false,manualChange=false,focusDone=false,ticks=0;
      const getById=id=>document.getElementById(id);
      const hasOption=(select,value)=>[...select.options].some(option=>option.value===value);
      const currency=amount=>Number(amount).toLocaleString('ko-KR')+'원';
      const notifyChange=element=>element.dispatchEvent(new Event('change',{bubbles:true}));
      const onUserChange=event=>{if(event.isTrusted)manualChange=true;};
      provider.addEventListener('change',onUserChange);
      plan.addEventListener('change',onUserChange);
      function restorePrepaid(){
        if(manualChange)return false;
        const chosen=catalog.plans.find(item=>item.id===requestedPlanId);
        if(!chosen)return false;
        const providerId=chosen.provider_id||params.get('pprov')||'FREETLG';
        const company=catalog.providers.find(item=>item.id===providerId);
        // Populate missing providers independently of the main calculator's loader.
        if(!hasOption(provider,providerId)){
          for(const item of catalog.providers){
            if(!hasOption(provider,item.id))provider.add(new Option(item.name,item.id));
          }
        }
        if(!hasOption(provider,providerId))return false;
        if(provider.value!==providerId){provider.value=providerId;notifyChange(provider);}
        // Provider change callbacks can clear the plan select before data is ready.
        const list=catalog.plans.filter(item=>item.provider_id===providerId);
        if(!hasOption(plan,requestedPlanId)){
          plan.replaceChildren(new Option('요금제를 선택하세요',''));
          list.forEach(item=>plan.add(new Option(item.name+' · '+currency(item.monthly_fee),item.id)));
        }
        plan.disabled=false;
        if(!hasOption(plan,requestedPlanId))return false;
        if(plan.value!==requestedPlanId){plan.value=requestedPlanId;notifyChange(plan);}
        if(plan.value!==requestedPlanId||provider.value!==providerId)return false;
        // A secondary safety net if rates.min.js has not registered its handlers.
        const setText=(id,value)=>{
          const node=getById(id);
          if(node&&node.textContent!==value)node.textContent=value;
        };
        setText('prepaid-network',chosen.network||company?.network||'LGU+');
        setText('prepaid-fee-view',currency(chosen.monthly_fee));
        setText('prepaid-total',currency(chosen.monthly_fee));
        setText('prepaid-summary',(company?.name||'프리티(LGU+망)')+' · '+chosen.name+' · 월 '+currency(chosen.monthly_fee)+' 기준입니다.');
        setText('prepaid-detail','데이터 '+chosen.data+' · 통화 '+chosen.voice+' · 문자 '+chosen.sms+'. 충전·유심·개통 조건은 매장에서 최종 확인합니다.'+
          (fromLiveCatalog?'':' (마지막 등록 요금 기준)'));
        if(!focusDone&&/^home-easy-(light|data|unlimited)$/.test(params.get('src')||'')){
          focusDone=true;
          requestAnimationFrame(()=>getById('prepaid-form')?.scrollIntoView({behavior:'auto',block:'start'}));
        }
        return true;
      }
      // Display the linked choice immediately, then replace the fallback with the live catalog.
      restorePrepaid();
      revealPrepaidCard(requestedPlanId);
      fetch('/data/prepaid.json?v=20261020-prepaid-direct4',{cache:'no-store'})
        .then(response=>{if(!response.ok)throw Error('prepaid-catalog-'+response.status);return response.json();})
        .then(data=>{
          if(!Array.isArray(data.providers)||!Array.isArray(data.plans))throw Error('invalid-prepaid-catalog');
          catalog=data;fromLiveCatalog=true;
          restorePrepaid();
        })
        .catch(()=>{
          const status=getById('prepaid-quote-status');
          if(status)status.textContent='선불폰 요금 데이터 갱신을 확인하지 못했습니다. 표시 금액은 매장에서 다시 확인해 주세요.';
        });
      // Other deferred scripts may reset the dropdowns much later. Repair only
      // the original deep-linked selection; stop as soon as a person changes it.
      const timer=setInterval(()=>{
        if(manualChange||++ticks>240){
          clearInterval(timer);
          provider.removeEventListener('change',onUserChange);
          plan.removeEventListener('change',onUserChange);
          return;
        }
        restorePrepaid();
      },250);
    }
  }
  function restoreMvnoLowData(){
    if(requested!=='mvno'||params.get('mvnoData')!=='lt5'||params.has('mp'))return;
    const get=id=>document.getElementById(id);
    const grid=get('mvno-all-grid'),picker=get('mvno-plan-picker-open'),provider=get('mvno-provider');
    const mode=document.querySelector('[data-mvno-mode="all"]');
    const low=document.querySelector('[data-mvno-filter-group="data"][data-mvno-filter-value="lt5"]');
    if(!grid||!picker||!provider||!mode||!low)return;
    let cancelled=false;
    const cancel=event=>{if(event.isTrusted)cancelled=true;};
    document.addEventListener('click',cancel,true);
    document.addEventListener('change',cancel,true);
    const cleanup=()=>{document.removeEventListener('click',cancel,true);document.removeEventListener('change',cancel,true);};
    setTimeout(cleanup,16500);
    waitFor(()=>{
      if(cancelled)return true;
      if(grid.hidden)mode.click();
      if(!low.classList.contains('active'))low.click();
      return !grid.hidden&&low.classList.contains('active');
    },()=>{
      if(cancelled)return cleanup();
      waitFor(()=>{
        if(cancelled||grid.hidden||!low.classList.contains('active'))return true;
        if(provider.value!=='all')setSelect('mvno-provider','all');
        return provider.value==='all'&&!picker.disabled;
      },()=>{
        cleanup();
        if(!cancelled&&!grid.hidden&&low.classList.contains('active')&&!picker.disabled)picker.click();
      },80);
    },25);
  }
  function restoreMobilePurpose(){
    if(requested!=='mobile')return;
    const purpose=params.get('purpose');
    if(!['senior','kids','value','premium'].includes(purpose))return;
    const apply=()=>{
      const mode=document.querySelector('[data-mobile-mode="purpose"]');
      const target=document.querySelector('[data-purpose-category="'+purpose+'"]');
      const section=document.getElementById('purpose-recommend');
      if(!mode||!target||!section)return false;
      if(!mode.classList.contains('active')||section.hidden)mode.click();
      if(!target.classList.contains('active'))target.click();
      if(mode.classList.contains('active')&&target.classList.contains('active')&&!section.hidden){
        section.scrollIntoView({behavior:'instant',block:'start'});
        return true;
      }
      return false;
    };
    // Some calculator modules finish binding after data arrives. Retry until
    // the requested category is genuinely visible, never just change labels.
    let attempts=0;
    const timer=setInterval(()=>{
      attempts+=1;
      if(apply()||attempts>=60)clearInterval(timer);
    },250);
    setTimeout(apply,60);
  }
  function restoreMobileDirect(){
    if(requested!=='mobile'||params.get('purpose')||params.get('mode')!=='direct')return;
    const brand=params.get('brand');
    const requestedDevice=params.get('d'),requestedPlan=params.get('p');
    waitFor(()=>document.querySelector('[data-mobile-mode="direct"]'),mode=>{
      if(!mode.classList.contains('active'))mode.click();
      // The calculator's own deep-link handler already restores the device and
      // plan when data is ready. Clicking a brand tab *afterwards* would redraw
      // the device picker and clear both values, leaving the quote as "—".
      // Reconcile the exact selected device/plan without resetting the brand.
      if(requestedDevice&&requestedPlan){
        const restoreQuote=()=>{
          const device=document.getElementById('device-select');
          const plan=document.getElementById('plan-select');
          if(!device||!plan)return false;
          const carrier=params.get('c'),join=params.get('j');
          if(['SKT','KT','LGU+'].includes(carrier)){
            const select=document.getElementById('carrier');
            if(select&&select.value!==carrier)setSelect('carrier',carrier);
          }
          if(['번호이동','기기변경','신규가입'].includes(join)){
            const select=document.getElementById('join-type');
            if(select&&select.value!==join)setSelect('join-type',join);
          }
          if(![...device.options].some(option=>option.value===requestedDevice))return false;
          if(device.value!==requestedDevice)setSelect('device-select',requestedDevice);
          if(![...plan.options].some(option=>option.value===requestedPlan))return false;
          if(plan.value!==requestedPlan)setSelect('plan-select',requestedPlan);
          const method=params.get('m'),months=params.get('mo'),welfare=params.get('w');
          if(['support','contract'].includes(method)&&document.getElementById('discount-method')?.value!==method)
            setSelect('discount-method',method);
          if(months&&document.getElementById('installment-months')?.value!==months)
            setSelect('installment-months',months);
          if(welfare&&document.getElementById('welfare-type')?.value!==welfare)
            setSelect('welfare-type',welfare);
          return device.value===requestedDevice&&plan.value===requestedPlan;
        };
        waitFor(restoreQuote,()=>{
          if(params.get('src')!=='purpose-condition-edit'){
            const reveal=()=>{
              const target=document.querySelector('#s26-pilot:not([hidden])')||document.getElementById('mobile-result');
              if(target)pulse(target);
            };
            setTimeout(reveal,150);
            window.addEventListener('woongbi:quote-ready',()=>setTimeout(reveal,80),{once:true});
            return;
          }
          // Condition editing starts at the plan cards, not at the price result.
          // Open the S26 editor if its compact quote summary is active.
          waitFor(()=>{
            const target=document.getElementById('wb-plan-section');
            const cards=document.getElementById('wb-inline-plans');
            const pilot=document.getElementById('s26-pilot');
            const edit=document.getElementById('s26-edit');
            if(!target||!cards||cards.hidden||!cards.children.length)return false;
            if(pilot&&!pilot.hidden&&edit?.getAttribute('aria-expanded')==='false')edit.click();
            return target.getClientRects().length&&target;
          },target=>requestAnimationFrame(()=>{
            const header=document.querySelector('.rate-top');
            if(header){
              const rect=header.getBoundingClientRect();
              const position=getComputedStyle(header).position;
              if(position==='sticky'||position==='fixed')target.style.scrollMarginTop=Math.max(16,rect.height+16)+'px';
            }
            target.focus({preventScroll:true});
            target.scrollIntoView({behavior:'instant',block:'start'});
          }),80);
        },120);
        return;
      }
      if(['apple','samsung','other','all'].includes(brand)){
        const applyBrand=()=>{
          document.querySelector('[data-device-brand="'+brand+'"]')?.click();
          document.querySelector('[data-device-browser-brand="'+brand+'"]')?.click();
        };
        applyBrand();
        waitFor(()=>document.getElementById('device-browser')?.dataset.state==='ready',applyBrand,60);
      }
      setTimeout(()=>document.getElementById('device-browser')?.scrollIntoView({behavior:'auto',block:'start'}),120);
    });
  }
  function restoreInternetQuick(){
    if(requested!=='internet')return;
    const speed=params.get('qs'),tv=params.get('qt'),count=params.get('qc'),focus=params.get('qfocus');
    const values=[['wired-compare-speed',['100','500','1000'].includes(speed)?speed:null],['wired-compare-tv',['none','basic'].includes(tv)?tv:null],['wired-compare-count',tv==='basic'&&['1','2','3'].includes(count)?count:null]].filter(([,value])=>value!==null);
    const focusCompare=focus==='speed'||focus==='compare';
    if(!values.length&&!focusCompare){
      waitFor(()=>{const tool=document.getElementById('wired-compare-tool');return tool&&tool.getClientRects().length&&tool;},tool=>pulse(tool),60);
      return;
    }
    waitFor(()=>{
      const tool=document.getElementById('wired-compare-tool');
      return tool&&tool.getClientRects().length&&tool;
    },tool=>{
      let changed=null;
      for(const [id,value] of values){
        const select=document.getElementById(id);
        if(!select||select.value===value||![...select.options].some(option=>option.value===value))continue;
        select.value=value;changed=select;
      }
      // The comparison handler reads speed, TV and quantity together.
      changed?.dispatchEvent(new Event('change',{bubbles:true}));
      if(focusCompare)requestAnimationFrame(()=>{
        const target=focus==='speed'?document.getElementById('wired-compare-speed'):tool;
        if(!target)return;
        if(target===tool)tool.setAttribute('tabindex','-1');
        target.focus({preventScroll:true});
        tool.scrollIntoView({behavior:'auto',block:'start'});
        pulse(tool);
      });
      else if(changed)pulse(tool);
    },60);
  }
  function showQuickJourney(){
    const src=params.get('src')||'';
    if(!/^home-easy(?:-|$)/.test(src))return;
    const helper=document.getElementById('rate-easy-flow');
    if(helper)helper.hidden=false;
  }
  function openRequestedTab(){
    const tab=document.querySelector('.rate-tab[data-tab="'+requested+'"]');
    const panel=document.querySelector('.rate-panel[data-panel="'+requested+'"]');
    if(!tab||!panel)return;
    showQuickJourney();
    tab.click();
    setTimeout(()=>{restoreSelection();restoreMvnoLowData();restoreMobilePurpose();restoreMobileDirect();restoreInternetQuick();},120);
    if(requested!=='mobile'&&!(requested==='internet'&&['speed','compare'].includes(params.get('qfocus'))))requestAnimationFrame(()=>{
      const mvnoAnchor=location.hash.slice(1);
      const feature=requested==='mvno'&&['freet-postpaid-feature','eyagi-postpaid-feature','mvno-online-choose','mvno-other-feature'].includes(mvnoAnchor)
        ?document.getElementById(mvnoAnchor):null;
      const target=feature||panel;
      if(mvnoAnchor==='mvno-other-feature'&&feature){
        const comparison=feature.querySelector('#mvno-other-disclosure');
        if(comparison)comparison.open=true;
      }
      if(feature){
        feature.setAttribute('tabindex','-1');
        feature.focus({preventScroll:true});
      }
      target.scrollIntoView({behavior:'auto',block:'start'});
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',openRequestedTab,{once:true});
  else openRequestedTab();
})();
