(()=>{
'use strict';
// Recent telecom choices belong to their corresponding calculator tab.
// Rental has its own existing image-card history; never read or clear it here.
if(location.pathname!=='/rates.html')return;
const KEY='wb_growth_recent_v1',TTL=30*864e5;
const kinds={mobile:'휴대폰',mvno:'알뜰폰'};
const read=()=>{try{const x=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(x)?x:[]}catch{return []}};
const write=rows=>{try{localStorage.setItem(KEY,JSON.stringify(rows))}catch{}};
const safeURL=(value,tab)=>{try{const u=new URL(value,location.origin);if(u.origin!==location.origin||u.pathname!=='/rates.html'||u.searchParams.get('tab')!==tab)return null;const keys=tab==='mobile'?['tab','mode','c','j','d','p','m','mo']:['tab','mp','mprov'];for(const k of [...u.searchParams.keys()])if(!keys.includes(k))u.searchParams.delete(k);if(tab==='mobile'&&(!u.searchParams.get('d')||!u.searchParams.get('p')))return null;if(tab==='mvno'&&!u.searchParams.get('mp'))return null;return u.pathname+u.search}catch{return null}};
const validRows=()=>read().filter(x=>x&&typeof x.title==='string'&&Number.isFinite(x.at)&&Date.now()-x.at<TTL);
const panels=new Map();
const activeTab=()=>document.querySelector('.rate-tab.active')?.dataset.tab;
function render(tab){
 const panel=panels.get(tab);if(!panel)return;
 const rows=validRows().filter(r=>r.kind===kinds[tab]&&safeURL(r.url,tab)).slice(0,5);
 panel.hidden=!rows.length;const list=panel.querySelector('.wb-growth-links');list.replaceChildren();
 for(const r of rows){const a=document.createElement('a');a.href=safeURL(r.url,tab);a.textContent=r.title;list.append(a)}
}
function record(tab,title,url){
 url=safeURL(url,tab);if(!url||!title||String(title).length>150)return;
 const rows=validRows(),old=rows.find(x=>x.url===url);
 // Repeated quote-ready events for the same selection do not create duplicates.
 write([{title:String(title),url,kind:kinds[tab],at:Date.now(),views:(old?.views||0)+1},...rows.filter(x=>x.url!==url)].slice(0,20));render(tab);
}
function init(){
 for(const [tab,kind] of Object.entries(kinds)){
  const anchor=document.querySelector('.rate-panel[data-panel="'+tab+'"]');if(!anchor)continue;
  const panel=document.createElement('section');panel.className='wb-growth-panel wb-recent-panel';panel.dataset.recentTab=tab;panel.hidden=true;
  const head=document.createElement('div');head.className='wb-recent-head';const title=document.createElement('h3');title.textContent='최근 본 '+(tab==='mobile'?'휴대폰':'알뜰폰 요금제');const clear=document.createElement('button');clear.type='button';clear.textContent='기록 지우기';clear.addEventListener('click',()=>{write(read().filter(r=>r?.kind!==kind));render(tab)});head.append(title,clear);
  const links=document.createElement('div');links.className='wb-growth-links';
  const note=document.createElement('small');note.textContent='이 기기에만 저장 · 요금은 다시 계산합니다.';
  panel.append(head,links,note);anchor.append(panel);panels.set(tab,panel);render(tab);
 }
 window.addEventListener('woongbi:quote-ready',e=>{const s=e.detail?.state;if(activeTab()!=='mobile'||!s?.device_id||!s?.plan_id||e.detail?.current?.known!==true)return;const name=document.getElementById('device-select')?.selectedOptions[0]?.textContent||s.device_id;const c=document.getElementById('carrier')?.value||'';record('mobile',name,'/rates.html?'+new URLSearchParams({tab:'mobile',mode:'direct',c,j:s.join_type,d:s.device_id,p:s.plan_id,m:s.method,mo:s.months}))});
 let last='';
 window.addEventListener('woongbi:mvno-selection',()=>{const plan=document.getElementById('mvno-plan'),provider=document.getElementById('mvno-provider');if(activeTab()!=='mvno'||!plan?.value||plan.value===last)return;last=plan.value;const p=plan.selectedOptions[0];if(!p)return;record('mvno',p.textContent.split(' · ').slice(0,-1).join(' · ')||p.textContent,'/rates.html?'+new URLSearchParams({tab:'mvno',mp:plan.value,mprov:p.dataset.providerId||provider?.value||'all'}))});
}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init,{once:true}):init();
})();