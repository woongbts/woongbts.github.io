const {chromium}=require('playwright');const fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true});try{const page=await browser.newPage({locale:'ko-KR'});const responses=[];page.on('response',async r=>{try{const u=new URL(r.url());if(u.hostname==='www.eyagi.co.kr'&&/xhr|fetch/.test(r.request().resourceType())){const content=await r.text();responses.push({url:u.pathname,status:r.status(),content:content.slice(0,120000)})}}catch{}});
await page.goto('https://www.eyagi.co.kr/shop/agent/postpaid.php?tag=event&agent_code=GHS0251',{waitUntil:'domcontentloaded',timeout:30000});
await page.waitForTimeout(3500);
const button=page.getByText('확인',{exact:true}).filter({visible:true});if(await button.count()===1)await button.click().catch(()=>{});
await page.waitForTimeout(4500);
const snapshot=await page.evaluate(()=>({title:document.title,text:document.body.innerText.slice(0,120000),scripts:[...document.scripts].map(s=>s.src||s.textContent.slice(0,12000)),cards:[...document.querySelectorAll('[class*="plan"],[class*="rate"],[class*="product"],[class*="charge"],tr')].slice(0,500).map(x=>({tag:x.tagName,cls:x.className,text:x.innerText?.slice(0,1500)}))}));
fs.writeFileSync('/tmp/eyagi-source.json',JSON.stringify({snapshot,responses},null,2));console.log('VISIBLE TEXT',snapshot.text.slice(0,18000));console.log('SCRIPTS',snapshot.scripts.map(s=>s.slice(0,1600)));console.log('XHR',responses.map(r=>({url:r.url,status:r.status,preview:r.content.slice(0,3500)})));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
