/* Customer-facing MVNO rendering helpers. Assortment and picks are server-owned. */
(() => {
  const fallbackGroups = [
    {key:'light',title:'월 부담 가볍게',description:'데이터를 적게 쓰고 요금을 낮추고 싶다면'},
    {key:'daily',title:'일상용으로 균형 있게',description:'카카오톡·검색 등 일상 사용량에 맞춰 비교'},
    {key:'data',title:'데이터 넉넉하게',description:'외부에서 데이터를 많이 쓴다면'}
  ];
  function clean(data) {
    return data && typeof data === 'object' ? data : {meta:{},providers:[],plans:[],groups:fallbackGroups,recommendations:{}};
  }
  function recommend(data, selected='all') {
    data=clean(data);
    const groups=Array.isArray(data.groups)&&data.groups.length?data.groups:fallbackGroups;
    const recommendations=data.recommendations||{};
    return groups.filter(group=>selected==='all'||group.key===selected).flatMap(group=>{
      const plans=Array.isArray(recommendations[group.key])?recommendations[group.key]:[];
      return plans.slice(0,selected==='all'?1:3).map(plan=>({plan,group}));
    });
  }
  // Only show confirmed post-quota speed; never infer a speed from a plan name.
  function dataTerms(plan={}) {
    const raw=String(plan.data||'').normalize('NFKC').trim();
    const explicit=[plan.qos,plan.qos_speed,plan.qos_speed_text,plan.post_quota_speed,plan.after_data_speed,plan.throttle_speed].filter(v=>typeof v==='string'&&v.trim()).join(' ');
    const text=raw+' '+explicit;
    const speedRe=/(\d+(?:\.\d+)?)\s*([kmg])(?:bps|bit\/s|b\/s)(?![a-z])/gi;
    const speeds=[...text.matchAll(speedRe)].map(m=>Number(m[1])+(m[2].toLowerCase()==='k'?'Kbps':m[2].toLowerCase()==='g'?'Gbps':'Mbps'));
    const unique=[...new Set(speeds)];
    const noQos=/^(?:없음|미제공|none|not provided)$/i.test(explicit.trim())||/소진\s*후\s*(?:안심\s*옵션\s*없음|차단)|QoS\s*(?:없음|미제공)/i.test(text);
    let base=raw||'확인 필요',qos='',speed=null;
    if(unique.length===1&&!noQos){
      speed=unique[0];
      qos=(/\d+(?:\.\d+)?\s*(?:GB|MB|TB)/i.test(raw)?'소진 후 최대 ':'최대 ')+speed;
      // Remove a trailing throttle clause only, retaining monthly and daily allocations.
      const stripped=raw.replace(/\s*(?:\+|,|\/|소진\s*후|이후)\s*(?:최대\s*)?\d+(?:\.\d+)?\s*[kmg](?:bps|bit\/s|b\/s)\s*(?:무제한|속도\s*제한|제공)?\s*$/i,'').trim();
      if(stripped&&stripped!==raw)base=stripped;
    }
    return {base,qos,speed,raw};
  }
  // A real monthly allowance is distinct from daily data and post-quota speed.
  const dataBuckets = Object.freeze({
    lt5:[0,5,'5GB 미만'],
    '5to10':[5,10,'5~9GB'],
    '10to20':[10,20,'10~19GB'],
    '20to30':[20,30,'20~29GB'],
    '30to50':[30,50,'30~49GB'],
    '50to100':[50,100,'50~99GB'],
    gte100:[100,Infinity,'100GB 이상']
  });
  function dataAllowance(plan={}) {
    const raw=String(plan.data||'').normalize('NFKC').trim();
    const inGb=(value,unit)=>Number(value)*(unit.toUpperCase()==='TB'?1024:unit.toUpperCase()==='MB'?1/1024:1);
    const daily=raw.match(/(?:매일|일)\s*(\d+(?:\.\d+)?)\s*(GB|MB|TB)\b/i)
      ||raw.match(/(\d+(?:\.\d+)?)\s*(GB|MB|TB)\s*(?:\/\s*일|씩\s*(?:매일|일)|매일)/i);
    if(daily)return {kind:'daily',gb:inGb(daily[1],daily[2])};
    const monthly=raw.match(/^(?:월(?:간)?\s*)?(\d+(?:\.\d+)?)\s*(GB|MB|TB)\b/i);
    if(monthly)return {kind:'monthly',gb:inGb(monthly[1],monthly[2])};
    return {kind:'unknown',gb:null};
  }
  function matchesDataBucket(plan,bucket) {
    if(bucket==='all')return true;
    const allowance=dataAllowance(plan);
    if(bucket==='daily')return allowance.kind==='daily';
    const range=dataBuckets[bucket];
    return !!range&&allowance.kind==='monthly'&&allowance.gb>=range[0]&&allowance.gb<range[1];
  }
  function dataBucketLabel(bucket) {
    return bucket==='daily'?'매일 제공':dataBuckets[bucket]?.[2]||'';
  }
  const qosLabel=plan=>{const qos=dataTerms(plan).qos;return qos?'QoS: '+qos:'';};
  window.WoongbiMvnoDisplay={clean,recommend,dataTerms,qosLabel,dataAllowance,matchesDataBucket,dataBucketLabel,groups:fallbackGroups};
})();
