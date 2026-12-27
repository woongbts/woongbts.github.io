/* Scoped attribution handoff for public regional pages. No collection, storage or network I/O. */
(function(){
  'use strict';
  const allowed=new Set(['naver','naver-search','naver-place','naver-blog','google','google-search','google-business','daum','daum-search','bing','bing-search','instagram','facebook','tiktok','threads','youtube','kakao','kakao-channel','kakao-map','daangn']);
  const token=(v,max)=>typeof v==='string'&&v.length<=max&&/^[a-zA-Z0-9][-a-zA-Z0-9_.]*$/.test(v)?v:'';
  const source=v=>{v=String(v||'').toLowerCase();const alias={'google-search':'google','daum-search':'daum','bing-search':'bing'};return allowed.has(v)?alias[v]||v:/^(?:[a-z0-9-]+\.)*search\.naver\.com$/.test(v)?'naver-search':''};
  function incoming(page,ctx={}){
    const p=new URL(page).searchParams;
    const explicitSource=source(p.get('utm_source'))||source(p.get('src'));
    const explicitCampaign=token(p.get('utm_campaign'),100);
    const explicitMedium=token(p.get('utm_medium'),80);
    // Keep an explicit campaign (not a region's internally generated fallback) when present.
    // For untagged intermediate local pages, reuse the site's existing session context only.
    if(explicitSource||explicitCampaign&&explicitMedium!=='internal'){
      return {source:explicitSource,campaign:explicitCampaign,medium:explicitMedium==='internal'?'':explicitMedium};
    }
    if(!p.has('utm_campaign')&&!p.has('src')&&!p.has('utm_source')){
      const s=source(ctx.source),campaign=token(ctx.campaign,100),medium=token(ctx.medium,80);
      if(s&&campaign&&medium!=='internal')return {source:s,campaign,medium};
    }
    return {};
  }
  function destination(path){
    return path==='/rates.html'||/^\/(?:manduk|deokcheon|hwamyeong)-[a-z-]+\.html$/.test(path)||
      /^\/(?:direct(?:\/tip)?|freet\/apply|forensic)\/$/.test(path)||/^\/rental\/(?:product\/[a-z0-9-]+\/|[a-z0-9-]+\/)?$/.test(path)&&path!=='/rental/ops/';
  }
  function handoff(href,page,ctx){
    let from,to;
    try{from=new URL(page);to=new URL(href,from)}catch{return href}
    if(!href||href[0]==='#'||to.origin!==from.origin||!destination(to.pathname))return href;
    const a=incoming(page,ctx);
    if(!a.source&&!a.campaign)return href;
    if(a.source)to.searchParams.set('utm_source',a.source);
    if(a.campaign)to.searchParams.set('utm_campaign',a.campaign);
    if(a.medium)to.searchParams.set('utm_medium',a.medium);
    else if(to.searchParams.get('utm_medium')==='internal')to.searchParams.delete('utm_medium');
    return to.pathname+to.search+to.hash;
  }
  if(typeof module==='object'&&module.exports){module.exports={incoming,handoff};return}
  if(typeof document==='undefined')return;
  function context(){try{return window.woongbiSiteAnalyticsContext?.()||{}}catch{return {}}}
  function apply(a){if(!a||!a.getAttribute)return;const old=a.getAttribute('href');if(!old)return;const next=handoff(old,location.href,context());if(next!==old)a.setAttribute('href',next)}
  function applyAll(){document.querySelectorAll('a[href]').forEach(apply)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',applyAll,{once:true});else applyAll();
  // Existing prepaid plan links are refreshed asynchronously: update those same anchors, not new tracking.
  if(typeof MutationObserver==='function')new MutationObserver(records=>{for(const record of records)apply(record.target)}).observe(document.body||document.documentElement,{subtree:true,attributes:true,attributeFilter:['href']});
  document.addEventListener('click',e=>apply(e.target.closest?.('a[href]')),true);
})();
