'use strict';
const assert=require('node:assert/strict');
const {SOURCE_URL,sourceNavigation,assessCapture,refreshCatalog,parse}=require('./sync_direct_catalog.cjs');
const {inspectWithRetry,captureErrorKind,MAX_ATTEMPTS,RETRY_DELAY_MS}=require('./inspect_direct_source.cjs');
const catalog=require('../../direct/catalog.json');

const nav=(status=200,url=SOURCE_URL)=>sourceNavigation(url,status);
const capture=(text,navigation=nav(),captureError=null)=>({navigation,snapshot:{text},captureError,responses:[]});
const cash=n=>Number(n).toLocaleString('en-US')+'원';
const formatPlan=p=>[
  (p.net==='LG U+'?'LGU+':p.net)+' '+p.period+' 할인',p.name,p.data,
  ...(p.qos?['소진 후 최대 '+p.qos]:[]),...p.details,
  '월 '+cash(Math.max(p.price,p.after)),'월 '+cash(p.price),
  ...(p.duration===null?[]:[p.duration+'개월 후 '+cash(p.after)]),
  ...p.extras
].join('\n');
const complete=[ '공식 특가', '총 '+catalog.count+'개',...catalog.plans.map(formatPlan)].join('\n');
assert.equal(catalog.plans.length,catalog.count);
const parsed=parse(complete);
assert.equal(parsed.length,catalog.count);
assert.deepEqual(parsed.map(p=>[p.id,p.net,p.name,p.price,p.after,p.duration,p.qos]),catalog.plans.map(p=>[p.id,p.net,p.name,p.price,p.after,p.duration,p.qos]));
assert.equal(assessCapture(capture(complete)).kind,'verified');

const maintenance=capture('Service is temporarily unavailable. Please try again later.');
assert.equal(assessCapture(maintenance).kind,'upstream_unavailable');
assert.equal(assessCapture(maintenance).retryable,true);
assert.equal(assessCapture(capture('Bad gateway',nav(502))).retryable,true);
assert.equal(assessCapture(capture('Access denied',nav(503))).kind,'access_denied');
assert.equal(assessCapture(capture('Verify you are human',nav())).retryable,false);
for(const status of [401,403,429])assert.equal(assessCapture(capture(complete,nav(status))).kind,'access_denied');
assert.equal(assessCapture(capture(complete,nav(404))).kind,'unexpected_http');
assert.equal(assessCapture(capture(complete,nav(200,'https://www.eyagi.co.kr/shop/agent/index.php?agent_code=GHS0251'))).kind,'unexpected_destination');
assert.equal(assessCapture(capture(complete,nav(200,SOURCE_URL+'&net=LGU'))).kind,'unexpected_destination');
assert.equal(assessCapture(capture(complete,nav(200,SOURCE_URL.replace('GHS0251','other')))).kind,'unexpected_destination');
assert.equal(assessCapture(capture(complete,nav(200,SOURCE_URL.replace('https:','http:')))).kind,'unexpected_destination');
assert.equal(assessCapture(capture('unknown layout')).kind,'catalog_invalid');
assert.equal(assessCapture(capture('총 999개')).kind,'catalog_invalid');
assert.equal(assessCapture(capture(complete.replace('총 '+catalog.count+'개','총 '+(catalog.count+1)+'개'))).kind,'catalog_invalid');
assert.equal(assessCapture(capture(complete.replace('월 '+cash(catalog.plans[0].price),'월 1,,000원'))).kind,'catalog_invalid');
const duplicates=['총 2개',formatPlan(catalog.plans[0]),formatPlan(catalog.plans[0])].join('\n');
assert.equal(assessCapture(capture(duplicates)).kind,'catalog_invalid');

const timeout=capture('',nav(null,'about:blank'),'navigation_timeout');
assert.equal(assessCapture(timeout).kind,'network_transient');
assert.equal(assessCapture(capture(complete,null,'browser_navigation_error')).retryable,false);
assert.equal(assessCapture(capture('',nav(null,'https://another.example/'),'navigation_timeout')).retryable,false);
assert.equal(captureErrorKind({name:'TimeoutError'}),'navigation_timeout');
assert.equal(captureErrorKind({message:'net::ERR_CONNECTION_RESET'}),'connection_transient');
assert.equal(captureErrorKind({message:'net::ERR_BLOCKED_BY_ADMINISTRATOR'}),'browser_navigation_error');

let writes=0;
for(const invalid of [maintenance,capture('unknown layout'),capture(complete,nav(403)),capture(complete,nav(200,'https://www.eyagi.co.kr/')),timeout,{snapshot:{text:complete}}]){
  assert.throws(()=>refreshCatalog(invalid,'2026-12-27',()=>writes++),/DIRECT CATALOG NOT UPDATED/);
}
assert.equal(writes,0,'failed verification must leave both public files untouched');
refreshCatalog(capture(complete),'2026-12-27',(plans,date)=>{
  assert.equal(plans.length,catalog.count);
  assert.equal(date,'2026-12-27');
  writes++;
});
assert.equal(writes,1);

(async()=>{
  const valid=capture(complete);
  const denied=capture('Access denied',nav(403));
  async function expectAttempts(results,count,kind){
    let i=0;
    const delays=[];
    const reports=[];
    const output=await inspectWithRetry(async()=>results[i++],async ms=>delays.push(ms),info=>reports.push(info));
    assert.equal(i,count);
    assert.equal(delays.length,count-1);
    assert(delays.every(ms=>ms===RETRY_DELAY_MS));
    assert.equal(output.attempts.length,count);
    assert.equal(reports.length,count);
    assert.equal(assessCapture(output).kind,kind);
  }
  assert.equal(MAX_ATTEMPTS,2);
  await expectAttempts([valid],1,'verified');
  await expectAttempts([maintenance,valid],2,'verified');
  await expectAttempts([timeout,valid],2,'verified');
  await expectAttempts([maintenance,maintenance,valid],2,'upstream_unavailable');
  await expectAttempts([denied,valid],1,'access_denied');
  await expectAttempts([capture('broken layout'),valid],1,'catalog_invalid');
  await expectAttempts([capture(complete,nav(200,'https://www.eyagi.co.kr/')),valid],1,'unexpected_destination');
  console.log('DIRECT REFRESH PASS: exact route/status, '+catalog.count+' complete-plan fixture, strict prices/duplicates/count, no failed writes, bounded retries');
})().catch(e=>{console.error(e);process.exitCode=1;});
