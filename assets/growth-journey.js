(()=>{
'use strict';
const KEY='wb_growth_recent_v1',TTL=30*864e5;
const read=(key)=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}};
const write=(rows)=>{try{localStorage.setItem(KEY,JSON.stringify(rows))}catch{}};
const safeURL=value=>{try{const u=new URL(value,location.origin);if(u.origin!==location.origin)return null;const p=u.pathname;if(!/^\/(?:rates\.html|direct\/|rental\/product\/[a-z0-9_.-]+\/|freet\/apply\/)$/.test(p))return null;const keys=['tab','mode','c','j','d','p','m','mo','mp','mprov','pp','pprov','sp','ic','ip','itv','itvc','iwb','imb','type','plan'];for(const k of [...u.searchParams.keys()])if(!keys.includes(k))u.searchParams.delete(k);u.hash='';return u.pathname+u.search}catch{return null}};
const record=(title,url,kind)=>{url=safeURL(url);if(!url||!title||String(title).length>150)return;const rows=read(KEY).filter(x=>x&&Date.now()-x.at<TTL),old=rows.find(x=>x.url===url);write([{title:String(title),url,kind,at:Date.now(),views:(old?.views||0)+1},...rows.filter(x=>x.url!==url)].slice(0,20));render()};
const combined=()=>{const rows=read(KEY).filter(x=>x&&Date.now()-x.at<TTL&&safeURL(x.url));for(const p of read('wb_rental_recent_v1').slice(0,8)){if(!p?.id||!p.name)continue;const url=safeURL('/rental/product/'+encodeURIComponent(p.id)+'/');if(url&&!rows.some(r=>r.url===url))rows.push({title:String(p.name).slice(0,150),url,kind:'렌탈',views:0})}return rows};
let panel;
function render(){if(!panel)return;const rows=combined();panel.hidden=!rows.length;const list=panel.querySelector('.wb-growth-links');list.replaceChildren();for(const r of rows.slice(0,6)){const a=document.createElement('a');a.href=r.url;a.textContent=r.kind+' · '+r.title;list.append(a)}const frequent=panel.querySelector('.wb-growth-frequent');frequent.replaceChildren();const top=rows.filter(r=>r.views>1).sort((a,b)=>b.views-a.views).slice(0,3);if(top.length){const title=document.createElement('strong');title.textContent='이 기기에서 자주 확인한 상품';frequent.append(title);for(const r of top){const a=document.createElement('a');a.href=r.url;a.textContent=r.title+' · '+r.views+'회';frequent.append(a)}}}
function init(){
 const anchor=document.querySelector('#quick-order')||document.querySelector('.rate-content')||document.querySelector('main');if(anchor){panel=document.createElement('section');panel.className='wb-growth-panel wb-recent-panel';panel.hidden=true;panel.innerHTML='<h3>최근 본 상품</h3><div class="wb-growth-links"></div><div class="wb-growth-frequent"></div><button type="button">기록 지우기</button><small>이 기기에서만 저장합니다. 요금은 다시 계산합니다.</small>';panel.querySelector('button').addEventListener('click',()=>{write([]);try{localStorage.removeItem('wb_rental_recent_v1')}catch{}render()});anchor.before(panel);render()}
 if(location.pathname==='/direct/')record('온라인 특가 요금제','/direct/','다이렉트');
 if(location.pathname==='/rates.html'){
  window.addEventListener('woongbi:quote-ready',e=>{const s=e.detail?.state;if(!s?.device_id||!s?.plan_id||e.detail?.current?.known!==true)return;const name=document.getElementById('device-select')?.selectedOptions[0]?.textContent||s.device_id;const c=document.getElementById('carrier')?.value||'';const url='/rates.html?'+new URLSearchParams({tab:'mobile',mode:'direct',c,j:s.join_type,d:s.device_id,p:s.plan_id,m:s.method,mo:s.months});record(name,url,'휴대폰')});
  let last='';
  window.addEventListener('woongbi:mvno-selection',()=>{const plan=document.getElementById('mvno-plan'),provider=document.getElementById('mvno-provider');if(!plan?.value||plan.value===last)return;last=plan.value;const p=plan.selectedOptions[0];record(p.textContent.split(' · ').slice(0,-1).join(' · ')||p.textContent,'/rates.html?'+new URLSearchParams({tab:'mvno',mp:plan.value,mprov:p.dataset.providerId||provider.value}),'알뜰폰')});
 }
}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init,{once:true}):init();
})();