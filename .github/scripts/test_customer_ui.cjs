const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
class Element {
  constructor() { this.children=[];this.events={};this.classList={add(){},remove(){}};this.isConnected=true; }
  append(...items) {this.children.push(...items);}
  setAttribute() {}
  addEventListener(k,f) {this.events[k]=f;}
  focus() {}
  select() {this.selected=true;}
  showModal() {this.open=true;}
  close() {this.open=false;this.events.close?.();}
  remove() {this.isConnected=false;}
  querySelector(key) {return (this.selectors ||= {})[key] ||= new Element();}
}
const flush=()=>new Promise(r=>setImmediate(r));
async function quote(fails) {
  const body=new Element();
  const context={window:{},document:{body,activeElement:new Element(),getElementById:()=>null,createElement:()=>new Element()},navigator:{clipboard:{writeText:async()=>{if(fails)throw Error('denied');}}}};
  vm.runInNewContext(fs.readFileSync('assets/quote-handoff.js','utf8'),context);
  context.window.WoongbiQuoteHandoff.open('공개 테스트 견적');await flush();
  const dialog=body.children[0],status=dialog.querySelector('[role="status"]');
  assert.match(status.textContent,fails?/자동 복사가 되지 않았습니다/:/견적을 복사했습니다/);
  assert.equal(dialog.querySelector('textarea').value,'공개 테스트 견적');
  if(fails)assert.equal(dialog.querySelector('textarea').selected,true);
  dialog.close();assert.equal(dialog.isConnected,false);
}
async function quotePreview({rent=false,abort=false}={}) {
  const body=new Element(),shared=[],copied=[];let prints=0,tracked=0;
  const win={print(){prints++;}};
  const context={window:win,document:{body,activeElement:new Element(),getElementById:()=>null,createElement:()=>new Element()},navigator:{
    clipboard:{writeText:async value=>{copied.push(value);}},
    share:async payload=>{if(abort){const e=Error('cancel');e.name='AbortError';throw e;}shared.push(payload);}
  }};
  vm.runInNewContext(fs.readFileSync('assets/quote-handoff.js','utf8'),context);
  const url=rent?'https://woongbts.kr/rental/product/example/?term=60':'https://woongbts.kr/rates.html?tab=mobile';
  const text='선택한 조건\n예상 월 납부액: 20,000원\n견적 링크: '+url;
  win.WoongbiQuoteHandoff.preview(text,{kind:rent?'rental':'phone',url,onShare:()=>tracked++});
  await flush();
  const dialog=body.children[0];
  assert.equal(copied.length,0,'preview does not automatically copy');
  assert.equal(shared.length,0,'preview does not share before explicit action');
  assert.equal(prints,0,'preview does not automatically print');
  assert.equal(dialog.querySelector('.quote-sheet-paper pre').textContent,text,'preview is a safe text snapshot');
  assert.equal(dialog.querySelector('[data-kakao]').href,rent?'https://pf.kakao.com/_xbrVrxb':'https://pf.kakao.com/_nWwNT/chat');
  dialog.querySelector('[data-share]').events.click();await flush();
  if(abort){assert.equal(tracked,0);assert.equal(copied.length,0);}
  else {
    assert.equal(shared[0].url,url);
    assert.doesNotMatch(shared[0].text,/https:/,'native payload does not duplicate URL');
    assert.equal(tracked,1);
  }
  dialog.querySelector('[data-copy]').events.click();await flush();
  assert.equal(copied[0],text,'copy preserves exact visible conditions and link');
  dialog.querySelector('[data-print]').events.click();
  assert.equal(prints,1,'only explicit print invokes print');
  dialog.close();
}
function phoneQuoteSheet() {
  const source=fs.readFileSync('assets/rates.min.js','utf8');
  const helper=source.slice(source.indexOf('function quoteSheetMoney('),source.indexOf('function se(){'));
  assert(helper.includes('window.WoongbiQuoteSheet'),'public share builder must be exported');
  const q={known:true,monthly:28000,price:300000,support:300000,principal:0,inst:{monthly:0},service:28000};
  let neutral=null,requested=null;
  const context={URL,URLSearchParams,Number,location:{origin:'https://woongbts.kr'},window:{
    WoongbiQuoteApi:{state:()=>({device_id:'SKU',plan_id:'PLAN',welfare_type:'personal-eligibility-test'}),get:(state)=>{requested=state;return neutral;}},
    WoongbiMobileCards:{appendUrl:url=>{url.searchParams.set('ccard','CARD');url.searchParams.set('celigible','1');},quoteLines:()=>['카드 혜택: 테스트']}
  },G:()=>({id:'SKU',name:'테스트 휴대폰'}),O:()=>({id:'PLAN',name:'테스트 요금제',monthly_fee:28000}),I:{value:'KT'},K:{value:'신규가입'},j:{value:'support'},D:{value:'24'},H:{value:'none'},e:value=>Number(value).toLocaleString('ko-KR')+'원',ce:()=>q};
  vm.runInNewContext(helper,context);
  let quote=context.window.WoongbiQuoteSheet.publicQuote();
  assert.match(quote.text,/예상 월 납부액: 28,000원/);
  assert.match(quote.text,/공시지원금: 300,000원/);
  assert.match(quote.text,/단말 할부원금: 0원/);
  assert.match(quote.text,/월 단말금 \(할부이자 포함\): 0원/);
  let url=new URL(quote.url);
  assert.equal(url.searchParams.get('c'),'KT');
  assert.equal(url.searchParams.get('d'),'SKU');
  assert.equal(url.searchParams.get('p'),'PLAN');
  assert.equal(url.searchParams.get('mo'),'24');
  assert.equal(url.searchParams.get('ccard'),'CARD');
  assert(!url.searchParams.has('celigible')&&!url.searchParams.has('w')&&!url.searchParams.has('qid'));
  context.H.value='personal-eligibility-test';
  quote=context.window.WoongbiQuoteSheet.publicQuote();
  assert.equal(requested.welfare_type,'none');
  assert.doesNotMatch(quote.text,/personal-eligibility-test|예상 월 납부액:|카드 혜택: 테스트/);
  assert.match(quote.text,/자동 계산 금액을 불러오지 못해/,'unknown public quote must not guess');
  url=new URL(quote.url);
  assert(!url.searchParams.has('w')&&!url.searchParams.has('ccard'));
  neutral=q;
  assert.match(context.window.WoongbiQuoteSheet.publicQuote().text,/예상 월 납부액: 28,000원/);
}
async function notice() {
  const mount=new Element();
  mount.hidden=true;
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const context={URL,Intl,Date,location:{origin:'https://example.invalid'},document:{getElementById:id=>id==='support-notice-home'?mount:null,createElement:()=>new Element()},fetch:async()=>({ok:true,json:async()=>({version:1,id:'test',date:today,notice_total_count:1,changes:[{carrier:'SKT',device:'테스트 기종',plan:'테스트 요금제',monthly_fee:100000,join:'기기변경',before:500000,after:600000}]})})};
  vm.runInNewContext(fs.readFileSync('assets/support-notice.js','utf8'),context);await flush();
  assert.equal(mount.children.length,1,'verified changes show one inline notice');
  assert.equal(mount.hidden,false,'the inline notice reveals its home mount');
  const banner=mount.children[0];
  assert.equal(banner.className,'support-notice');
  assert.equal(banner.children[0].className,'support-notice-headline','headline stays the details summary');
  assert.equal(banner.children[1].children[0].className,'support-notice-summary','verified amounts come before the details');
}
function forensicInquiry() {
  const html=fs.readFileSync('forensic/index.html','utf8');
  const section=html.match(/<section[^>]*id="inquiry"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section,'initial inquiry section exists');
  for(const type of ['deleted','damaged','evidence','security']) {
    const detail=section.match(new RegExp('<details data-inquiry-type="'+type+'">([\\s\\S]*?)<\\/details>'));
    assert.ok(detail,'each situation has its own native disclosure: '+type);
    assert.match(detail[1],/<summary>[^<]+<\/summary>/);
    assert.match(detail[1],/알려주실 내용/);
    assert.match(detail[1],/문의 예시/);
    assert.match(detail[1],/inquiry-type-caution/);
  }
  assert.equal((section.match(/data-inquiry-type=/g)||[]).length,4);
  assert.match(section,/비밀번호, 인증번호, 신분증/);
  assert.match(section,/본인 소유 또는 적법한 권한/);
  assert.match(section,/href="#first-aid"/);
  assert.match(section,/href="tel:0513437677"/);
  assert.match(section,/href="https:\/\/pf\.kakao\.com\/_wxfGkX\/chat"/);
  assert.doesNotMatch(html,/href="https:\/\/pf\.kakao\.com\/_nWwNT\/chat"/,'forensic uses dedicated channel');
  assert.doesNotMatch(section,/<(?:input|form)\b/i,'guidance never collects private data');
  assert.equal((section.match(/<textarea\b/g)||[]).length,1,'only one copy-only template');
  assert.match(section,/<textarea\b[^>]*\bid="wb-inquiry-template"[^>]*\breadonly\b[^>]*>/i);
  assert.match(section,/<button type="button"[^>]*id="wb-inquiry-copy-btn"/);
  const copyScript=html.match(/<script id="wb-forensic-copy-script">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(copyScript,'copy template has local behavior');
  assert.doesNotMatch(copyScript,/\b(?:fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage)\b/,'template does not send or store data');
  assert.match(copyScript,/navigator\.clipboard\.writeText/);
  assert.match(html,/직접 데이터복구, 기기 수탁, 전문 분석·감정 및 법원 제출용 감정서 발급은 현재 제공하지 않습니다/);
  assert.match(html,/@media\(max-width:600px\)\{\.inquiry-types-grid\{grid-template-columns:1fr\}/);
}
(async()=>{forensicInquiry();await quote(false);await quote(true);await quotePreview();await quotePreview({rent:true});await quotePreview({abort:true});phoneQuoteSheet();await notice();console.log('Customer UI: clipboard, support notice and privacy-safe forensic guidance passed');})().catch(e=>{console.error(e);process.exitCode=1;});
