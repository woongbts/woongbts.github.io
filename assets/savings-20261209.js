(()=>{
'use strict';
const won=n=>Math.abs(n).toLocaleString('ko-KR')+'원';
const amount=s=>/^\d+$/.test(String(s??'').trim())?Number(s):null;
const rendered=s=>/^\s*\d[\d,]*원\s*$/.test(s||'')?Number(s.replace(/[^\d]/g,'')):null;
for(const root of document.querySelectorAll('[data-saving-kind]')){
 const kind=root.dataset.savingKind, input=root.querySelector('[data-saving-input]'),out=root.querySelector('[data-saving-result]'),source=document.getElementById(kind==='mvno'?'mvno-price-breakdown':'internet-total');
 const refresh=()=>{
  const current=kind==='mvno'?amount(source.dataset.current):rendered(source.textContent);
  root.hidden=current===null;out.replaceChildren();if(current===null||input.value.trim()==='')return;
  const old=amount(input.value);if(old===null||old>10000000)return;
  const line=(label,delta)=>{const p=document.createElement('p');p.textContent=label+' '+(delta===0?'동일':won(delta)+(delta>0?' 절약':' 추가 부담'));out.append(p)};
  line('현재 등록 월요금 기준',old-current);
  if(kind==='mvno'){
   const avg=amount(source.dataset.average12);
   if(avg!==null){line('첫 12개월 월평균 기준',old-avg);const total=amount(source.dataset.firstYear);if(total!==null)line('첫 12개월 합계 기준',12*old-total)}else{const p=document.createElement('small');p.textContent='할인 종료 후 요금이 확인되지 않아 연간 비교는 표시하지 않습니다.';out.append(p)}
  }else line('12개월 동일 조건 유지 시',12*(old-current));
 };
 input.addEventListener('input',refresh);new MutationObserver(refresh).observe(source,{attributes:kind==='mvno',childList:true,subtree:true,characterData:true});refresh();
}
})();