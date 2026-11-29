(()=>{
'use strict';
const open=document.getElementById('wb-search-open'),dialog=document.getElementById('wb-search-dialog'),input=document.getElementById('wb-search-input'),results=document.getElementById('wb-search-results'),status=document.getElementById('wb-search-status');
if(!open||!dialog||!input||!results||!status)return;
const norm=x=>String(x||'').toLowerCase().replace(/[\s_-]+/g,'');
const rate=(params)=>'/rates.html?'+new URLSearchParams(params).toString();
const entries=[
['휴대폰 기종·요금 계산','스마트폰 갤럭시 아이폰 공시지원금 선택약정','/rates.html?tab=mobile&mode=direct','휴대폰'],
['부모님폰·효도폰','어르신 폴더폰','/rates.html?tab=mobile&purpose=senior','휴대폰'],
['키즈폰','어린이 초등학생','/rates.html?tab=mobile&purpose=kids','휴대폰'],
['알뜰폰 요금제·개통','프리티 유심 번호이동 MVNO','/rates.html?tab=mvno','요금제'],
['선불폰 요금제·개통','선불 유심 충전','/rates.html?tab=prepaid','요금제'],
['인터넷·TV 가입','와이파이 IPTV 결합 약정 인터넷지원금','/rates.html?tab=internet','인터넷'],
['공신폰','공부폰 수험생 학생폰','/rates.html?tab=studyphone','공신폰'],
['웅비렌탈','렌탈 가전 대여 정수기','/rental/','렌탈'],
['정수기 렌탈','얼음 냉온 직수 코웨이 SK매직','/rental/water-purifier/','렌탈'],
['공기청정기 렌탈','공청기','/rental/air-purifier/','렌탈'],
['비데 렌탈','','/rental/bidet/','렌탈'],
['안마의자 렌탈','','/rental/massage-chair/','렌탈'],
['매장 소개','웅비통신 만덕 덕천 화명','/#about','매장'],
['오시는 길','주소 위치 전화 연락처','/#location','매장'],
['손님 후기','리뷰','/#reviews','매장'],
['카톡으로 물어보기','상담 문의 카카오톡','https://pf.kakao.com/_nWwNT/chat','상담']
].map(([name,keywords,href,category])=>({name,keywords,href,category}));
let dynamic=[],loading=null,failed=0,finished=false;
const fetchJson=async url=>{const r=await fetch(url);if(!r.ok)throw Error('검색 데이터 '+r.status);return r.json()};
async function load(){
if(loading)return loading;
loading=Promise.allSettled([
fetchJson('/data/catalog.json').then(data=>{for(const d of data.devices||[]){if(!d.name||!d.id||!['SKT','KT','LGU+'].includes(d.carrier))continue; if(window.WoongbiSalePolicy?.available&&!window.WoongbiSalePolicy.available(d))continue;if(d.carrier==='LGU+'&&/모토로라|motorola|moto /i.test([d.name,d.manufacturer,d.model,d.model_code].join(' ')))continue;dynamic.push({name:d.name,keywords:[d.model,d.model_code,d.manufacturer,d.source_name,d.carrier,'휴대폰'].join(' '),href:rate({tab:'mobile',mode:'direct',c:d.carrier,q:d.name}),category:'휴대폰 · '+d.carrier});}}),
fetchJson('/data/plans.json').then(data=>{for(const p of data.mobile_plans||[]){if(!p.name||!p.id||!p.carrier)continue;dynamic.push({name:p.name,keywords:p.carrier+' 요금제 '+(p.monthly_fee||''),href:rate({tab:'mobile',mode:'direct',c:p.carrier,p:p.id}),category:'요금제 · '+p.carrier});}}),
fetchJson('/data/prepaid.json').then(data=>{for(const p of data.plans||[]){if(!p.name||!p.id)continue;dynamic.push({name:p.name,keywords:'선불폰 '+p.network+' '+(p.monthly_fee||''),href:rate({tab:'prepaid',pp:p.id,pprov:p.provider_id||''}),category:'선불폰'});}}),
fetchJson('/rental/data/products.json').then(data=>{for(const p of data.products||[]){if(!p.name||!p.id||p.availability==='inactive'||p.availability==='discontinued')continue;dynamic.push({name:[p.brand,p.name].filter(Boolean).join(' '),keywords:[p.model,p.category,p.brand,p.shortDescription,'렌탈'].join(' '),href:'/rental/product.html?id='+encodeURIComponent(p.id),category:'렌탈 · '+(p.category||'가전')});}})
]).then(out=>{failed=out.filter(x=>x.status==='rejected').length;finished=true;render();});
return loading;
}
function render(){
 const raw=input.value.trim(),tokens=raw.split(/\s+/).filter(Boolean).map(norm);
 const matches=item=>tokens.every(t=>norm(item.name+' '+item.keywords).includes(t));
 const score=item=>norm(item.name)===norm(raw)?0:norm(item.name).startsWith(norm(raw))?1:norm(item.name).includes(norm(raw))?2:3;
 const candidates=raw?[...entries,...dynamic].filter(matches).sort((a,b)=>score(a)-score(b)):entries.slice(0,10);
 const seen=new Set(),selected=[],counts={};
 for(const item of candidates){const key=item.name+'|'+item.category;if(seen.has(key))continue;seen.add(key);const category=item.category.split(' · ')[0];if((counts[category]||0)>=8)continue;counts[category]=(counts[category]||0)+1;selected.push(item);if(selected.length>=24)break;}
 results.replaceChildren();
 for(const item of selected){const a=document.createElement('a');a.href=item.href;const title=document.createElement('strong');title.textContent=item.name;const small=document.createElement('small');small.textContent=item.category;a.append(title,small);results.append(a);}
 status.textContent=raw?(selected.length?(selected.length+'개 결과'+(candidates.length>selected.length?' · 검색어를 더 입력하면 좁힐 수 있어요.':'')):'검색 결과가 없어요. 다른 기종명이나 상품명을 입력해 주세요.'):'찾으시는 상품이나 서비스를 검색해 보세요.';
 if(!finished)status.textContent+=' 상품 목록 불러오는 중…';else if(failed)status.textContent+=' 일부 상품 데이터는 불러오지 못했습니다.';
}
open.addEventListener('click',()=>{if(!dialog.open){dialog.showModal();input.focus();render();load();}});
document.getElementById('wb-search-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>open.focus());
input.addEventListener('input',render);
document.getElementById('wb-search-form').addEventListener('submit',e=>{e.preventDefault();render();results.querySelector('a')?.focus()});
})();