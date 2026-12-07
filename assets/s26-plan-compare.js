(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const methods = {support: '공시지원금', contract: '선택약정'};
  const carriers = new Set(['SKT', 'KT', 'LGU+']);
  const joinTypes = new Set(['기기변경', '번호이동', '신규가입']);
  const fields = ['carrier', 'join-type', 'discount-method', 'device-select', 'plan-select', 'installment-months', 'welfare-type'];
  const baseS26 = /^(?:삼성\s+)?갤럭시\s*S26(?:\s*5G)?(?:\s+(?:256|512)\s*GB)?(?:\s*\(NEW\))?(?:\s*[·•]\s*SM-S942[A-Z0-9_-]*)?$/i;
  const label = select => select?.selectedOptions?.[0]?.textContent?.trim() || '';
  const amount = val => {
    if (!(typeof val === 'number' || typeof val === 'string' && /^\d+(?:\.\d+)?$/.test(val.trim()))) return null;
    const n = Math.round(Number(val));
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  };
  const won = val => typeof val === 'number' ? val.toLocaleString('ko-KR') + '원' : '상담 확인';

  function el(tag, text, css) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (css) node.style.cssText = css;
    return node;
  }

  function init() {
    const root = $('s26-plan-comparison');
    const sourcePlan = $('plan-select');
    const sourceModel = $('device-select');
    if (!root || !sourcePlan || !sourceModel) return;
    const read = () => {
      const model = label(sourceModel);
      if (!sourceModel.value || !baseS26.test(model)) return null;
      const carrier = $('carrier')?.value || '';
      const join_type = $('join-type')?.value || '';
      const method = $('discount-method')?.value || '';
      const months = Number($('installment-months')?.value);
      if (!carriers.has(carrier) || !joinTypes.has(join_type) || !Object.prototype.hasOwnProperty.call(methods, method) || !Number.isSafeInteger(months) || months <= 0) return null;
      const welfare_type = $('welfare-type')?.value || 'none';
      const plan_id = sourcePlan.value;
      return {
        model, carrier, current: label(sourcePlan), device_id: sourceModel.value, join_type, method, months, welfare_type, plan_id
      };
    };
    const options = planId => Array.from(sourcePlan.options).filter(o => o.value && o.value !== planId && !o.disabled && !o.hidden && !o.closest('optgroup[disabled]'));
    const key = state => state && [state.carrier,state.device_id,state.join_type,state.method,state.months,state.welfare_type,state.plan_id].join('|');

    const title = el('h3', 'S26 요금제 두 가지 비교');
    title.id = 's26-plan-comparison-title';
    root.setAttribute('aria-labelledby', title.id);
    const subtitle = el('p');
    subtitle.className = 's26-plan-compare-context';
    const choice = el('select', '', 'width:100%;min-height:44px;font-size:16px');
    choice.id = 's26-alternate-plan';
    const legend = el('label', '비교할 다른 요금제');
    legend.className = 's26-plan-compare-label';
    legend.htmlFor = choice.id;
    const action = el('button', '같은 조건으로 비교', 'min-height:44px;font-size:16px');
    action.type = 'button';
    action.id = 's26-plan-compare-run';
    const status = el('p');
    status.id = 's26-plan-compare-status';
    status.setAttribute('role','status');
    const results = el('div', '', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px');
    results.id = 's26-plan-compare-results';
    const caveat = el('p', '선택한 요금제를 그대로 쓰는 기준의 예상 금액이에요. 유지해야 하는 기간, 중간에 바꿀 수 있는 조건과 부가서비스는 이 비교에 포함되지 않으니 상담에서 확인해 주세요.');
    caveat.className = 's26-plan-compare-caveat';
    root.replaceChildren(title, subtitle, legend, choice, action, status, results, caveat);
    let lastKey = null;
    let lists = '';
    let generation = 0;

    function refresh() {
      const state = read();
      const currentKey = key(state);
      root.hidden = !state;
      const cleared = lastKey !== currentKey;
      if (cleared) {
        lastKey = currentKey;
        generation++;
        results.replaceChildren();
        choice.value = '';
        status.textContent = '';
        action.disabled = false;
      }
      if (!state) return;
      subtitle.textContent = [state.carrier, state.join_type, methods[state.method], state.months + '개월'].join(' · ') + ' 기준 · 현재 선택은 바뀌지 않아요.';
      const candidates = state.plan_id ? options(state.plan_id) : [];
      const fingerprint = JSON.stringify(candidates.map(o => [o.value,o.textContent]));
      if (fingerprint !== lists || !choice.options.length) {
        lists = fingerprint;
        const prior = choice.value;
        const none = el('option','비교할 요금제를 선택해 주세요');
        none.value = '';
        const rendered = candidates.map(opt => {
          const next = el('option',opt.textContent?.trim());
          next.value = opt.value;
          return next;
        });
        choice.replaceChildren(none, ...rendered);
        if (candidates.some(opt => opt.value === prior)) choice.value = prior;
        else if (prior) {
          generation++;
          results.replaceChildren();
          status.textContent = '';
          action.disabled = false;
        }
      }
      choice.disabled = !state.plan_id || !candidates.length;
      if (cleared || !choice.value) action.disabled = !choice.value;
      if (!state.plan_id) status.textContent = '먼저 위에서 기준 요금제를 선택해 주세요.';
      else if (!candidates.length) status.textContent = '같은 조건에서 비교할 수 있는 다른 요금제가 없어요.';
    }

    function resultCard(tag, planName, quote) {
      const card = el('article', '', 'min-width:0;padding:10px;border:1px solid #d4e2e5;border-radius:10px');
      card.className = 's26-plan-compare-card';
      card.append(el('small',tag),el('h4',planName,'margin:4px 0'));
      const monthly = quote?.known ? amount(quote.monthly) : null;
      card.append(el('strong','예상 월 납부액: ' + won(monthly)));
      const device = quote?.known ? amount(quote.inst?.monthly) : null;
      const service = quote?.known ? amount(quote.service) : null;
      if (monthly !== null && device !== null && service !== null) card.append(el('p','월 단말금 ' + won(device) + ' · 월 통신요금 ' + won(service)));
      return {card,monthly};
    }

    choice.addEventListener('change', () => {
      generation++;
      results.replaceChildren();
      status.textContent = '';
      action.disabled = !choice.value;
    });
    action.addEventListener('click', async () => {
      const state = read();
      if (!state || !state.plan_id) return;
      const nextId = choice.value;
      const alternative = options(state.plan_id).find(o => o.value === nextId);
      if (!alternative) return;
      const fetchQuote = window.WoongbiQuoteApi?.fetchQuote;
      if (typeof fetchQuote !== 'function') {
        status.textContent = '견적을 아직 불러올 수 없어요. 잠시 후 다시 비교해 주세요.';
        return;
      }
      const snapshot = key(state);
      const call = ++generation;
      const nextLabel = alternative.textContent.trim();
      const input = {device_id:state.device_id,join_type:state.join_type,method:state.method,months:state.months,welfare_type:state.welfare_type};
      action.disabled = true;
      results.replaceChildren();
      status.textContent = '두 요금제를 같은 조건으로 계산하고 있어요.';
      const query = id => Promise.resolve().then(() => fetchQuote({...input,plan_id:id}));
      const [current, next] = await Promise.allSettled([query(state.plan_id),query(nextId)]);
      if (!root.isConnected || call !== generation || key(read()) !== snapshot || choice.value !== nextId || !options(state.plan_id).some(o => o.value === nextId)) return;
      action.disabled = false;
      const checked = response => response.status === 'fulfilled' && (!response.value?.method || response.value.method === state.method) ? response.value : null;
      const base = resultCard('현재 요금제',state.current,checked(current));
      const alt = resultCard('비교 요금제',nextLabel,checked(next));
      results.append(base.card,alt.card);
      if (base.monthly === null || alt.monthly === null) {
        status.textContent = '금액이 확인되지 않은 조건이 있어 차액은 표시하지 않았어요. 다시 비교하거나 상담에서 확인해 주세요.';
      } else if (base.monthly === alt.monthly) {
        status.textContent = '두 요금제의 예상 월 납부액이 같아요.';
      } else {
        status.textContent = (base.monthly < alt.monthly ? '현재 요금제' : '비교 요금제') + '의 예상 월 납부액이 ' + won(Math.abs(base.monthly-alt.monthly)) + ' 더 적어요.';
      }
    });

    fields.forEach(id => $(id)?.addEventListener('change',refresh));
    $('device-search')?.addEventListener('input',refresh);
    const observer = new MutationObserver(refresh);
    [sourcePlan,sourceModel].forEach(node => observer.observe(node,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','hidden']}));
    const currentTotal = $('monthly-total');
    if (currentTotal) observer.observe(currentTotal,{childList:true,subtree:true,characterData:true});
    for (const event of ['woongbi:quote-ready','woongbi:quote-unavailable','woongbi:quote-api-loaded']) window.addEventListener(event,refresh);
    // Discount comparison buttons update the original selector without firing change.
    document.addEventListener('click', event => {
      if (event.target.closest('#mobile-compare .compare-card')) queueMicrotask(refresh);
    });
    refresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
