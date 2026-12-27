'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
// Verified 2026-12-20 from the official partner page plan script (comm_code + mno_gubun per plan name/net);
// preview URLs use the partner page's own ReJoin/userType.php?offset_type=02&comm_code=...&agent_code=GHS0251 link pattern.
const DEEP_LINKS={
 'LGU+|이야기 라이트 4.5GB+':['LPZ0012222','LGT'],
 'LGU+|이야기 라이트 100분6GB+':['LPZ7101090','LGT'],
 'SKT|5G 함께이야기해S (200분+6GB)':['PC0NB00201','SKT'],
 'LGU+|이야기 라이트 200분6GB+':['LPZ0012231','LGT'],
 'SKT|5G 함께이야기해S (200분+10GB)':['PC0NB00200','SKT'],
 'KT|이야기K 5G 안심 6GB+':['PL232N267','KT'],
 'SKT|함께이야기해S 무한 20GB':['PC0NB00232','SKT'],
 'SKT|5G 함께이야기해S 무한 20GB':['PC0NB00234','SKT'],
 'SKT|이야기 스탠다드S 11GB+':['PC0NB00214','SKT'],
 'KT|이야기K 데이터 11GB':['PL234O663','KT'],
 'KT|이야기K 5G 안심 8GB+':['PL232N268','KT'],
 'KT|이야기K 5G 안심 10GB+':['PL233O455','KT'],
 'KT|이야기K 매일 5GB+':['PL234O664','KT'],
 'SKT|이야기 스페셜S 100GB+':['PC0NB00211','SKT'],
 'LGU+|이야기 스탠다드 11GB+ (24개월)':['LPZ1000875','LGT'],
 'SKT|5G 함께이야기해S (500분+30GB)':['PC0NB00204','SKT'],
 'LGU+|이야기 스페셜 매일5GB+(24개월)':['LPZ1004858','LGT'],
 'LGU+|이야기 스페셜 100GB+(24개월)':['LPZ7100605','LGT'],
 'KT|이야기K 데이터 10GB':['PL19AS361','KT'],
 'SKT|5G 이야기 무한 110GB':['PC0NB00182','SKT'],
 'SKT|5G 이야기 무한 200GB':['PC0NB00117','SKT'],
 'KT|이야기K 5G 스페셜(지니뮤직)':['PL235P941','KT']
};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number(n).toLocaleString('ko-KR')+'원';
function readAmount(value,label){const raw=String(value).replace(/^월\s*/,'').replace(/원$/,'');assert(/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw),'invalid '+label+' format');const n=Number(raw.replace(/,/g,''));assert(Number.isSafeInteger(n)&&n>=0,'invalid '+label);return n;}
function parse(text){
 const lines=text.split(/\r?\n/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
 const totals=lines.filter(x=>/^총\s*[\d,]+개$/.test(x));assert.equal(totals.length,1,'official catalog count missing/ambiguous');
 const count=readAmount(totals[0].replace(/^총\s*/,'').replace(/개$/,''),'catalog count');assert(count>0&&count<=250,'unexpected count');
 const header=/^(SKT|KT|LGU\+)\s*(평생|\d+개월)\s*할인(?:인터넷 결합)?$/;
 const starts=lines.map((x,i)=>header.test(x)?i:-1).filter(i=>i>=0);
 assert.equal(starts.length,count,'partial catalog: expected '+count+', read '+starts.length);
 const plans=starts.map((at,i)=>{
  const a=lines.slice(at,starts[i+1]??lines.length);const [,net,period]=a[0].match(header);
  const name=a[1],data=a[2];assert(name&&/^[\d.]+\s*(?:GB|MB)|^매일\s*[\d.]+\s*GB|^무제한/.test(data),'missing data '+name);
  const idx=a.map((v,j)=>/^월\s*[\d,]+원$/.test(v)?j:-1).filter(j=>j>=0);assert.equal(idx.length,2,'price structure changed '+name);
  const list=readAmount(a[idx[0]],'list price '+name),price=readAmount(a[idx[1]],'promo price '+name);assert(Number.isSafeInteger(list)&&Number.isSafeInteger(price)&&price>=0&&list>=price,'invalid price '+name);
  const duration=period==='평생'?null:Number(period.replace(/\D/g,''));assert(duration===null||Number.isSafeInteger(duration)&&duration>0,'invalid discount duration '+name);
  const ends=a.filter(v=>/^\d+개월\s*후\s*[\d,]+원$/.test(v));assert.equal(ends.length,duration===null?0:1,'missing/ambiguous after price '+name);
  let after=price;if(duration!==null){const m=ends[0].match(/^(\d+)개월\s*후\s*([\d,]+)원$/);assert.equal(Number(m[1]),duration,'duration mismatch '+name);after=readAmount(m[2],'after price '+name);assert(Number.isSafeInteger(after)&&after>=price,'invalid after price '+name);}
  const speedLines=a.filter(v=>/^소진 후 최대 \d+(?:\.\d+)?\s*(?:k|m)bps/i.test(v));assert(speedLines.length<=1,'ambiguous speed '+name);
  const m=speedLines[0]?.match(/(\d+(?:\.\d+)?)\s*([km])bps/i);const qos=m?m[1]+(m[2].toLowerCase()==='k'?'Kbps':'Mbps'):'';
  const gbMatch=data.match(/(\d+(?:\.\d+)?)\s*(GB|MB)/i);const gb=gbMatch?Number(gbMatch[1])*(gbMatch[2].toUpperCase()==='MB'?1/1024:1):0;
  const average12=Math.round(duration===null?price:(Math.min(12,duration)*price+Math.max(0,12-duration)*after)/12);
  const details=a.slice(3,idx[0]).filter(v=>v!==speedLines[0]&&v!=='유의사항');
  const extras=a.slice(idx[1]+1).filter(v=>/인터넷.*결합/.test(v));
  const netName=net==='LGU+'?'LG U+':net;
  const deep=DEEP_LINKS[net+'|'+name];
  return {id:crypto.createHash('sha256').update(net+'|'+name+'|'+period).digest('hex').slice(0,16),net:netName,period,duration,name,data,qos,gb,price,after,average12,details,extras,...(deep?{comm_code:deep[0],mno_gubun:deep[1]}:{})};
 });
 assert.equal(new Set(plans.map(p=>p.id)).size,count,'duplicate official plans');
 return plans;
}

const SOURCE_URL='https://www.eyagi.co.kr/shop/agent/postpaid.php?tag=event&agent_code=GHS0251';
function sourceNavigation(url,httpStatus){
  try{
    const u=new URL(url);
    const expected=new URL(SOURCE_URL);
    const sameSource=u.origin===expected.origin&&u.pathname===expected.pathname&&u.searchParams.size===2&&u.searchParams.getAll('tag').length===1&&u.searchParams.get('tag')==='event'&&u.searchParams.getAll('agent_code').length===1&&u.searchParams.get('agent_code')==='GHS0251';
    return {httpStatus,host:u.host,path:u.pathname,sameSource};
  }catch{return {httpStatus,host:null,path:null,sameSource:false};}
}
// Match explicit denial/challenge before deciding a response is a transient outage.
const DENIAL=/access denied|request blocked|automated (?:traffic|requests)|verify (?:that )?you are human|captcha|too many requests|접근이 (?:차단|제한)|자동화된 접근|보안문자/i;
const UNAVAILABLE=/service is temporarily unavailable|service unavailable|일시적으로 서비스를 이용할 수 없|서비스가 일시적으로|잠시 후 다시 (?:시도|이용)/i;
function assessCapture(capture){
  const nav=capture?.navigation;
  const observedText=String(capture?.snapshot?.text??'');
  const reject=(kind,message,retryable=false)=>({kind,message,retryable});
  if(nav?.httpStatus===401||nav?.httpStatus===403||nav?.httpStatus===429||DENIAL.test(observedText))return reject('access_denied','access/rate-limit/challenge response; stop without retry');
  if(nav?.host&&!nav.sameSource)return reject('unexpected_destination','navigation did not finish at the exact partner catalog');
  if(capture?.captureError==='navigation_timeout'||capture?.captureError==='connection_transient')return reject('network_transient','navigation timeout or transient connection failure',true);
  if(capture?.captureError)return reject('capture_error','browser capture did not complete: '+capture.captureError);
  if(!nav?.sameSource)return reject('unexpected_destination','navigation did not finish at the exact partner catalog');
  if(nav.httpStatus>=500&&nav.httpStatus<=599)return reject('upstream_unavailable','upstream HTTP '+nav.httpStatus,true);
  if(!Number.isInteger(nav.httpStatus)||nav.httpStatus<200||nav.httpStatus>=300)return reject('unexpected_http','unexpected or unverified main document HTTP status');
  if(UNAVAILABLE.test(observedText))return reject('upstream_unavailable','upstream unavailable message in rendered page',true);
  try{
    const plans=parse(observedText);
    return {kind:'verified',message:'complete official catalog ('+plans.length+' plans)',retryable:false,plans};
  }catch(error){return reject('catalog_invalid','catalog layout/content validation failed: '+error.message);}
}
function requireVerifiedCapture(capture){
  const result=assessCapture(capture);
  assert.equal(result.kind,'verified','DIRECT CATALOG NOT UPDATED ['+result.kind+']: '+result.message);
  return result.plans;
}

const href=SOURCE_URL;
function planHref(p){return p.comm_code&&p.mno_gubun?'https://www.eyagi.co.kr/ReJoin/userType.php?offset_type=02&comm_code='+encodeURIComponent(p.comm_code)+'&mno_gubun='+encodeURIComponent(p.mno_gubun)+'&agent_code=GHS0251':href;}
function card(p){return '<article class="plan" data-qos="'+esc(p.qos)+'" data-price="'+p.price+'" data-gb="'+p.gb+'" data-net="'+esc(p.net)+'"><div class="tags"><span>'+esc(p.net)+'망</span><span>'+esc(p.period)+' 할인</span></div><h3>'+esc(p.name)+'</h3><strong class="data">'+esc(p.data)+'</strong>'+(p.qos?'<p class="wb-average">QoS(속도제한 무제한): 소진 후 최대 '+esc(p.qos)+'</p>':'')+'<p>'+esc(p.details.join(' · '))+'</p><div class="cost"><span class="price-period">'+(p.duration===null?'평생 할인':'첫 '+p.duration+'개월')+'</span><strong>월 '+money(p.price)+'</strong><div class="after-price"><span>'+(p.duration===null?'평생 할인 유지 기준':p.duration+'개월 뒤 ('+(p.duration+1)+'개월 차부터)')+'</span><b>월 '+money(p.after)+'</b></div>'+p.extras.map(x=>'<small>'+esc(x)+'</small>').join('')+'</div><a class="btn secondary outbound" data-plan="eyagi-'+p.id+'" href="'+esc(planHref(p))+'">온라인 가입신청</a></article>'}
function publish(plans,date){
 const file='direct/index.html';let html=fs.readFileSync(file,'utf8');
 const marker=/<div class="grid" id="plans">[\s\S]*?<\/article><\/div><\/div>/;
 assert(marker.test(html),'catalog markup not found');
 html=html.replace(marker,()=>'<div class="grid" id="plans">'+plans.map(card).join('\n')+'</div></div>');
 const label=date.replace(/^(\d{4})-(\d{2})-(\d{2})$/,(_,y,m,d)=>y+'년 '+Number(m)+'월 '+Number(d)+'일');
 html=html.replace(/const fresh=day==="\d{4}-\d{2}-\d{2}"/,'const fresh=day==="'+date+'"');
 html=html.replace(/<div class="warn" id="snapshot-note">[\s\S]*?<\/div>/,'<div class="warn" id="snapshot-note">'+label+' 공식 특가 '+plans.length+'개 확인 · 가입 전 공식 조건을 다시 확인해 주세요.</div>');
 html=html.replace(/<div id="expired" class="warn" hidden>[\s\S]*?<\/div>/,'<div id="expired" class="warn" hidden><strong>'+label+' 기준 참고 요금제입니다.</strong> 최신 가격 및 가입 가능 여부는 공식 가입 화면에서 확인해 주세요.</div>');
 html=html.replace(/<select id="net">[\s\S]*?<\/select>/,'<select id="net"><option value="all">전체</option>'+[...new Set(plans.map(p=>p.net))].sort().map(v=>'<option>'+esc(v)+'</option>').join('')+'</select>');
 html=html.replace(/<select id="qos">[\s\S]*?<\/select>/,'<select id="qos"><option value="all">전체</option>'+[...new Set(plans.map(p=>p.qos).filter(Boolean))].sort((a,b)=>(parseFloat(a)*(a.includes('K')?1:1000))-(parseFloat(b)*(b.includes('K')?1:1000))).map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('')+'</select>');
 html=html.replace(/<article class="faq-item"><h3><span class="q">Q\.<\/span>월 10원 특가는[\s\S]*?<\/article>/,'<article class="faq-item"><h3><span class="q">Q.</span>할인 종료 후 요금은 얼마인가요?</h3><p>상품 카드에 표시된 할인기간과 종료 후 월요금을 확인하세요. 실제 가입 시 공식 페이지의 최신 조건이 우선합니다.</p></article>');
 html=html.replace(/<noscript><p class="note">[\s\S]*?<\/p><\/noscript>/,'<noscript><p class="note">'+label+' 확인 자료이며 최신 조건은 공식 페이지에서 확인해 주세요.</p></noscript>');
 fs.writeFileSync(file,html);fs.writeFileSync('direct/catalog.json',JSON.stringify({date,source:'https://www.eyagi.co.kr/shop/agent/postpaid.php?tag=event&agent_code=GHS0251',count:plans.length,plans},null,2)+'\n');
}
function refreshCatalog(snap,date,write=publish){const plans=requireVerifiedCapture(snap);write(plans,date);return plans;}
if(require.main===module){const snap=JSON.parse(fs.readFileSync('/tmp/eyagi-source.json','utf8'));const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const plans=refreshCatalog(snap,date);console.log('DIRECT CATALOG VERIFIED: '+plans.length+' complete plans · '+date);}
module.exports={parse,card,SOURCE_URL,sourceNavigation,assessCapture,requireVerifiedCapture,refreshCatalog};
