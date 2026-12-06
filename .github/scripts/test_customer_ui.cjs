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
(async()=>{await quote(false);await quote(true);await notice();console.log('Customer UI: clipboard failure, success and inline support notice passed');})().catch(e=>{console.error(e);process.exitCode=1;});
