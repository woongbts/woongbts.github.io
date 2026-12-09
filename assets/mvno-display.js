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
    let base=raw||'확인 필요',qos='확인 필요',speed=null;
    if(unique.length===1&&!noQos){
      speed=unique[0];
      qos=(/\d+(?:\.\d+)?\s*(?:GB|MB|TB)/i.test(raw)?'소진 후 최대 ':'최대 ')+speed;
      // Remove a trailing throttle clause only, retaining monthly and daily allocations.
      const stripped=raw.replace(/\s*(?:\+|,|\/|소진\s*후|이후)\s*(?:최대\s*)?\d+(?:\.\d+)?\s*[kmg](?:bps|bit\/s|b\/s)\s*(?:무제한|속도\s*제한|제공)?\s*$/i,'').trim();
      if(stripped&&stripped!==raw)base=stripped;
    }else if(!unique.length&&noQos){
      qos='미제공 (소진 후 조건 확인)';
    }else if(!unique.length&&/완전\s*무제한|속도\s*제한\s*없(?:음|는)|무제한\s*\(\s*속도\s*제한\s*없음\s*\)/i.test(raw)&&!/\d+(?:\.\d+)?\s*(?:GB|MB|TB)/i.test(raw)){
      qos='속도 제한 없음';
    }
    return {base,qos,speed,raw};
  }
  const qosLabel=plan=>'QoS: '+dataTerms(plan).qos;
  window.WoongbiMvnoDisplay={clean,recommend,dataTerms,qosLabel,groups:fallbackGroups};
})();
