(()=>{
'use strict';
const open=document.getElementById('wb-search-open'),dialog=document.getElementById('wb-search-dialog'),input=document.getElementById('wb-search-input'),results=document.getElementById('wb-search-results'),status=document.getElementById('wb-search-status');
if(!open||!dialog||!input||!results||!status)return;
const norm=x=>String(x||'').normalize('NFKC').toLowerCase().replace(/[\s_-]+/g,'');
const rate=(params)=>'/rates.html?'+new URLSearchParams(params).toString();
const entries=[
['휴대폰 기종·요금 계산','스마트폰 갤럭시 아이폰 공시지원금 선택약정','/rates.html?tab=mobile&mode=direct','휴대폰'],
['부모님폰·효도폰','어르신 폴더폰 부모님 휴대폰 카톡만 쓰는 폰 카카오톡 전화 문자 저렴한 스마트폰','/rates.html?tab=mobile&purpose=senior','휴대폰'],
['키즈폰','어린이 초등학생','/rates.html?tab=mobile&purpose=kids','휴대폰'],
['알뜰폰 요금제·개통','프리티 이야기모바일 유심 번호이동 MVNO 카톡만 쓰는 폰 카카오톡 저렴한 요금제','/rates.html?tab=mvno','요금제'],
['선불폰 요금제·개통','선불 유심 충전','/rates.html?tab=prepaid','요금제'],
['인터넷·TV 가입','와이파이 IPTV 결합 약정 인터넷지원금','/rates.html?tab=internet','인터넷'],
['인터넷만 가입 (TV 없이)','인터넷만 티비없이 TV없이 단독 인터넷 와이파이','/rates.html?tab=internet&qt=none&qfocus=compare','인터넷'],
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
let dynamic=[],loading=null,failed=0,catalogs=0,finished=false,limit=24,filter='all',mobilePlans=[];
const carriers=['SKT','KT','LGU+'];
const capacity=d=>{const m=String(d.name||'').match(/\s+(\d+)\s*(GB|TB)\s*(?=\(|$)/i);return m?{label:m[1]+m[2].toUpperCase(),size:Number(m[1])*(m[2].toUpperCase()==='TB'?1024:1)}:null};
const family=d=>String(d.name||'').replace(/\s+\d+\s*(GB|TB)\s*(?=\(|$)/i,' ').replace(/\(NEW\)/gi,'').replace(/\s+/g,' ').trim();
const alias=x=>norm(x).replace(/갤럭시|galaxy/g,'').replace(/아이폰|iphone/g,'iphone').replace(/울트라/g,'ultra').replace(/플러스|plus/g,'+').replace(/프로맥스/g,'promax').replace(/프로/g,'pro').replace(/듀오/g,'duo').replace(/5g$/,'');
function phoneEntries(devices){
 const groups=new Map();
 for(const d of devices){
  if(!d.name||!d.id||!carriers.includes(d.carrier))continue;
  if(window.WoongbiSalePolicy?.available&&!window.WoongbiSalePolicy.available(d))continue;
  if(d.carrier==='LGU+'&&/모토로라|motorola|moto /i.test([d.name,d.manufacturer,d.model,d.model_code].join(' ')))continue;
  const name=family(d),key=norm(name);
  if(!groups.has(key))groups.set(key,{name,category:'휴대폰',kind:'phone',variants:[],keywords:''});
  const g=groups.get(key);g.variants.push(d);g.keywords+=' '+[d.name,d.model,d.model_code,d.manufacturer,d.source_name,d.carrier].join(' ');
 }
 return [...groups.values()];
}
function quoteExample(d){
 const plans=mobilePlans.filter(p=>p.id&&p.carrier===d.carrier&&Number(p.monthly_fee)>0&&(window.WoongbiPlanEligibility?.allowed?.(p)??(!p.age_limit||p.age_limit==='ALL')));
 for(const j of ['번호이동','기기변경','신규가입']){
  const by=d.eligible_plan_ids_by_join_type||{}, ids=Array.isArray(by[j])?by[j]:d.eligible_plan_ids;
  if(!Array.isArray(ids)||!ids.length)continue;
  const eligible=new Set(ids);
  const compatible=plans.filter(p=>eligible.has(p.id));
  const p=window.WoongbiPlanEligibility?.budgetPlans?.(d,compatible,j)?.[0]||compatible.sort((a,b)=>Math.abs(Number(a.monthly_fee)-55000)-Math.abs(Number(b.monthly_fee)-55000)||Number(a.monthly_fee)-Number(b.monthly_fee))[0];
  if(p)return {j,d:d.id,p:p.id,m:'support',mo:'24'};
 }
 return {};
}
function phoneLinks(item,raw){
 const cap=raw.match(/(\d+)\s*(GB|TB)/i),wanted=cap?Number(cap[1])*(cap[2].toUpperCase()==='TB'?1024:1):null;
 const requested=/\bSKT\b|에스케이/i.test(raw)?'SKT':/\bKT\b|케이티/i.test(raw)?'KT':/LGU\+|LG\+|엘지|유플러스/i.test(raw)?'LGU+':'';
 return carriers.filter(c=>!requested||c===requested).map(c=>{
  const rows=item.variants.filter(d=>d.carrier===c);
  const code=rows.find(d=>[d.model_code,d.model].some(v=>v&&norm(raw)===norm(v)));
  const match=wanted?rows.filter(d=>capacity(d)?.size===wanted):rows;
  const d=code||match.find(d=>capacity(d)?.size===256)||match.slice().sort((a,b)=>(capacity(a)?.size||0)-(capacity(b)?.size||0))[0];
  return d?{label:c,href:rate({tab:'mobile',mode:'direct',src:'store-search',c,device:d.id,family:item.name,...quoteExample(d)})}:null;
 }).filter(Boolean);
}
const fetchJson=async(url,options={})=>{const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);try{const r=await fetch(url,{...options,signal:ctl.signal});if(!r.ok)throw Error('검색 데이터 '+r.status);return await r.json()}finally{clearTimeout(timer)}};
const api=(path)=>fetchJson('https://woongbi-quote-api.woongbts.workers.dev'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
function feeOf(p){const n=p.special_monthly_fee??p.monthly_fee;return n!==null&&n!==undefined&&String(n).trim()!==''&&Number.isFinite(Number(n))&&Number(n)>=0?Number(n):null}
function planEntry(p,category,href,provider=''){const fee=feeOf(p);return {name:p.name,keywords:[provider,p.carrier,p.network,p.data,p.monthly_fee,category].join(' '),href,category,fee,dataText:String(p.data||''),detail:[provider||p.carrier||p.network,fee===null?'':'월 '+fee.toLocaleString('ko-KR')+'원',p.data].filter(Boolean).join(' · ')}}
async function load(){
 if(loading)return loading;
 const add=items=>{dynamic.push(...items);render()};
 const planData=fetchJson('/data/plans.json').then(data=>{mobilePlans=Array.isArray(data.mobile_plans)?data.mobile_plans:[];return mobilePlans;});
 loading=Promise.allSettled([
 Promise.all([fetchJson('/data/catalog.json'),fetchJson('/data/devices-extra.json').catch(()=>({})),fetchJson('/data/iphone18.json').catch(()=>({})),planData.catch(()=>[])]).then(all=>{const map=new Map();all.slice(0,3).forEach(d=>(d.devices||[]).forEach(x=>map.set(x.id,x)));add(phoneEntries([...map.values()]));}),
 planData.then(plans=>add(plans.filter(p=>p.name&&p.id&&carriers.includes(p.carrier)).map(p=>planEntry(p,'통신사 요금제',rate({tab:'mobile',mode:'direct',src:'store-search',c:p.carrier,p:p.id}))))),
 fetchJson('/data/prepaid.json').then(data=>add((data.plans||[]).filter(p=>p.name&&p.id).map(p=>planEntry(p,'선불폰',rate({tab:'prepaid',pp:p.id,pprov:p.provider_id||''}),data.providers?.find(x=>x.id===p.provider_id)?.name)))),
 fetchJson('/rental/data/products.json').then(data=>add((data.products||[]).filter(p=>p.name&&p.id&&!['inactive','discontinued'].includes(p.availability)&&!/접수불가|접수중지/.test(p.name)).map(p=>({name:[p.brand,p.name].filter(Boolean).join(' '),keywords:[p.model,p.category,p.brand,({COWAY:'코웨이',CUCKOO:'쿠쿠',LG:'엘지',SK매직:'SK매직 에스케이매직'})[p.brand]||'',p.shortDescription,'렌탈'].join(' '),href:'/rental/product.html?id='+encodeURIComponent(p.id),category:'렌탈',detail:[p.category,p.model].filter(Boolean).join(' · ')})))),
 api('/catalog/mvno').then(data=>{const c=data.catalog;if(!data.ok||!c)throw Error('mvno');add((c.plans||[]).filter(p=>p.name&&p.id&&p.provider_id).map(p=>planEntry(p,'알뜰폰',rate({tab:'mvno',mp:p.id,mprov:p.provider_id}),c.providers?.find(x=>x.id===p.provider_id)?.name)));}),
 api('/quote/studyphone').then(data=>{if(!data.ok)throw Error('studyphone');add((data.items||[]).map(x=>x.plan).filter(p=>p?.name&&p.id).map(p=>planEntry(p,'공신폰',rate({tab:'studyphone',sp:p.id}))));})
 ]).then(out=>{catalogs=out.length;failed=out.filter(x=>x.status==='rejected').length;finished=true;render()});
 return loading;
}
const categoryOf=item=>item.kind==='phone'?'휴대폰':item.category==='요금제'?(item.name.includes('알뜰폰')?'알뜰폰':item.name.includes('선불폰')?'선불폰':'통신사 요금제'):item.category;
function matchScore(item,raw){
 const compact=norm(raw);
 if(/^(부모님(?:폰|휴대폰)|효도폰|어르신(?:폰|휴대폰))$/.test(compact))return item.name==='부모님폰·효도폰'?0:null;
 if(/카톡만|카카오톡만/.test(compact))return item.name==='부모님폰·효도폰'?0:item.name==='알뜰폰 요금제·개통'?1:null;
 if(/^(인터넷만|인터넷단독|tv없이인터넷|티비없이인터넷)$/.test(compact))return item.name==='인터넷만 가입 (TV 없이)'?0:null;
 const budget=compact.match(/(\d+(?:\.\d+)?)만원(이하|미만|이내|대)/)||compact.match(/(\d[\d,]*)원(이하|미만|이내|대)/);
 if(budget&&/알뜰폰|mvno/.test(compact)){if(item.category!=='알뜰폰'||item.fee==null)return null;const unit=compact.includes('만원')?10000:1,n=Number(budget[1].replace(/,/g,''))*unit;const op=budget[2];return (op==='미만'?item.fee<n:op==='대'?item.fee>=n&&item.fee<n+unit:item.fee<=n)?item.fee/100000: null;}
 if(/^(데이터무제한|무제한데이터|알뜰폰무제한|무제한알뜰폰)$/.test(compact)){if(!['알뜰폰','통신사 요금제'].includes(item.category)||(/알뜰폰/.test(compact)&&item.category!=='알뜰폰'))return null;return /무제한|unlimited|\d+(?:\.\d+)?\s*(?:Kbps|Mbps)/i.test(item.dataText||'')?0:null;}
 if(compact==='얼음정수기'){return item.category==='렌탈'&&/얼음/.test(item.name)&&/정수기/.test(item.name)?0:null;}
 const tokens=raw.split(/\s+/).filter(Boolean);
 const hay=norm(item.name+' '+item.keywords),aHay=alias(item.name+' '+item.keywords),name=norm(item.name),q=norm(raw),an=alias(item.name),aq=alias(raw);
 if(!tokens.every(t=>hay.includes(norm(t))||(alias(t)&&aHay.includes(alias(t)))))return null;
 if(item.kind==='phone'&&!phoneLinks(item,raw).length)return null;
 const core=alias(raw.replace(/\b(SKT|KT)\b|LGU\+|\d+\s*(GB|TB)/gi,'').trim());
 if(name===q||an===aq||item.kind==='phone'&&core&&an===core)return 0;
 if(item.kind==='phone'&&core&&an.startsWith(core))return 1;
 if(name.startsWith(q)||an.startsWith(aq))return 2;
 if(name.includes(q)||an.includes(aq))return 3;
 return item.kind==='phone'?4:5;
}
function link(href,label,cls){const a=document.createElement('a');a.href=href;a.textContent=label;if(cls)a.className=cls;return a;}
function render(){
 const raw=input.value.trim();
 const all=raw?[...entries,...dynamic].map(item=>({item,score:matchScore(item,raw)})).filter(x=>x.score!==null).sort((a,b)=>a.score-b.score||a.item.name.localeCompare(b.item.name,'ko')).map(x=>x.item):entries.slice(0,10);
 const seen=new Set(),unique=all.filter(item=>{const k=item.kind==='phone'?item.name:item.href;if(seen.has(k))return false;seen.add(k);return true;});
 const categories=[...new Set(unique.map(categoryOf))];
 const filters=document.getElementById('wb-search-filters');filters.replaceChildren();
 if(raw&&categories.length>1){for(const cat of ['all',...categories]){const b=document.createElement('button');b.type='button';b.textContent=cat==='all'?'전체':cat;b.setAttribute('aria-pressed',String(cat===filter));b.addEventListener('click',()=>{filter=cat;limit=24;render()});filters.append(b);}}
 if(filter!=='all'&&!categories.includes(filter))filter='all';
 const candidates=unique.filter(x=>filter==='all'||categoryOf(x)===filter);
 results.replaceChildren();
 for(const item of candidates.slice(0,limit)){
  const row=document.createElement('div');row.className='wb-search-item';
  if(item.kind==='phone'){
   const title=document.createElement('strong');title.textContent=item.name;row.append(title);
   const meta=document.createElement('small');const caps=[...new Map(item.variants.map(d=>capacity(d)).filter(Boolean).sort((a,b)=>a.size-b.size).map(x=>[x.size,x.label])).values()];meta.textContent=['휴대폰',caps.join(' / ')].filter(Boolean).join(' · ');row.append(meta);
   const actions=document.createElement('div');actions.className='wb-search-carriers';actions.setAttribute('role','group');actions.setAttribute('aria-label',item.name+' 통신사 선택');const links=phoneLinks(item,raw);
   for(const x of links)actions.append(link(x.href,x.label+' →','wb-search-carrier'));
   row.append(actions);
  }else{
   const a=link(item.href,'','wb-search-result-link');const title=document.createElement('strong');title.textContent=item.name;const small=document.createElement('small');small.textContent=[categoryOf(item),item.detail].filter(Boolean).join(' · ');a.append(title,small);row.append(a);
  }
  results.append(row);
 }
 if(candidates.length>limit){const more=document.createElement('button');more.type='button';more.className='wb-search-more';more.textContent='검색 결과 더 보기 ('+(candidates.length-limit)+'개 남음)';more.addEventListener('click',()=>{limit+=24;render()});results.append(more);}
 if(!raw)status.textContent='찾으시는 상품이나 서비스를 검색해 보세요.';
 else if(candidates.length)status.textContent='검색어: '+raw+' · '+candidates.length+'개 결과';
 else if(!finished)status.textContent='상품을 검색하고 있어요…';
 else if(failed===catalogs)status.textContent='상품 목록을 불러오지 못했어요. 아래 메뉴에서 직접 찾아보세요.';
 else if(failed)status.textContent='불러온 상품 목록에서는 일치하는 결과가 없어요. 일부 목록은 확인하지 못했어요.';
 else status.textContent='검색 결과가 없어요. 기종명 일부나 다른 검색어로 다시 찾아보세요.';
 if(!finished&&!raw)status.textContent+=' 상품 목록 불러오는 중…';
 else if(finished&&failed&&(!raw||candidates.length))status.textContent+=failed===catalogs?' 상품 목록을 불러오지 못했습니다.':' 일부 상품 목록을 불러오지 못했습니다.';
 if(raw&&finished&&!candidates.length){
  const fallback=document.createElement('nav');fallback.className='wb-search-item wb-search-no-results';fallback.setAttribute('aria-label','다른 방법으로 찾기');
  const title=document.createElement('strong');title.textContent='다른 방법으로 찾기';fallback.append(title);
  const links=document.createElement('div');links.className='wb-search-carriers';
  links.append(link('/rates.html?tab=mobile&mode=direct&src=store-search-empty','전체 기종 보기','wb-search-carrier'),link('/rates.html?tab=mvno&src=store-search-empty','알뜰폰 요금제','wb-search-carrier'),link('https://pf.kakao.com/_nWwNT/chat','카톡으로 물어보기','wb-search-carrier'));
  fallback.append(links);results.append(fallback);
 }
}
open.addEventListener('click',()=>{if(!dialog.open){dialog.showModal();input.focus();render();load();}});
document.getElementById('wb-search-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>open.focus());
input.addEventListener('input',()=>{limit=24;filter='all';render()});
document.getElementById('wb-search-form').addEventListener('submit',e=>{e.preventDefault();filter='all';limit=24;render();input.blur()});
})();