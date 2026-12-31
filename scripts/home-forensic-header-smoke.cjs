'use strict';
const {dismissTelecomNotice}=require('./ai-call-notice-smoke.cjs');
const assert=require('node:assert/strict');
const origin='http://127.0.0.1:4173';

async function checkForensicHeader(browser) {
  const context=await browser.newContext({viewport:{width:1280,height:900},deviceScaleFactor:1,serviceWorkers:'block'});
  try {
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort('blockedbyclient'));
    const page=await context.newPage();
    for(const width of [821,900,1024,1280,1600,320,360,375,390,430,640]){
      const desktop=width>=821;
      await page.setViewportSize({width,height:900});
      await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await dismissTelecomNotice(page);
      const shown=page.locator(desktop?'.wb-header-forensic-desktop':'.wb-header-forensic');
      const hidden=page.locator(desktop?'.wb-header-forensic':'.wb-header-forensic-desktop');
      await shown.waitFor({state:'visible'});
      assert(await hidden.isHidden(),'exactly one visible forensic shortcut at '+width+'px');
      assert.equal(await shown.getAttribute('href'),'/forensic/');
      assert.equal(await shown.locator('img').getAttribute('src'),'/forensic/favicon.png');
      await page.waitForFunction(selector=>{const x=document.querySelector(selector+' img');return x?.complete&&x.naturalWidth>0},desktop?'.wb-header-forensic-desktop':'.wb-header-forensic');
      const metrics=await page.evaluate(({desktop})=>{
        const h=document.querySelector('.wb-home-header');
        const rect=el=>{const r=el.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
        const control=selector=>{const el=h.querySelector(selector);return el?{...rect(el),bg:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth}:null};
        const shortcut=desktop?'.wb-header-forensic-desktop':'.wb-header-forensic';
        return {header:rect(h),bodyWidth:document.documentElement.scrollWidth,forensic:control(shortcut),image:control(shortcut+' img'),label:control(shortcut+' strong'),brand:control('.brand'),rental:control('.rental-badge'),search:control('.wb-search-open'),call:control('.header-call'),certificate:control('.wb-header-preconsent'),menuToggle:control('.mobile-menu-toggle'),lower:control('.wb-forensic-menu'),lowerNeighbor:control('.menu a:first-child')};
      },{desktop});
      const {header,forensic,image,label,brand,rental,search,call,certificate,menuToggle,lower,lowerNeighbor}=metrics;
      assert(forensic.height>=44&&forensic.width>=85,'readable 44px forensic link at '+width+'px');
      assert.equal(forensic.bg,'rgb(19, 43, 70)','forensic shortcut uses navy at '+width+'px');
      assert.equal(label.color,'rgb(255, 255, 255)','forensic shortcut white label at '+width+'px');
      assert(image.width>=26&&image.height>=26,'real favicon readable at '+width+'px');
      assert(image.left>=forensic.left&&image.right<=label.left&&label.right<=forensic.right&&label.width>40,'favicon and label fully fit at '+width+'px');
      const row=desktop?[brand,forensic,search,rental,call,certificate]:[forensic,certificate];
      for(const item of row){
        assert(item.width>0&&item.height>0&&item.left>=header.left-1&&item.right<=header.right+1&&item.left>=-1&&item.right<=width+1,'header control fits at '+width+'px '+JSON.stringify({item,header}));
        assert(Math.abs((item.top+item.bottom)/2-(forensic.top+forensic.bottom)/2)<5,'header controls centered on same row at '+width+'px '+JSON.stringify({item,forensic}));
      }
      for(let i=1;i<row.length;i++)assert(row[i-1].right<=row[i].left+1,'header controls must not overlap at '+width+'px: '+JSON.stringify(row));
      assert(metrics.bodyWidth<=width+2,'page has no horizontal overflow at '+width+'px');
      if(desktop){
        assert(lower.height>=44&&lower.width>0&&lower.top>=forensic.bottom,'lower forensic navigation remains visible at '+width+'px');
        assert.equal(lower.color,lowerNeighbor.color,'lower forensic nav uses ordinary text tone');
        assert.equal(lower.bg,lowerNeighbor.bg,'lower forensic nav is not a filled duplicate');
        assert.equal(await page.locator('.wb-forensic-menu').getAttribute('href'),'/forensic/');
      }else{
        const primary=[brand,rental,menuToggle,search].filter(x=>x&&x.width>0);
        primary.sort((a,b)=>a.left-b.left);
        for(let i=0;i<primary.length;i++){
          assert(primary[i].left>=-1&&primary[i].right<=width+1&&primary[i].bottom<=forensic.top+1,'mobile first header row remains visible at '+width+'px');
          if(i)assert(primary[i-1].right<=primary[i].left+1,'mobile first header row does not overlap at '+width+'px');
        }
      }
      console.log('Forensic header PASS',width+'px',desktop?'desktop':'mobile');
    }
    for(const [width,selector] of [[1024,'.wb-header-forensic-desktop'],[390,'.wb-header-forensic']]){
      await page.setViewportSize({width,height:900});
      await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await dismissTelecomNotice(page);
      await page.locator(selector).click();
      await page.waitForURL(url=>url.pathname==='/forensic/');
    }
  }finally{await context.close()}
}
module.exports=checkForensicHeader;
if(require.main===module){
  const {chromium}=require('playwright');
  (async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});try{await checkForensicHeader(browser)}finally{await browser.close()}})().catch(error=>{console.error(error);process.exitCode=1});
}
