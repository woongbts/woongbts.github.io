(() => {
'use strict';
const product=document.getElementById('visit-product');
const detail=document.getElementById('visit-detail');
const message=document.getElementById('visit-status');
const copy=document.getElementById('visit-copy');
const back=document.getElementById('visit-return');
let choice=null;
try{
 const selection=new URLSearchParams(location.search).get('selection');
 const saved=JSON.parse(sessionStorage.getItem('wb_visit_selection_v1')||'null');
 if(selection&&saved?.handoff_id===selection)choice=saved;
}catch{}
if(choice&&typeof choice==='object'&&String(choice.product_name||'').trim()){
  if(copy)copy.hidden=false;
  if(back&&typeof choice.return_url==='string'){
   try{
    const target=new URL(choice.return_url,location.origin);
    if(target.origin===location.origin&&target.pathname==='/rates.html'&&['mobile','mvno','internet','studyphone','prepaid'].includes(target.searchParams.get('tab'))){
     back.href=target.pathname+target.search+target.hash;
     back.hidden=false;
     if(choice.restore_history&&history.length>1){
      const ref=new URL(document.referrer);
      if(ref.origin===location.origin&&ref.pathname==='/rates.html')back.addEventListener('click',event=>{
       if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
       event.preventDefault();history.back();
      });
     }
    }
   }catch{}
  }
  product.textContent=String(choice.product_name).slice(0,150);
  detail.textContent=[choice.provider,choice.detail,choice.monthly!=null&&Number.isFinite(Number(choice.monthly))?'예상 월요금: '+Number(choice.monthly).toLocaleString('ko-KR')+'원':''].filter(Boolean).join('\n')||'상품을 확인한 뒤 매장에서 상담해 드립니다.';
}
const text=()=>{
 const result=['[웅비통신 방문 상담 예약]','상품: '+product.textContent,
  detail.textContent==='매장에서 상담할 상품을 함께 알려주세요.'?'':detail.textContent,
  '※ 최신 가격·재고·가입조건은 방문 전 최종 확인'].filter(Boolean).join('\n');
 return result;
};
copy?.addEventListener('click',async ()=>{
 try{await navigator.clipboard.writeText(text());message.textContent='선택한 조건이 복사됐어요. 네이버 예약 요청사항에 붙여넣으세요.';}
 catch{message.textContent='기기에서 복사를 허용하지 않았어요. 위 내용을 직접 참고하여 예약해 주세요.';}
});
const booking=document.getElementById('visit-book');
if(booking){
 booking.dataset.bookingCategory=String(choice?.category||'visit');
 booking.dataset.bookingProductId=String(choice?.product_id||'');
}
})();
