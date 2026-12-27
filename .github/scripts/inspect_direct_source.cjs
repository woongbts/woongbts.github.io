'use strict';
const fs=require('node:fs');
const {SOURCE_URL,sourceNavigation,assessCapture}=require('./sync_direct_catalog.cjs');

const MAX_ATTEMPTS=2;
const RETRY_DELAY_MS=8000;

function captureErrorKind(error){
  if(error?.name==='TimeoutError'||/ERR_TIMED_OUT/.test(String(error?.message)))return 'navigation_timeout';
  if(/ERR_CONNECTION_(?:RESET|REFUSED|CLOSED)/.test(String(error?.message)))return 'connection_transient';
  // Unknown or policy/HTTP failures are never assumed to be transient.
  return 'browser_navigation_error';
}

async function inspectAttempt(page){
  let documentResponse=null;
  let navigation=null;
  let captureError=null;
  let snapshot=null;
  const responses=[];
  const onResponse=async r=>{
    try{
      const u=new URL(r.url());
      if(u.hostname==='www.eyagi.co.kr'&&/xhr|fetch/.test(r.request().resourceType())){
        const content=await r.text();
        responses.push({url:u.pathname,status:r.status(),content:content.slice(0,120000)});
      }
    }catch{}
  };
  page.on('response',onResponse);
  try{
    try{
      documentResponse=await page.goto(SOURCE_URL,{waitUntil:'domcontentloaded',timeout:30000});
    }catch(error){captureError=captureErrorKind(error);}
    navigation=sourceNavigation(page.url(),documentResponse?.status()??null);
    if(documentResponse&&!sourceNavigation(documentResponse.url(),documentResponse.status()).sameSource){
      navigation.sameSource=false;
    }
    // Wait only on the expected public catalog and only for the same rendered
    // total/row structure the strict publisher checks. No generic button clicks.
    if(!captureError&&navigation.sameSource&&navigation.httpStatus>=200&&navigation.httpStatus<300){
      await page.waitForFunction(()=>{
        const body=document.body?.innerText??'';
        // Stop before a second navigation if a denial or known outage is visible.
        if(/access denied|request blocked|automated (?:traffic|requests)|verify (?:that )?you are human|captcha|too many requests|접근이 (?:차단|제한)|자동화된 접근|보안문자|service is temporarily unavailable|service unavailable|일시적으로 서비스를 이용할 수 없|서비스가 일시적으로|잠시 후 다시 (?:시도|이용)/i.test(body))return true;
        const lines=body.split(/\r?\n/).map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean);
        const totals=lines.filter(s=>/^총\s*[\d,]+개$/.test(s));
        if(totals.length!==1)return false;
        const count=Number(totals[0].replace(/\D/g,''));
        const starts=lines.filter(s=>/^(SKT|KT|LGU\+)\s*(평생|\d+개월)\s*할인(?:인터넷 결합)?$/.test(s));
        // Price lines also need to be loaded, not just empty card shells.
        return count>0&&starts.length===count&&lines.filter(s=>/^월\s*[\d,]+원$/.test(s)).length>=2*count;
      },undefined,{timeout:8000,polling:250}).catch(()=>{});
    }
    // Recheck final route after rendering: a client-side redirect is not the
    // requested agent catalog even if the original main response was HTTP 200.
    navigation=sourceNavigation(page.url(),documentResponse?.status()??null);
    if(documentResponse&&!sourceNavigation(documentResponse.url(),documentResponse.status()).sameSource)navigation.sameSource=false;
    if(navigation.sameSource){
      try{
        snapshot=await page.evaluate(()=>({
          title:document.title,
          text:document.body?.innerText.slice(0,120000)??'',
          scripts:[...document.scripts].map(s=>s.src||s.textContent.slice(0,12000)),
          cards:[...document.querySelectorAll('[class*="plan"],[class*="rate"],[class*="product"],[class*="charge"],tr')].slice(0,500).map(x=>({tag:x.tagName,cls:x.className,text:x.innerText?.slice(0,1500)}))
        }));
      }catch{captureError=captureError??'snapshot_error';}
    }
    return {navigation,snapshot,responses,captureError};
  }finally{page.off('response',onResponse);}
}

async function inspectWithRetry(capture,delay,report=()=>{}){
  const attempts=[];
  let final;
  for(let number=1;number<=MAX_ATTEMPTS;number++){
    try{final=await capture();}catch{final={navigation:null,snapshot:null,responses:[],captureError:'unexpected_capture_error'};}
    const assessment=assessCapture(final);
    const summary={attempt:number,navigation:final.navigation,result:assessment.kind,reason:assessment.message};
    attempts.push(summary);
    report(summary);
    if(assessment.kind==='verified'||!assessment.retryable||number===MAX_ATTEMPTS)break;
    await delay(RETRY_DELAY_MS);
  }
  return {...final,attempts};
}

async function main(){
  const {chromium}=require('playwright');
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage({locale:'ko-KR'});
    const output=await inspectWithRetry(()=>inspectAttempt(page),ms=>page.waitForTimeout(ms),info=>console.log('DIRECT SOURCE ATTEMPT',JSON.stringify(info)));
    fs.writeFileSync('/tmp/eyagi-source.json',JSON.stringify(output,null,2));
    console.log('Official catalog capture complete; publisher validates exact route, response and complete content before updating any price or date.');
  }finally{await browser.close();}
}

if(require.main===module)main().catch(error=>{console.error('DIRECT SOURCE CAPTURE FAILED:',error?.name??'Error');process.exitCode=1;});
module.exports={captureErrorKind,inspectWithRetry,MAX_ATTEMPTS,RETRY_DELAY_MS};
