(()=>{
'use strict';
const open=document.getElementById('wb-search-open'),dialog=document.getElementById('wb-search-dialog'),input=document.getElementById('wb-search-input'),results=document.getElementById('wb-search-results'),status=document.getElementById('wb-search-status');
if(!open||!dialog||!input||!results||!status)return;

/* ------------------------------------------------------------------
 * 1. Normalisation, unit conversion and Korean consonant (초성) matching
 * ------------------------------------------------------------------ */
const CHOSUNG='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const unitNormalize=value=>String(value??'').normalize('NFKC')
  .replace(/(\d+(?:\.\d+)?)\s*(?:기가바이트|기가|gib|gb)(?![a-z])/gi,'$1GB')
  .replace(/(\d+(?:\.\d+)?)\s*(?:메가바이트|메가|mib|mb)(?![a-z])/gi,'$1MB')
  .replace(/(\d+(?:\.\d+)?)\s*(?:테라바이트|테라|tib|tb)(?![a-z])/gi,'$1TB');
// Remove spaces and punctuation that customers never type identically.
const squash=value=>unitNormalize(value).toLowerCase().replace(/[\u1100-\u1112]/g,ch=>CHOSUNG[ch.charCodeAt(0)-0x1100]).replace(/[\s\u00a0]+/g,'').replace(/[()\[\]{}·・,./\\_\-'"“”‘’`~?!@#$%^&*=:;|<>\u200b]/g,'');
const chosungOf=value=>{let out='';for(const ch of String(value??'')){const code=ch.charCodeAt(0);if(code>=0xAC00&&code<=0xD7A3)out+=CHOSUNG[Math.floor((code-0xAC00)/588)];else if(code>=0x1100&&code<=0x1112)out+=CHOSUNG[code-0x1100];else if(/[ㄱ-ㅎ]/.test(ch))out+=ch;else if(/[a-z0-9]/.test(ch))out+=ch;}return out;};
const alias=value=>squash(value).replace(/갤럭시|galaxy/g,'').replace(/아이폰|iphone/g,'iphone').replace(/애플|apple/g,'iphone').replace(/울트라/g,'ultra').replace(/플러스|plus/g,'+').replace(/프로맥스/g,'promax').replace(/프로/g,'pro').replace(/듀오/g,'duo').replace(/5g$/,'');

const SYNONYMS={
  '효도':['부모님','어르신','시니어','효도'],'부모님':['어르신','시니어','효도','65'],'어르신':['부모님','시니어','효도','65'],'어른':['어르신','시니어','효도'],'시니어':['어르신','65'],'노인':['어르신','시니어','65'],'장년':['시니어','어르신'],
  '키즈':['어린이','키즈','초등','kids'],'어린이':['키즈','초등'],'초등':['키즈','어린이'],
  '공청기':['공기청정기'],'공기청정':['공기청정기'],'와이파이':['인터넷','와이파이','wifi'],'wifi':['와이파이','인터넷'],'티비':['tv','iptv','텔레비전'],'tv':['티비','iptv','텔레비전'],
  '핸드폰':['휴대폰'],'폰':['휴대폰'],'스마트폰':['휴대폰'],'아이폰':['아이폰','iphone','apple'],'iphone':['아이폰','iphone'],'애플':['아이폰','iphone','apple'],'갤럭시':['갤럭시','galaxy'],'galaxy':['갤럭시','galaxy'],
  '모빙':['모빙','mobing'],'mobing':['모빙','mobing'],'프리티':['프리티','freet','프리텔레콤'],'freet':['프리티','freet'],'프리텔레콤':['프리티','freet'],'이야기':['이야기','eyagi','이야기모바일'],'이야기모바일':['이야기','eyagi'],'eyagi':['이야기','eyagi'],
  '헬로':['헬로비전','헬로'],'헬로비전':['헬로비전','헬로'],'스카이라이프':['스카이라이프','skylife'],'skylife':['스카이라이프','skylife'],
  '엠모바일':['엠모바일','m모바일','mmobile'],'m모바일':['엠모바일','m모바일','mmobile'],'mmobile':['엠모바일','m모바일','mmobile'],'유모바일':['유모바일','u+유모바일','upluse'],'upluse':['유모바일','upluse'],'조이텔':['조이텔','joytels'],
  '공신폰':['공신폰','공부폰','학생폰'],'공부폰':['공신폰','공부폰'],'학생폰':['공신폰','학생폰'],
  '포렌식':['포렌식','디지털포렌식','증거보전'],'복구':['복구','포렌식','데이터복구'],'디지털포렌식':['포렌식','디지털포렌식'],'증거':['증거보전','증거','포렌식'],
  '냉온':['냉온','냉수','온수'],'얼음':['얼음','아이스'],'셀프':['셀프','자가관리','셀프관리'],'자가':['셀프','자가관리'],'방문':['방문관리','방문'],'직수':['직수'],
  '무제한':['무제한','unlimited'],'무한':['무제한','무한','unlimited'],'unlimited':['무제한','unlimited'],
  '저렴':['저렴'],'가성비':['가성비'],'싼':['저렴'],'싸게':['저렴'],'최저가':['최저','저렴'],
  '인터넷만':['인터넷만'],'tv없이':['tv없이','티비없이','인터넷만'],'티비없이':['티비없이','tv없이','인터넷만'],
  '대용량':['대용량','넉넉','많은'],'넉넉':['넉넉','대용량']
};
const STOP_TOKENS=new Set([
  '요금제','요금','추천','추천해줘','추천해','알려줘','알려주세요','찾아줘','찾아주세요','보여줘','보여주세요','뭐','뭐가','뭐있어','있어','있나요','좋은','좋은거','괜찮은','가장','제일','좀','해줘','해주세요','비교','비교해줘','조건','월','매달','한달','부담','정도','이하','이상','미만','이내','까지','대','부터','안쪽','초과','원','만원','무제한','무한','unlimited','데이터','데이타','통화','전화','문자','gb','mb','기가','메가','분','개월','약정','유심','개통','신청','상담','문의','알뜰','알뜰폰','mvno','선불','선불폰','후불','휴대폰','핸드폰','스마트폰','기종','폰','렌탈','인터넷','티비','tv','결합','포렌식','공신폰','어르신','부모님','효도','효도폰','시니어','키즈','어린이','학생','초등','5g','lte','넉넉','넉넉한','많은','많이','큰','싼','싸게','저렴한','저렴하게','가성비','최저가','최저','네트워크','망','kt망','skt망','lg망','lgu+망','유플러스망','최대','최소','무료','저렴','싼거','특가','할인','가격','가격대','좀더','더','어떤','어떤거','어디','뭐가좋아','뭐좋아','있어요','있습니까','할래','할게','볼래','보고싶어','알고싶어','궁금해','궁금','싶어','해','은','는','이','가','을','를','의','에','에서','로','으로','와','과','도','만','랑','이랑','이나','거나','하고','및'
]);
const NUMERIC_MEASURE=/^\d+(?:\.\d+)?(?:gb|mb|tb|분|건|g|m|원|만원|개월|대)$/;
const BUDGET_TOKEN=/^\d+(?:\.\d+)?(?:만원|만|원)(?:이하|미만|이내|안쪽|까지|대|이상|초과|부터)?$/;
const NETWORK_TOKEN=/^(?:skt|kt|lg|sk|lgu\+?|유플러스|유플|엘지|케이티|에스케이)(?:망)?$/;

const providersExtra=(provider='',id='')=>{
  const key=(provider+' '+id).toLowerCase(),out=[];
  if(/freet|프리티|프리텔레콤/.test(key))out.push('프리티 프리텔레콤');
  if(/eyagi|이야기/.test(key))out.push('이야기모바일 이야기');
  if(/mobing|모빙/.test(key))out.push('모빙');
  if(/hello|헬로/.test(key))out.push('헬로비전 LG헬로비전 헬로');
  if(/sky|스카이/.test(key))out.push('스카이라이프');
  if(/mmobile|m\s*mobile|m모바일|엠모바일/.test(key))out.push('KT M모바일 엠모바일');
  if(/upluse|유모바일|u\+/.test(key))out.push('U+유모바일 유모바일 유플러스모바일');
  if(/7mobile|7\s*모바일|세븐/.test(key))out.push('SK 7 모바일 7모바일 세븐모바일');
  if(/joytel|조이텔/.test(key))out.push('SK 조이텔 조이텔');
  return out.join(' ').trim();
};

/* ------------------------------------------------------------------
 * 2. Static service entries
 * ------------------------------------------------------------------ */
const rate=(params)=>'/rates.html?'+new URLSearchParams(params).toString();
const entries=[
  ['휴대폰 기종·요금 계산','스마트폰 갤럭시 아이폰 공시지원금 선택약정 핸드폰 기기별 기종별 시세','/rates.html?tab=mobile&mode=direct','휴대폰'],
  ['부모님폰·효도폰','어르신 폴더폰 부모님 휴대폰 카톡만 쓰는 폰 카카오톡 전화 문자 저렴한 스마트폰 시니어 65세 시니어폰','/rates.html?tab=mobile&purpose=senior','휴대폰'],
  ['키즈폰','어린이 초등학생 초등 자녀 폰 위치알림 kids','/rates.html?tab=mobile&purpose=kids','휴대폰'],
  ['가성비 휴대폰','가성비 값싼 저렴한 휴대폰 실속폰','/rates.html?tab=mobile&purpose=value','휴대폰'],
  ['프리미엄 휴대폰','프리미엄 고급 최신폰 플래그십 폰','/rates.html?tab=mobile&purpose=premium','휴대폰'],
  ['알뜰폰 요금제·개통','프리티 이야기모바일 유심 번호이동 후불 알뜰 저렴한 요금제','/rates.html?tab=mvno','알뜰폰'],
  ['선불폰 요금제·개통','선불 유심 충전 선불폰 정액 요금제','/rates.html?tab=prepaid','선불폰'],
  ['인터넷·TV 가입','와이파이 IPTV 인터넷 티비 TV 결합 약정 인터넷지원금 100MB 500MB 1GB 100M 500M 1G','/rates.html?tab=internet','인터넷'],
  ['인터넷만 가입 (TV 없이)','인터넷만 티비없이 TV없이 인터넷만 단독 인터넷 와이파이 100MB 500MB 1GB 100M 500M 1G','/rates.html?tab=internet&qt=none&qfocus=compare','인터넷'],
  ['공신폰','공부폰 수험생 학생폰 갤럭시 A17','/rates.html?tab=studyphone','공신폰'],
  ['웅비렌탈','렌탈 가전 대여 렌탈료 사은품 웅비렌탈','/rental/','렌탈'],
  ['정수기 렌탈','얼음 냉온 직수 정수기 렌탈 코웨이 SK매직 쿠쿠 청호나이스 LG퓨리케어','/rental/water-purifier/','렌탈'],
  ['공기청정기 렌탈','공청기 공기청정기 렌탈','/rental/air-purifier/','렌탈'],
  ['비데 렌탈','비데 연수기 렌탈','/rental/bidet/','렌탈'],
  ['안마의자 렌탈','안마의자 렌탈','/rental/massage-chair/','렌탈'],
  ['매트리스·침대 렌탈','매트리스 프레임 침대 렌탈','/rental/mattress/','렌탈'],
  ['세탁·건조·의류관리 렌탈','세탁기 건조기 의류관리기 렌탈','/rental/laundry/','렌탈'],
  ['냉장고·김치냉장고 렌탈','냉장고 김치냉장고 렌탈','/rental/refrigerator/','렌탈'],
  ['에어컨·청소기 렌탈','에어컨 청소기 렌탈','/rental/aircon-cleaner/','렌탈'],
  ['포렌식 상담','웅비포렌식 디지털포렌식 데이터복구 삭제된 사진 메시지 복구 휴대폰 보안점검 증거보전 사기피해 자료정리 법원 제출 스마트폰 복구','/forensic/','포렌식'],
  ['디지털 증거보전 상담','증거보전 디지털증거 사기 피해 자료 정리 증거 확보','/forensic/#services','포렌식'],
  ['휴대폰·PC 데이터복구 상담','데이터복구 삭제 사진 메시지 복구 백업','/forensic/#services','포렌식'],
  ['포렌식 자격증서 확인','국가공인 디지털포렌식 전문가 2급 자격 대표 자격증','/forensic/#certificate','포렌식'],
  ['포렌식 상담 위치·예약','포렌식 상담 위치 주소 오시는 길','/forensic/#location','포렌식'],
  ['웅비다이렉트','온라인 개통 알뜰폰 특가 비대면 유심 다이렉트','/direct/','알뜰폰'],
  ['매장 소개','웅비통신 만덕 덕천 화명','/#about','매장'],
  ['오시는 길','주소 위치 전화 연락처 영업시간 매장','/#location','매장'],
  ['손님 후기','리뷰 후기 평가','/#reviews','매장'],
  ['카톡으로 물어보기','상담 문의 카카오톡 채널','https://pf.kakao.com/_nWwNT/chat','상담']
].map(([name,keywords,href,category])=>({name,keywords,href,category,kind:'link',fee:null,detail:''}));
entries.find(item=>item.href==='/rates.html?tab=internet').internetTv='general';
entries.find(item=>item.href.startsWith('/rates.html?tab=internet&qt=none')).internetTv='none';

/* ------------------------------------------------------------------
 * 3. Category helpers and intent parser
 * ------------------------------------------------------------------ */
const CATEGORY_SETS={
  mvno:new Set(['알뜰폰']),prepaid:new Set(['선불폰']),studyphone:new Set(['공신폰']),internet:new Set(['인터넷']),
  rental:new Set(['렌탈']),forensic:new Set(['포렌식']),mobile:new Set(['휴대폰','통신사 요금제'])
};
const PLAN_CATEGORIES=new Set(['알뜰폰','선불폰','통신사 요금제','공신폰']);
const CATEGORY_LABEL={mvno:'알뜰폰 후불',prepaid:'선불폰',studyphone:'공신폰',internet:'인터넷·TV',rental:'렌탈',forensic:'포렌식',mobile:'휴대폰'};

function parseBudget(text){
  let amount=null,unit=1000,op='';
  let m=text.match(/(\d+(?:\.\d+)?)\s*만\s*원?\s*(이하|미만|이내|안쪽|까지|대|이상|초과|부터)?/);
  if(m){amount=Number(m[1])*10000;unit=10000;op=m[2]||'';}
  else{
    m=text.match(/(\d[\d,]*)\s*원\s*(이하|미만|이내|안쪽|까지|대|이상|초과|부터)?/);
    if(m){amount=Number(m[1].replace(/,/g,''));unit=1000;op=m[2]||'';}
  }
  if(amount==null||!Number.isFinite(amount)||amount<=0)return null;
  const budget={min:null,max:null,maxExclusive:false,minExclusive:false,label:''};
  if(op==='미만'){budget.max=amount;budget.maxExclusive=true;}
  else if(op==='이상'||op==='부터'){budget.min=amount;}
  else if(op==='초과'){budget.min=amount;budget.minExclusive=true;}
  else if(op==='대'){budget.min=amount;budget.max=amount+unit;budget.maxExclusive=true;}
  else budget.max=amount;
  const won=v=>Number(v).toLocaleString('ko-KR')+'원';
  if(budget.min!=null&&budget.max!=null)budget.label=`월 ${won(budget.min)}~${won(budget.max)}${budget.maxExclusive?' 미만':''}`;
  else if(budget.max!=null)budget.label=`월 ${won(budget.max)}${budget.maxExclusive?' 미만':' 이하'}`;
  else budget.label=`월 ${won(budget.min)}${budget.minExclusive?' 초과':' 이상'}`;
  return budget;
}

function parseIntent(raw){
  const text=unitNormalize(raw||'').toLowerCase().replace(/\s+/g,' ').trim();
  const compact= squash(raw);
  const intent={text,compact,category:null,budget:null,dataMin:null,unlimited:false,heavy:false,daily:false,voiceMin:null,voiceUnlimited:false,network:null,senior:false,kids:false,speed:null,tv:null,sort:null,freeTokens:[],numericTokens:[],tokens:[]};

  // Category intent
  if(/포렌식|디지털\s*증거|증거\s*보전|데이터\s*복구|복구|보안\s*점검|스마트폰\s*보안|법원\s*제출/.test(text))intent.category='forensic';
  else if(/공신폰|공부폰|수험생\s*폰|학생\s*폰/.test(text))intent.category='studyphone';
  else if(/선불|prepaid/.test(text))intent.category='prepaid';
  else if(/알뜰|mvno|후불/.test(text))intent.category='mvno';
  else if(/렌탈|정수기|공기\s*청정기|공청기|비데|연수기|안마\s*의자|매트리스|침대|프레임|세탁기|건조기|의류관리|냉장고|김치\s*냉장고|에어컨|청소기|식기\s*세척기|음식물\s*처리기|주방가전|생활가전|가전/.test(text))intent.category='rental';
  else if(/인터넷|와이파이|wifi|iptv|유선|결합|티비|\btv\b/.test(text))intent.category='internet';
  else if(/휴대폰|핸드폰|스마트폰|기종|갤럭시|아이폰|iphone|galaxy|폴더폰/.test(text))intent.category='mobile';

  intent.senior=/어르신|어른|부모님|효도|시니어|노인|장년|65\s*세/.test(text);
  intent.kids=/키즈|어린이|초등|아이\s*폰|자녀\s*폰|kids/.test(text)&&!/아이폰|iphone/i.test(text);
  if(!intent.category&&(intent.senior||intent.kids))intent.category='mobile';

  // Network
  if(/\bskt\b|에스케이|sk\s*텔레콤/.test(text))intent.network='SKT';
  else if(/\bkt\b|케이티/.test(text))intent.network='KT';
  else if(/lgu\+|lg\s*u\+|유플러스|유플|엘지유플/.test(text))intent.network='LGU+';

  // Budget
  intent.budget=parseBudget(text);

  // Data allowance and voice: only plan searches. Storage sizes (256GB) and
  // internet speeds (500메가) must not turn into mobile-plan filters.
  const planScope=!intent.category||['mvno','prepaid','studyphone'].includes(intent.category)||(intent.category==='mobile'&&/요금제|데이터|통화|무제한|요금|넉넉/.test(text));
  if(planScope){
    for(const m of text.matchAll(/(\d+(?:\.\d+)?)\s*gb/g))intent.dataMin=Math.max(intent.dataMin??0,Number(m[1]));
    for(const m of text.matchAll(/(\d+(?:\.\d+)?)\s*mb/g))intent.dataMin=Math.max(intent.dataMin??0,Number(m[1])/1024);
    intent.daily=/매일|하루|데일리|daily/.test(text);
    intent.heavy=/데이터\s*(?:가\s*)?넉넉|넉넉한\s*(?:데이터|요금제)|데이터\s*많|많은\s*데이터|데이터\s*많이|대용량/.test(text);
    if(intent.heavy)intent.dataMin=null;
    intent.voiceUnlimited=/(?:통화|전화|음성)\s*무제한|무제한\s*(?:통화|전화|음성)/.test(text);
    intent.unlimited=/(?:데이터|데이타)\s*(?:무제한|무한)|(?:무제한|무한)\s*(?:데이터|데이타)/.test(text)||(/무제한|무한|unlimited/.test(text)&&!intent.voiceUnlimited);
    const vm=text.match(/(?:통화\s*)?(\d+)\s*분/);
    if(vm)intent.voiceMin=Number(vm[1]);
  }

  // Internet speed / TV
  if(intent.category==='internet'){
    const sg=text.match(/(\d+)\s*gb/),sm=text.match(/(\d+)\s*(?:mb|m\b)/);
    let speed=sg?Number(sg[1])*1000:sm?Number(sm[1]):null;
    if(speed){if(speed>=800)speed=1000;else if(speed>=400)speed=500;else speed=100;intent.speed=speed;}
    if(/인터넷\s*만|인터넷\s*단독|tv\s*없이|티비\s*없이|티비\s*없|tv\s*없|와이파이\s*만/.test(text))intent.tv='none';
    else if(/\btv\b|티비|iptv/.test(text))intent.tv='basic';
  }

  // Sort hint
  if(/데이터\s*(?:많|순|큰)|많은\s*데이터\s*순|용량\s*큰/.test(text))intent.sort='data';
  else if(/저렴|싼|가성비|최저|낮은|싸게|저렴한|싼거/.test(text))intent.sort='fee';

  // Tokens: remove words already handled as conditions, keep the product keywords.
  const rawTokens=String(raw||'').normalize('NFKC').toLowerCase().split(/[\s,]+/).map(token=>token.replace(/[()\[\]{}·・"'“”‘’]/g,'')).filter(Boolean);
  for(const token of rawTokens){
    const s=squash(token);
    if(!s)continue;
    if(BUDGET_TOKEN.test(s))continue;
    if(NETWORK_TOKEN.test(s))continue;
    if(STOP_TOKENS.has(s))continue;
    if(NUMERIC_MEASURE.test(s)||/^\d+(?:\.\d+)?$/.test(s)){intent.numericTokens.push(s);continue;}
    intent.freeTokens.push(s);
  }
  intent.tokens=rawTokens;
  return intent;
}

/* ------------------------------------------------------------------
 * 4. Product data loading
 * ------------------------------------------------------------------ */
let dynamic=[],loading=null,failed=0,catalogs=0,finished=false,limit=24,filter='all',mobilePlans=[],allDevices=[];
const carriers=['SKT','KT','LGU+'];
const capacity=d=>{const m=String(d.name||'').match(/\s+(\d+)\s*(GB|TB)\s*(?=\(|$)/i);return m?{label:m[1]+m[2].toUpperCase(),size:Number(m[1])*(m[2].toUpperCase()==='TB'?1024:1)}:null};
const family=d=>String(d.name||'').replace(/\s+\d+\s*(GB|TB)\s*(?=\(|$)/i,' ').replace(/\(NEW\)/gi,'').replace(/\s+/g,' ').trim();
const fetchJson=async(url,options={})=>{const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);try{const r=await fetch(url,{...options,signal:ctl.signal});if(!r.ok)throw Error('검색 데이터 '+r.status);return await r.json()}finally{clearTimeout(timer)}};
const api=(path,body={})=>fetchJson('https://woongbi-quote-api.woongbts.workers.dev'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
function feeOf(p){const n=p.special_monthly_fee??p.monthly_fee;return n!==null&&n!==undefined&&String(n).trim()!==''&&Number.isFinite(Number(n))&&Number(n)>=0?Number(n):null}

const deviceAvailable=d=>{
  if(!d||!d.id||!d.name||!carriers.includes(d.carrier))return false;
  if(window.WoongbiSalePolicy?.available&&!window.WoongbiSalePolicy.available(d))return false;
  if(d.carrier==='LGU+'&&/모토로라|motorola|moto /i.test([d.name,d.manufacturer,d.model,d.model_code].join(' ')))return false;
  return true;
};
const deviceLinkable=d=>{
  if(!deviceAvailable(d))return false;
  const title=String(d.name||'').toLowerCase().replace(/\s+/g,''),code=String(d.model_code||'').toUpperCase();
  const retired=((title.includes('갤럭시s26')&&!title.includes('s26fe'))||title.includes('아이폰17'))&&!title.includes('(new)')&&!code.endsWith('_NEW')&&!code.endsWith('-NP');
  return !retired;
};

function phoneEntries(devices){
  const groups=new Map();
  for(const d of devices){
    if(!deviceAvailable(d))continue;
    const name=family(d),key=squash(name);
    if(!groups.has(key))groups.set(key,{name,category:'휴대폰',kind:'phone',variants:[],keywords:'',fee:null,detail:''});
    const g=groups.get(key);g.variants.push(d);g.keywords+=' '+[d.name,d.model,d.model_code,d.manufacturer,d.source_name,d.carrier].join(' ');
  }
  return [...groups.values()];
}

function quoteExample(d){
  const plans=mobilePlans.filter(p=>p.id&&p.carrier===d.carrier&&Number(p.monthly_fee)>0&&(window.WoongbiPlanEligibility?.allowed?.(p)??(!p.age_limit||p.age_limit==='ALL')));
  for(const j of ['번호이동','기기변경','신규가입']){
    const by=d.eligible_plan_ids_by_join_type||{},ids=Array.isArray(by[j])?by[j]:d.eligible_plan_ids;
    if(!Array.isArray(ids)||!ids.length)continue;
    const eligible=new Set(ids);
    const compatible=plans.filter(p=>eligible.has(p.id));
    const p=window.WoongbiPlanEligibility?.budgetPlans?.(d,compatible,j)?.[0]||compatible.sort((a,b)=>Math.abs(Number(a.monthly_fee)-55000)-Math.abs(Number(b.monthly_fee)-55000)||Number(a.monthly_fee)-Number(b.monthly_fee))[0];
    if(p)return {j,d:d.id,p:p.id,m:'support',mo:'24'};
  }
  return {};
}
function phoneLinks(item,raw){
  const rawU=unitNormalize(raw);
  const cap=rawU.match(/(\d+)\s*(GB|TB)/i),wanted=cap?Number(cap[1])*(cap[2].toUpperCase()==='TB'?1024:1):null;
  const requested=/\bSKT\b|에스케이/i.test(rawU)?'SKT':/\bKT\b|케이티/i.test(rawU)?'KT':/LGU\+|LG\+|엘지|유플러스/i.test(rawU)?'LGU+':'';
  return carriers.filter(c=>!requested||c===requested).map(c=>{
    const rows=item.variants.filter(d=>d.carrier===c);
    const code=rows.find(d=>[d.model_code,d.model].some(v=>v&&squash(rawU)===squash(v)));
    const match=wanted?rows.filter(d=>capacity(d)?.size===wanted):rows;
    const d=code||match.find(d=>capacity(d)?.size===256)||match.slice().sort((a,b)=>(capacity(a)?.size||0)-(capacity(b)?.size||0))[0];
    return d?{label:c,href:rate({tab:'mobile',mode:'direct',src:'store-search',c,device:d.id,family:item.name,...quoteExample(d)})}:null;
  }).filter(Boolean);
}

// Carrier plan → a representative in-stock device where the plan is eligible, so the
// deep link restores an actual quote instead of an empty calculator.
function defaultDeviceForPlan(plan){
  const eligible=(device,join)=>{const by=device.eligible_plan_ids_by_join_type||{},ids=Array.isArray(by[join])?by[join]:device.eligible_plan_ids;return Array.isArray(ids)&&ids.includes(plan.id)};
  const candidates=allDevices.filter(d=>deviceLinkable(d)&&d.carrier===plan.carrier&&eligible(d,'번호이동'));
  if(!candidates.length)return null;
  const plans=mobilePlans.filter(p=>p.id&&p.carrier===plan.carrier&&Number(p.monthly_fee)>0&&(window.WoongbiPlanEligibility?.allowed?.(p)??(!p.age_limit||p.age_limit==='ALL')));
  const preferred=candidates.find(d=>{
    const budget=window.WoongbiPlanEligibility?.budgetPlans?.(d,plans.filter(p=>{const by=d.eligible_plan_ids_by_join_type||{},ids=Array.isArray(by['번호이동'])?by['번호이동']:d.eligible_plan_ids;return Array.isArray(ids)&&ids.includes(p.id)}),'번호이동')?.[0];
    return budget?.id===plan.id;
  });
  if(preferred)return preferred;
  return candidates.slice().sort((a,b)=>(Number(a.retail_price)||Infinity)-(Number(b.retail_price)||Infinity)||Number(a.source_order||9999)-Number(b.source_order||9999))[0];
}
function planHref(p){
  const base={tab:'mobile',mode:'direct',src:'store-search',c:p.carrier,p:p.id};
  const device=defaultDeviceForPlan(p);
  if(device)return rate({...base,j:'번호이동',d:device.id,m:'support',mo:'24'});
  return rate(base);
}

function planEntry(p,category,href,provider=''){
  const fee=feeOf(p),dataText=String(p.data||''),voice=String(p.voice||''),sms=String(p.sms||''),network=String(p.network||p.carrier||'');
  return {name:p.name,keywords:[provider,p.carrier,p.network,dataText,voice,sms,p.monthly_fee,category,providersExtra(provider,p.provider_id)].join(' '),href,category,fee,dataText,voice,sms,network,provider,providerId:p.provider_id||'',planId:p.id,kind:'plan',
    detail:[provider||p.carrier||p.network,fee===null?'':'월 '+fee.toLocaleString('ko-KR')+'원',dataText].filter(Boolean).join(' · ')};
}

let mvnoCatalogPromise=null;
function mvnoCatalog(){
  if(mvnoCatalogPromise)return mvnoCatalogPromise;
  mvnoCatalogPromise=(async()=>{
    if(!window.WoongbiMvnoApi?.loadCatalog){
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');script.src='/assets/mvno-api-bridge.min.js?v=20261208-eyagi1';script.defer=true;
        script.onload=resolve;script.onerror=()=>reject(Error('mvno bridge'));document.head.appendChild(script);
      });
    }
    if(window.WoongbiMvnoApi?.loadCatalog)return window.WoongbiMvnoApi.loadCatalog();
    const data=await api('/catalog/mvno');
    if(!data.ok||!data.catalog)throw Error('mvno');
    return data.catalog;
  })();
  return mvnoCatalogPromise;
}

function load(){
  if(loading)return loading;
  const add=items=>{dynamic.push(...items);render()};
  const devicesPromise=Promise.all([fetchJson('/data/catalog.json'),fetchJson('/data/devices-extra.json').catch(()=>({})),fetchJson('/data/iphone18.json').catch(()=>({}))]).then(all=>{
    const map=new Map();all.forEach(d=>(d.devices||[]).forEach(x=>{if(x&&x.id)map.set(x.id,x)}));
    allDevices=[...map.values()];
    add(phoneEntries(allDevices));
    return allDevices;
  });
  const planData=fetchJson('/data/plans.json').then(data=>{mobilePlans=Array.isArray(data.mobile_plans)?data.mobile_plans:[];return mobilePlans;});
  loading=Promise.allSettled([
    devicesPromise,
    Promise.all([planData,devicesPromise]).then(([plans])=>add(plans.filter(p=>p.name&&p.id&&carriers.includes(p.carrier)).map(p=>planEntry(p,'통신사 요금제',planHref(p),p.carrier)))),
    fetchJson('/data/prepaid.json').then(data=>add((data.plans||[]).filter(p=>p.name&&p.id).map(p=>planEntry(p,'선불폰',rate({tab:'prepaid',pp:p.id,pprov:p.provider_id||''}),data.providers?.find(x=>x.id===p.provider_id)?.name)))),
    fetchJson('/rental/data/products.json').then(data=>add((data.products||[]).filter(p=>p.name&&p.id&&!['inactive','discontinued'].includes(p.availability)&&!/접수불가|접수중지/.test(p.name)).map(p=>{
      const fees=(p.options||[]).map(o=>Number(o.monthly)).filter(n=>Number.isFinite(n)&&n>0);
      const fee=fees.length?Math.min(...fees):null;
      return {name:[p.brand,p.name].filter(Boolean).join(' '),keywords:[p.model,p.category,p.rawCategory,p.brand,({COWAY:'코웨이',CUCKOO:'쿠쿠',LG:'엘지',SK매직:'SK매직 에스케이매직'})[p.brand]||'',(p.tags||[]).join(' '),p.shortDescription,'렌탈'].join(' '),href:'/rental/product.html?id='+encodeURIComponent(p.id)+'&from=search',category:'렌탈',fee,dataText:'',detail:[p.category,p.model,fee?('월 '+fee.toLocaleString('ko-KR')+'원~'):''].filter(Boolean).join(' · '),kind:'rental'};
    }))),
    mvnoCatalog().then(c=>{
      const providers=c.providers||[];
      add((c.plans||[]).filter(p=>p.name&&p.id&&p.provider_id).map(p=>planEntry(p,'알뜰폰',rate({tab:'mvno',mp:p.id,mprov:p.provider_id}),providers.find(x=>x.id===p.provider_id)?.name)));
    }),
    api('/quote/studyphone').then(data=>{if(!data.ok)throw Error('studyphone');add((data.items||[]).map(x=>x.plan).filter(p=>p?.name&&p.id).map(p=>planEntry(p,'공신폰',rate({tab:'studyphone',sp:p.id}),'공신폰')));})
  ]).then(out=>{catalogs=out.length;failed=out.filter(x=>x.status==='rejected').length;finished=true;render()});
  return loading;
}

/* ------------------------------------------------------------------
 * 5. Matching and ranking
 * ------------------------------------------------------------------ */
function prepare(item){
  if(item._prepared)return item;
  item._prepared=true;
  const extra=[item.keywords||'',item.detail||'',item.dataText||'',item.voice||'',item.network||'',item.provider||''].join(' ');
  item._text=squash(item.name+' '+extra);
  item._alias=alias(item.name+' '+extra);
  item._name=squash(item.name);
  item._nameAlias=alias(item.name);
  item._choWords=[...new Set(String(item.name+' '+extra).split(/[\s,]+/).filter(Boolean).map(word=>chosungOf(word)).filter(word=>word.length>1))];
  return item;
}
function tokenMatches(item,rawToken){
  const t=squash(rawToken);
  if(!t)return true;
  if(item._text.includes(t))return true;
  const at=alias(rawToken);
  if(at&&item._alias.includes(at))return true;
  if(/^[ㄱ-ㅎ]{2,}$/.test(t)&&(item._choWords||[]).some(word=>word===t||word.startsWith(t)))return true;
  const syn=SYNONYMS[t];
  if(syn&&syn.some(x=>item._text.includes(squash(x))||(item._alias&&item._alias.includes(squash(x)))))return true;
  return false;
}
function parseDataGB(dataText){
  const s=String(dataText||'').normalize('NFKC').toLowerCase();
  const m=s.match(/(\d+(?:\.\d+)?)\s*(gb|mb)/);
  if(m)return m[2]==='mb'?Number(m[1])/1024:Number(m[1]);
  return /무제한|unlimited/.test(s)?Infinity:null;
}
const isUnlimitedPlan=item=>/무제한|unlimited|\d+(?:\.\d+)?\s*(?:kbps|mbps)/i.test(String(item.dataText||''));
const isDailyPlan=data=>/매일|하루|1일|\d+\s*일\s*(?:제공|마다)/.test(String(data||''));

function inBudget(fee,budget){
  if(fee==null||!Number.isFinite(fee))return false;
  if(budget.min!=null&&(budget.minExclusive?fee<=budget.min:fee<budget.min))return false;
  if(budget.max!=null&&(budget.maxExclusive?fee>=budget.max:fee>budget.max))return false;
  return true;
}

function search(raw){
  const intent=parseIntent(raw);
  const q=intent.compact,aq=alias(raw);
  const out=[];
  for(const item of [...entries,...dynamic]){
    prepare(item);
    const isPhone=item.kind==='phone';
    // Category restriction
    if(intent.category){
      const allowed=CATEGORY_SETS[intent.category];
      if(!allowed.has(isPhone?'휴대폰':item.category))continue;
    }
    if((intent.senior||intent.kids)&&intent.category==='mobile'){
      const hay=String(item.name+' '+(item.keywords||''));
      if(isPhone){
        if(intent.kids&&!/키즈|어린이|초등|무너|산리오/i.test(hay))continue;
        if(intent.senior&&!/폴더|젬폰|zem|시니어|효도|어르신/i.test(hay))continue;
      }else if(item.category==='통신사 요금제'){
        if(intent.senior&&!/어르신|부모님|시니어|효도|65\+/.test(hay))continue;
        if(intent.kids&&!/키즈|어린이|초등/.test(hay))continue;
      }else if(item.category==='휴대폰'){
        if(intent.senior&&!/부모님|효도|어르신|시니어/.test(item.name))continue;
        if(intent.kids&&!/키즈|어린이/.test(item.name))continue;
      }else continue;
    }
    // Internet TV variant restriction
    if(intent.category==='internet'&&intent.tv==='basic'&&item.internetTv==='none')continue;
    if(intent.category==='internet'&&intent.tv==='none'&&item.internetTv==='general')continue;
    // Network
    if(intent.network&&!isPhone){
      const net=String(item.network||item.carrier||'').toUpperCase();
      if(net&&net!==intent.network)continue;
      if(!net)continue;
    }
    // Budget (plans, rentals)
    if(intent.budget&&!isPhone&&!inBudget(item.fee,intent.budget))continue;
    // Plan-only allowance and voice conditions
    const planCondition=intent.unlimited||intent.heavy||intent.dataMin!=null||intent.voiceUnlimited||intent.voiceMin!=null;
    if(planCondition){
      const modelSearch=!intent.category&&intent.freeTokens.some(token=>/\d/.test(token));
      if(!PLAN_CATEGORIES.has(item.category)){
        // "S26 256GB" is a storage search for a handset, not a 256GB data plan.
        if(!modelSearch)continue;
      }else{
        if(intent.unlimited&&!isUnlimitedPlan(item))continue;
        if(intent.heavy){
          const gb=parseDataGB(item.dataText);
          if(!(gb===Infinity||(gb!=null&&gb>=15)||isDailyPlan(item.dataText)))continue;
        }else if(intent.dataMin!=null){
          const gb=parseDataGB(item.dataText);
          if(!(gb===Infinity||(gb!=null&&gb>=intent.dataMin-1e-9)))continue;
        }
        if(intent.voiceUnlimited&&!/무제한|기본제공/.test(item.voice||''))continue;
        if(intent.voiceMin!=null){
          const voice=String(item.voice||'');
          if(!/무제한|기본제공/.test(voice)){
            const n=Number((voice.match(/\d+/)||[])[0]);
            if(!(Number.isFinite(n)&&n>=intent.voiceMin))continue;
          }
        }
      }
    }
    // Free-text tokens must all match (with units, synonyms, 초성, phone aliases)
    let allFree=true;
    for(const token of intent.freeTokens){if(!tokenMatches(item,token)){allFree=false;break;}}
    if(!allFree)continue;
    // Phones still need at least one carrier link
    if(isPhone&&!phoneLinks(item,raw).length)continue;

    let score;
    if(q&&(item._name===q||(aq&&item._nameAlias&&item._nameAlias===aq)))score=0;
    else if(q&&(item._name.startsWith(q)||(aq&&item._nameAlias&&item._nameAlias.startsWith(aq))))score=1;
    else if(q&&(item._name.includes(q)||(aq&&item._nameAlias&&item._nameAlias.includes(aq))))score=2;
    else if(q&&item._text.includes(q))score=3;
    else if(intent.freeTokens.length&&intent.freeTokens.every(token=>tokenMatches({...item,_text:item._name,_alias:item._nameAlias},token)))score=3.2;
    else score=3.6;
    // Slight boost when numeric tokens are named in the visible product name
    if(intent.numericTokens.length&&intent.numericTokens.every(token=>item._name.includes(token)))score=Math.max(0,score-0.2);
    // Senior / kids boosts for intent matching
    if(intent.senior&&(item.keywords||'').match(/어르신|시니어|효도|부모님|65\s*세|65\+|65\s*이상/))score=Math.max(0,score-0.6);
    if(intent.kids&&(item.keywords||'').match(/키즈|어린이|초등/))score=Math.max(0,score-0.6);
    // Data-heavy / unlimited prefer plain unlimited or bigger data via fee order later
    out.push({item,score,links:isPhone?phoneLinks(item,raw):null});
  }
  const sortFee=Boolean(intent.budget||intent.unlimited||intent.heavy||intent.dataMin!=null||intent.sort==='fee');
  out.sort((a,b)=>{
    if(a.score!==b.score)return a.score-b.score;
    if(intent.sort==='data'){
      const da=parseDataGB(a.item.dataText)??-1,db=parseDataGB(b.item.dataText)??-1;
      if(db!==da)return db-da;
    }
    if(sortFee){
      const af=a.item.fee,bf=b.item.fee;
      if(af!=null&&bf!=null&&af!==bf)return af-bf;
      if(af==null&&bf!=null)return 1;
      if(af!=null&&bf==null)return -1;
    }
    return String(a.item.name).localeCompare(String(b.item.name),'ko');
  });
  out.intent=intent;
  return out;
}

function resolvedHrefFor(item,intent){
  if(item.kind==='phone'){const links=phoneLinks(item,'');return links[0]?.href||'';}
  if(!item.href)return '';
  if(intent&&intent.category==='internet'&&(intent.speed||intent.tv)){
    try{
      const url=new URL(item.href,'https://woongbts.kr');
      if(intent.speed)url.searchParams.set('qs',String(intent.speed));
      if(intent.tv&&url.searchParams.get('qt')!=='none')url.searchParams.set('qt',intent.tv);
      url.searchParams.set('qfocus','compare');
      return url.pathname+url.search+url.hash;
    }catch(_){}
  }
  return item.href;
}

function describeIntent(intent){
  const parts=[];
  const modelSearch=!intent.category&&(intent.freeTokens||[]).some(token=>/\d/.test(token));
  if(intent.category)parts.push(CATEGORY_LABEL[intent.category]);
  if(intent.network)parts.push(intent.network+'망');
  if(intent.budget)parts.push(intent.budget.label);
  if(modelSearch){
    if(intent.numericTokens&&intent.numericTokens.length)parts.push('저장용량 '+intent.numericTokens.join(' ').replace(/gb/g,'GB').replace(/mb/g,'MB'));
  }else{
    if(intent.unlimited)parts.push('데이터 무제한');
    else if(intent.heavy)parts.push('데이터 넉넉(15GB↑·매일 제공)');
    else if(intent.dataMin!=null)parts.push('데이터 '+(intent.dataMin<1?Math.round(intent.dataMin*1024)+'MB':Number(intent.dataMin.toFixed(2))+'GB')+' 이상');
    if(intent.voiceUnlimited)parts.push('통화 무제한');
    else if(intent.voiceMin!=null)parts.push('통화 '+intent.voiceMin+'분 이상');
  }
  if(intent.senior)parts.push('어르신·효도');
  if(intent.kids)parts.push('키즈');
  if(intent.speed)parts.push('인터넷 '+intent.speed+'M');
  if(intent.tv==='none')parts.push('인터넷만');
  else if(intent.tv==='basic')parts.push('TV 포함');
  if(intent.daily)parts.push('매일 데이터');
  return parts;
}

/* ------------------------------------------------------------------
 * 6. Search dialog rendering
 * ------------------------------------------------------------------ */
function link(href,label,cls){const a=document.createElement('a');a.href=href;a.textContent=label;if(cls)a.className=cls;return a;}
function render(){
  const raw=input.value.trim();
  const found=raw?search(raw):null;
  const all=raw?found.map(x=>x.item):entries.slice(0,10);
  const seen=new Set(),unique=all.filter(item=>{const k=item.kind==='phone'?item.name:item.href;if(seen.has(k))return false;seen.add(k);return true;});
  const categories=[...new Set(unique.map(item=>item.category))];
  const filters=document.getElementById('wb-search-filters');filters.replaceChildren();
  if(raw&&categories.length>1){for(const cat of ['all',...categories]){const b=document.createElement('button');b.type='button';b.textContent=cat==='all'?'전체':cat;b.setAttribute('aria-pressed',String(cat===filter));b.addEventListener('click',()=>{filter=cat;limit=24;render()});filters.append(b);}}
  if(filter!=='all'&&!categories.includes(filter))filter='all';
  const candidates=unique.filter(x=>filter==='all'||x.category===filter);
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
      const a=link(resolvedHrefFor(item,found?.intent),'','wb-search-result-link');const title=document.createElement('strong');title.textContent=item.name;const small=document.createElement('small');small.textContent=[item.category,item.detail].filter(Boolean).join(' · ');a.append(title,small);row.append(a);
    }
    results.append(row);
  }
  if(candidates.length>limit){const more=document.createElement('button');more.type='button';more.className='wb-search-more';more.textContent='검색 결과 더 보기 ('+(candidates.length-limit)+'개 남음)';more.addEventListener('click',()=>{limit+=24;render()});results.append(more);}
  const labels=found?describeIntent(found.intent):[];
  if(!raw)status.textContent='찾으시는 상품이나 서비스를 검색해 보세요.';
  else if(candidates.length)status.textContent=(labels.length?labels.join(' · ')+' · ':'')+'검색어: '+raw+' · '+candidates.length+'개 결과';
  else if(!finished)status.textContent='상품을 검색하고 있어요…';
  else if(failed===catalogs)status.textContent='상품 목록을 불러오지 못했어요. 아래 메뉴에서 직접 찾아보세요.';
  else if(failed)status.textContent='불러온 상품 목록에서는 일치하는 결과가 없어요. 일부 목록은 확인하지 못했어요.';
  else status.textContent=(labels.length?labels.join(' · ')+' · ':'')+'검색 결과가 없어요. 기종명 일부나 다른 검색어로 다시 찾아보세요.';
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

/* ------------------------------------------------------------------
 * 7. Answers for the AI chat (grounded in the same live catalog)
 * ------------------------------------------------------------------ */
function won(v){return Number(v).toLocaleString('ko-KR')+'원';}
function answerDetail(item){
  if(item.kind==='phone'){
    const prices=item.variants.map(d=>Number(d.retail_price)).filter(n=>Number.isFinite(n)&&n>0);
    const caps=[...new Set(item.variants.map(d=>capacity(d)?.label).filter(Boolean))];
    const nets=[...new Set(item.variants.map(d=>d.carrier))].filter(Boolean);
    return [prices.length?'출고가 '+won(Math.min(...prices))+'부터':'',caps.length?caps.join('/'):'',nets.join('/')].filter(Boolean).join(' · ');
  }
  if(item.kind==='plan'){
    return [item.provider||item.category,item.network?item.network+'망':'',item.fee!=null?'월 '+won(item.fee):'요금 확인 필요',item.dataText?'데이터 '+item.dataText:'',item.voice?'통화 '+item.voice:''].filter(Boolean).join(' · ');
  }
  if(item.kind==='rental'){
    return [item.detail,item.fee!=null&&!/월\s/.test(item.detail||'')?'월 '+won(item.fee)+'~(등록 옵션 최저)':''].filter(Boolean).join(' · ');
  }
  return [item.category,item.detail].filter(Boolean).join(' · ');
}
const shouldAnswer=(intent,found,raw)=>{
  if(!found.length)return false;
  if(!intent.category&&/영업|오시는\s*길|위치|주소|주차|전화\s*번호|상담\s*시간/.test(raw))return false;
  if(['mvno','prepaid','studyphone','rental','forensic'].includes(intent.category))return true;
  if(intent.budget||intent.unlimited||intent.heavy||intent.dataMin!=null||intent.voiceMin!=null||intent.voiceUnlimited||intent.network||intent.speed)return true;
  if(found.some(r=>r.score<=2))return true;
  if(intent.category==='mobile'&&/(추천|찾|비교|뭐|어때|보여|알려)/.test(raw))return true;
  if(intent.category==='internet'&&/(추천|비교|가입|요금|알려|뭐|싸|저렴)/.test(raw))return true;
  if(squash(raw).length<=8&&found.some(r=>r.score<=3))return true;
  return false;
};
function collectLinks(items,intent,limit=4){
  const out=[],used=new Set();
  for(const r of items){
    if(out.length>=limit)break;
    if(r.item.kind==='phone'){
      for(const l of (r.links||[]).slice(0,3)){
        if(used.has(l.href))continue;used.add(l.href);
        out.push({label:r.item.name+' '+l.label+' 보기',href:l.href});
        if(out.length>=limit)break;
      }
    }else{
      const href=resolvedHrefFor(r.item,intent);
      if(!href||used.has(href))continue;used.add(href);
      out.push({label:r.item.name+' 보기',href});
    }
  }
  return out;
}
function answer(raw){
  const text=String(raw||'').trim();
  if(!text)return null;
  const found=search(text);
  if(!shouldAnswer(found.intent,found,text))return null;
  const picks=[];const seen=new Set();
  for(const r of found){
    if(picks.length>=4)break;
    if(r.item.kind==='phone'&&!(r.links||[]).length)continue;
    const key=r.item.kind==='phone'?r.item.name:r.item.href;
    if(seen.has(key))continue;seen.add(key);
    picks.push(r);
  }
  if(!picks.length)return null;
  const labels=describeIntent(found.intent);
  const lines=[(labels.length?labels.join(' · ')+' 조건에 맞는 ':'검색 결과 ')+'등록 상품 '+found.length+'개를 찾았어요.'+(found.length>picks.length?' (먼저 볼 '+picks.length+'개)':'' )];
  picks.forEach((r,i)=>{lines.push(`${i+1}. **${r.item.name}** — ${answerDetail(r.item)}`);});
  lines.push('표시 요금은 등록 기준이며 할인 기간·재고·개통 조건은 상담에서 확인해 주세요.');
  const links=collectLinks(picks,found.intent,4);
  return {text:lines.join('\n'),items:picks.map(r=>r.item),links,intent:found.intent,count:found.length};
}
function relatedLinks(raw,limit=3){
  const text=String(raw||'').trim();
  if(!text)return [];
  let found;try{found=search(text);}catch(_){return [];}
  const intent=found.intent;
  const relevant=intent.category||intent.budget||intent.unlimited||intent.heavy||intent.dataMin!=null||intent.network||intent.voiceMin!=null||intent.voiceUnlimited||intent.speed;
  if(!relevant||!found.length)return [];
  return collectLinks(found,intent,limit);
}
function ensureReady(){return load().catch(()=>{});}

window.WoongbiStoreSearch={load,ensureReady,search,answer,relatedLinks,parseIntent,normalize:squash};

open.addEventListener('click',()=>{if(!dialog.open){dialog.showModal();input.focus();render();load();}});
document.getElementById('wb-search-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>open.focus());
input.addEventListener('input',()=>{limit=24;filter='all';render()});
document.getElementById('wb-search-form').addEventListener('submit',e=>{e.preventDefault();filter='all';limit=24;render();input.blur()});
})();
