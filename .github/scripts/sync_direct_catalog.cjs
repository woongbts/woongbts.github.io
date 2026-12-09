'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number(n).toLocaleString('ko-KR')+'원';
function parse(text){
 const lines=text.split(/\r?\n/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
 const totals=lines.filter(x=>/^총\s*[\d,]+개$/.test(x));assert.equal(totals.length,1,'official catalog count missing/ambiguous');
 const count=Number(totals[0].replace(/\D/g,''));assert(count>0&&count<=250,'unexpected count');
 const header=/^(SKT|KT|LGU\+)\s*(평생|\d+개월)\s*할인(?:인터넷 결합)?$/;
 const starts=lines.map((x,i)=>header.test(x)?i:-1).filter(i=>i>=0);
 assert.equal(starts.length,count,'partial catalog: expected '+count+', read '+starts.length);
 const plans=starts.map((at,i)=>{
  const a=lines.slice(at,starts[i+1]??lines.length);const [,net,period]=a[0].match(header);
  const name=a[1],data=a[2];assert(name&&/^[\d.]+\s*(?:GB|MB)|^매일\s*[\d.]+\s*GB|^무제한/.test(data),'missing data '+name);
  const idx=a.map((v,j)=>/^월\s*[\d,]+원$/.test(v)?j:-1).filter(j=>j>=0);assert.equal(idx.length,2,'price structure changed '+name);
  const list=Number(a[idx[0]].replace(/\D/g,'')),price=Number(a[idx[1]].replace(/\D/g,''));assert(Number.isSafeInteger(price)&&price>=0&&list>=price,'invalid price '+name);
  const duration=period==='평생'?null:Number(period.replace(/\D/g,''));
  const ends=a.filter(v=>/^\d+개월\s*후\s*[\d,]+원$/.test(v));assert.equal(ends.length,duration===null?0:1,'missing/ambiguous after price '+name);
  let after=price;if(duration!==null){const m=ends[0].match(/^(\d+)개월\s*후\s*([\d,]+)원$/);assert.equal(Number(m[1]),duration,'duration mismatch '+name);after=Number(m[2].replace(/,/g,''));}
  const speedLines=a.filter(v=>/^소진 후 최대 \d+(?:\.\d+)?\s*(?:k|m)bps/i.test(v));assert(speedLines.length<=1,'ambiguous speed '+name);
  const m=speedLines[0]?.match(/(\d+(?:\.\d+)?)\s*([km])bps/i);const qos=m?m[1]+(m[2].toLowerCase()==='k'?'Kbps':'Mbps'):'';
  const gbMatch=data.match(/(\d+(?:\.\d+)?)\s*(GB|MB)/i);const gb=gbMatch?Number(gbMatch[1])*(gbMatch[2].toUpperCase()==='MB'?1/1024:1):0;
  const average12=Math.round(duration===null?price:(Math.min(12,duration)*price+Math.max(0,12-duration)*after)/12);
  const details=a.slice(3,idx[0]).filter(v=>v!==speedLines[0]&&v!=='유의사항');
  const extras=a.slice(idx[1]+1).filter(v=>/인터넷.*결합/.test(v));
  return {id:crypto.createHash('sha256').update(net+'|'+name+'|'+period).digest('hex').slice(0,16),net:net==='LGU+'?'LG U+':net,period,duration,name,data,qos,gb,price,after,average12,details,extras};
 });
 assert.equal(new Set(plans.map(p=>p.id)).size,count,'duplicate official plans');
 return plans;
}
const href='https://www.eyagi.co.kr/shop/agent/postpaid.php?tag=event&amp;agent_code=GHS0251';
function card(p){return '<article class="plan" data-average12="'+p.average12+'" data-qos="'+esc(p.qos)+'" data-price="'+p.price+'" data-gb="'+p.gb+'" data-net="'+esc(p.net)+'"><div class="tags"><span>'+esc(p.net)+'망</span><span>'+esc(p.period)+' 할인</span></div><h3>'+esc(p.name)+'</h3><strong class="data">'+esc(p.data)+'</strong>'+(p.qos?'<p class="wb-average">QoS: 소진 후 최대 '+esc(p.qos)+'</p>':'')+'<p>'+esc(p.details.join(' · '))+'</p><div class="cost"><span class="price-period">'+(p.duration===null?'평생 할인':'첫 '+p.duration+'개월')+'</span><strong>월 '+money(p.price)+'</strong><div class="after-price"><span>'+(p.duration===null?'평생 할인 유지 기준':p.duration+'개월 뒤 ('+(p.duration+1)+'개월 차부터)')+'</span><b>월 '+money(p.after)+'</b></div>'+p.extras.map(x=>'<small>'+esc(x)+'</small>').join('')+'</div><p class="wb-average">12개월 월평균 <strong>'+money(p.average12)+'</strong><small> · 등록 조건 유지 가정, 유심비 등 별도</small></p><a class="btn secondary outbound" data-plan="eyagi-'+p.id+'" href="'+href+'">공식 가입 페이지 →</a></article>'}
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
if(require.main===module){const snap=JSON.parse(fs.readFileSync('/tmp/eyagi-source.json','utf8'));const plans=parse(snap.snapshot.text);const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());publish(plans,date);console.log('DIRECT CATALOG VERIFIED: '+plans.length+' complete plans · '+date);}
module.exports={parse,card};
