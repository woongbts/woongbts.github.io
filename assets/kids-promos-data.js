(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const VERSION='yearend-20261226-kids-conversion1';
  // 2026-12-23 U+키즈폰 무너에디션3(SM-A175N-M3, 출시 2026-12-23) 특가: 동기화되는 data/kids-promos.json 은 그대로 두고
  // 매장 확인 조건(2026-12-23 공시지원금 기준)을 화면 정책으로 덮어쓴다.
  const POLICY_OVERRIDES={
    pocketpiece:{active:false},
    pompompurin:{age:'가입일 기준 만 12세 이하',plan:'키즈28',planFee:28000,monthly:28000,data:'3GB + 400Kbps 무제한',voice:'무제한',sms:'기본 제공',video:'100분',method:'공시지원',discount:0,publicSupport:305000,extraSupport:44800,benefits:['안심박스 제공','영상·부가통화 100분','기본 데이터 소진 후 400Kbps 무제한','신규가입 한정 행사']},
    mooner2:{name:'U+키즈폰 무너에디션3',model:'SM-A175N-M3',price:352000,age:'가입일 기준 만 12세 이하',plan:'LTE 키즈 22(만 12세 이하)',planFee:22000,monthly:22000,data:'700MB + 400Kbps 무제한',voice:'60분(망내 2회선 무제한)',sms:'무제한',video:'0분',method:'공시지원',discount:0,publicSupport:312000,extraSupport:40000,benefits:['무너 18인치 캐리어·네임택·말랑이·키캡·캐릭터 스티커 기본 구성','키위가드 무료(만 13세 미만 · AI 유해 이미지 감지·위치/이동경로·안심지역)','교보 EBOOK+러니·수학대왕+과학동아 각 3개월 무료 이용권','키즈다·토키 각 6개월 무료','음성 망내 2회선 무제한','기본 데이터 소진 후 400Kbps 무제한','키즈 요금제는 데이터 받기만 가능','신규가입 한정 행사']}
  };
  const applyPolicy=d=>{const o=POLICY_OVERRIDES[d.key];return o?{...d,...o,benefits:Array.isArray(o.benefits)?o.benefits.slice():(d.benefits||[])}:d};
  // 신년 특가 카드 링크(?c=KT / ?c=LGU+)로 들어오면 해당 통신사 키즈폰을 먼저 보여준다.
  const urlCarrier=(()=>{try{const p=new URLSearchParams(location.search);return p.get('kcarrier')||p.get('c')||''}catch{return''}})();
  if(['SKT','KT','LGU+'].includes(urlCarrier)){const sc=$('purpose-carrier');if(sc&&[...sc.options].some(o=>o.value===urlCarrier))sc.value=urlCarrier;}
  let deals=[];
  const won=v=>Number(v||0).toLocaleString('ko-KR')+'원';
  // 신년 키즈폰 대표 노출 순서: 1순위 LG U+ U+키즈폰 무너에디션3 → 2순위 KT 폼폼푸린 키즈폰
  const DISPLAY_ORDER={mooner2:0,pompompurin:1};
  const kidsActive=()=>document.querySelector('[data-purpose-category="kids"]')?.classList.contains('active');
  function imageFor(d){try{return window.woongbiDeviceImage?.({name:d.name,model_code:d.model})||''}catch{return''}}
  function line(label,value,cls=''){const row=document.createElement('div');if(cls)row.className=cls;const a=document.createElement('span'),b=document.createElement('b');a.textContent=label;b.textContent=value;row.append(a,b);return row}
  function consultText(d){return [
    '[웅비통신 키즈폰 특가 상담]','통신사: '+d.carrier,'가입유형: 신규가입','기종: '+d.name+' ('+d.model+')','출고가: '+won(d.price),
    '요금제: '+d.plan+' / '+won(d.planFee),'데이터: '+d.data,'통화: '+d.voice,'문자: '+d.sms,'영상·부가통화: '+d.video,
    '할인/지원 기준: '+d.method,d.discount?'선택약정 월 할인: -'+won(d.discount):'',d.publicSupport?'공시지원금: -'+won(d.publicSupport):'',
    d.extraSupport?'추가지원금: -'+won(d.extraSupport):'','기기값: 0원 행사','예상 월 납부액: '+won(d.monthly),'가입조건: '+d.age,
    '주요 안내: '+(d.benefits||[]).join(' · '),'※ 신규가입 한정 · 재고·지원금·프로모션 및 가입 자격과 필요한 서류는 상담 시점에 최종 확인합니다.'
  ].filter(Boolean).join('\n')}
  function render(){
    if(!kidsActive()||!deals.length)return;
    const box=$('purpose-results');if(!box)return;
    const join=$('purpose-join');if(join)join.value='신규가입';
    const note=$('purpose-category-note');
    if(note)note.textContent='신규가입 한정 키즈폰 신년 특가입니다. LG U+ U+키즈폰 무너에디션3(LTE 키즈 22, 월 22,000원 · 출고가 352,000원 · 공시지원 312,000원 + 추가지원 40,000원 · 무너 18인치 캐리어 등 기본 구성품 포함)와 KT 폼폼푸린 키즈폰(키즈28, 월 28,000원) 모두 공시지원금과 추가지원금을 반영한 기기값 0원 조건으로 월 22,000원~28,000원입니다. 데이터·통화·문자·영상/부가통화와 할인·지원 조건은 최신 정책 기준입니다. 재고와 최종 행사 조건은 상담 시점에 다시 확인합니다.';
    const carrier=$('purpose-carrier')?.value||'all';
    const rows=deals.filter(d=>d.active!==false&&(carrier==='all'||d.carrier===carrier)).sort((a,b)=>(DISPLAY_ORDER[a.key]??99)-(DISPLAY_ORDER[b.key]??99));
    box.innerHTML='';
    if(!rows.length){box.innerHTML='<p>선택한 통신사의 키즈폰 특가가 없습니다.</p>';return}
    rows.forEach(d=>{
      const card=document.createElement('article');card.className='purpose-card kids-sale-card';card.dataset.kidsPolicyVersion=VERSION;
      const top=document.createElement('div');top.className='purpose-card-top';const badge=document.createElement('span'),sale=document.createElement('small');badge.textContent=d.carrier+' · 신규가입';sale.textContent='특가';top.append(badge,sale);
      const name=document.createElement('strong');name.textContent=d.name;
      const imgUrl=imageFor(d),imageFrame=imgUrl?document.createElement('div'):null;
      if(imageFrame){imageFrame.className='device-card-image purpose-device-image';const img=document.createElement('img');img.src=imgUrl;img.alt=d.name;img.loading='lazy';img.decoding='async';imageFrame.append(img)}
      const plan=document.createElement('em');plan.textContent=d.plan;
      const promo=document.createElement('div');promo.className='kids-zero-deal';promo.innerHTML='<span>특가</span><strong>기기값 0원 행사</strong><small>'+d.age+'</small>';
      const total=document.createElement('div');total.className='purpose-card-total';total.append(line('예상 월 납부액 · 신규가입 특가',won(d.monthly)));
      const amount=document.createElement('p');amount.className='quote-amount-note';amount.textContent=(d.discount?d.method+' · 월 '+won(d.discount)+' 할인':'공시지원 '+won(d.publicSupport)+' + 추가지원 '+won(d.extraSupport))+' · 실제 개통 전 최종 조건 재확인';
      const specs=document.createElement('div');specs.className='wb-v2-specs kids-policy-specs';
      [['데이터',d.data],['통화',d.voice],['문자',d.sms],['영상·부가',d.video]].forEach(([l,v])=>{const item=document.createElement('span'),s=document.createElement('small'),b=document.createElement('b');s.textContent=l;b.textContent=v;item.append(s,b);specs.append(item)});
      const details=document.createElement('details');details.className='recommend-details kids-policy-details';const summary=document.createElement('summary');summary.textContent='요금·지원·제공량 자세히 보기';const body=document.createElement('div');body.className='recommend-details-body';const detail=document.createElement('div');detail.className='purpose-card-detail kids-policy-lines';
      detail.append(line('출고가',won(d.price)),line('요금제 기본료',won(d.planFee)),line('월 통신요금',won(d.monthly)),line('데이터',d.data),line('통화',d.voice),line('문자',d.sms),line('영상·부가통화',d.video));
      if(d.discount)detail.append(line('선택약정 월 할인','-'+won(d.discount)));if(d.publicSupport)detail.append(line('공시지원금','-'+won(d.publicSupport)));if(d.extraSupport)detail.append(line('추가지원금','-'+won(d.extraSupport)));detail.append(line('기기값','0원','kids-device-zero'));
      const cond=document.createElement('div');cond.className='purpose-method-compare kids-sale-condition kids-policy-notes';const ct=document.createElement('strong');ct.textContent='가입·이용 조건';const ul=document.createElement('ul');[d.age,...(d.benefits||[]),'재고·지원금·프로모션은 상담 시 최종 확인'].forEach(x=>{const li=document.createElement('li');li.textContent=x;ul.append(li)});cond.append(ct,ul);
      const best=document.createElement('div');best.className='purpose-best';best.textContent='기기값 0원 행사 · '+d.plan+' 기준 월 '+won(d.monthly);body.append(detail,cond,best);details.append(summary,body);
      const actions=document.createElement('div');actions.className='purpose-card-actions';const consult=document.createElement('button');consult.type='button';consult.className='primary';consult.style.gridColumn='1 / -1';consult.textContent='견적 복사하고 카톡 상담';consult.addEventListener('click',()=>{try{window.woongbiTrackConversion?.('kids_promo_consult',{product_id:'kids-promo-'+d.key,category:'kids'});}catch{}const text=consultText(d);if(window.WoongbiQuoteHandoff?.open)window.WoongbiQuoteHandoff.open(text);else navigator.clipboard?.writeText?.(text)});const visit=document.createElement('a');visit.className='kids-visit-link';visit.href='https://naver.me/xLNYT8fk';visit.target='_blank';visit.rel='noopener noreferrer';visit.textContent='매장 위치 보기 ↗';actions.append(consult,visit);
      card.append(top);if(imageFrame)card.append(imageFrame);card.append(name,plan,promo,total,amount,specs,details,actions);box.append(card);
    });
  }
  function ensure(){if(!kidsActive()||!deals.length)return;const box=$('purpose-results');if(!box)return;const cards=[...box.querySelectorAll('.kids-sale-card')];if(!cards.length||cards.some(c=>c.dataset.kidsPolicyVersion!==VERSION)||[...box.querySelectorAll('.wb-v2-specs b')].some(el=>/확인\s*필요/.test(el.textContent||'')))render()}
  fetch('/data/kids-promos.json',{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(data=>{deals=(data.products||[]).filter(Boolean).map(applyPolicy);render();}).catch(()=>{});
  document.querySelectorAll('[data-purpose-category]').forEach(btn=>btn.addEventListener('click',()=>{if(btn.dataset.purposeCategory==='kids')setTimeout(render,0)}));
  ['purpose-carrier','purpose-join'].forEach(id=>$(id)?.addEventListener('change',()=>{if(kidsActive())setTimeout(render,0)}));
  const target=$('purpose-results');if(target)new MutationObserver(()=>queueMicrotask(ensure)).observe(target,{childList:true,subtree:true,characterData:true});
  window.addEventListener('woongbi:quote-ready',ensure);
})();