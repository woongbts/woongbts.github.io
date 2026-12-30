(() => {
  'use strict';

  const SOURCE = 'family-purpose-share';
  const carriers = new Set(['SKT', 'KT', 'LGU+']);
  const joins = new Set(['기기변경', '번호이동', '신규가입']);
  const methods = {support: '공시지원금', contract: '선택약정'};
  const noWelfare = '복지할인 정보는 링크에 포함하지 않았어요.';
  const validId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_.-]{0,79}$/i.test(value);
  const hasMethod = method => Object.prototype.hasOwnProperty.call(methods, method);

  function readCard(card) {
    if (card.classList.contains('kids-sale-card')) return null;
    const [carrier, join] = (card.querySelector('.purpose-card-top > span')?.textContent || '').split('·').map(part => part.trim());
    const {deviceId, planId, selectedMethod: method} = card.dataset;
    if (!carriers.has(carrier) || !joins.has(join) || !hasMethod(method) || !validId(deviceId) || !validId(planId)) return null;
    const url = new URL('/rates.html', location.origin);
    url.search = new URLSearchParams({tab: 'mobile', mode: 'direct', src: SOURCE, c: carrier, j: join, d: deviceId, p: planId, m: method, mo: '24'}).toString();
    const model = card.querySelector(':scope > strong')?.textContent?.trim() || '휴대폰';
    const plan = (card.querySelector(':scope > em')?.textContent || '').split('·')[0].trim();
    return {url: url.href, model, plan, carrier, join, method};
  }

  function addShareControls(root) {
    const initialized = new WeakMap();
    // Preserve a manually revealed link only for exactly the same quote if
    // the recommendation renderer replaces its card while prices load.
    const manualFallbacks = new Set();
    let scheduled = false;
    let counter = 0;
    function decorate() {
      scheduled = false;
      root.querySelectorAll('.purpose-card').forEach(card => {
        const selected = readCard(card);
        let state = initialized.get(card);
        if (!state && selected) {
          const row = document.createElement('div');
          row.className = 'purpose-card-actions purpose-family-share';
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = '가족에게 공유';
          const status = document.createElement('p');
          status.setAttribute('role', 'status');
          status.style.gridColumn = '1 / -1';
          status.hidden = true;

          const fallback = document.createElement('div');
          fallback.className = 'purpose-family-copy';
          fallback.hidden = true;
          fallback.style.gridColumn = '1 / -1';
          const input = document.createElement('input');
          input.id = 'purpose-family-url-' + (++counter);
          input.type = 'url';
          input.readOnly = true;
          input.style.width = '100%';
          input.style.fontSize = '16px';
          const label = document.createElement('label');
          label.htmlFor = input.id;
          label.textContent = '가족에게 보낼 링크';
          fallback.append(label, input);
          row.append(button, status, fallback);
          card.append(row);
          state = {row, button, status, fallback, input, url: '', attempt: 0};
          initialized.set(card, state);

          button.addEventListener('click', async () => {
            const quote = readCard(card);
            if (!quote) return;
            const attempt = ++state.attempt;
            manualFallbacks.delete(quote.url);
            state.fallback.hidden = true;
            state.input.value = '';
            state.status.hidden = true;
            state.status.textContent = '';
            const stillCurrent = () => card.isConnected && state.attempt === attempt && readCard(card)?.url === quote.url;
            const conditions = [quote.model, quote.carrier, quote.join, quote.plan, methods[quote.method]].filter(Boolean).join(' · ');
            const payload = {
              title: '웅비통신 휴대폰 조건 공유',
              text: conditions + '\n링크를 열면 최신 금액을 다시 계산해요. ' + noWelfare,
              url: quote.url
            };
            const message = text => { state.status.hidden = false; state.status.textContent = text; };
            if (typeof navigator.share === 'function') {
              try {
                await navigator.share(payload);
                return;
              } catch (error) {
                if (error?.name === 'AbortError' || !stillCurrent()) return;
              }
            }
            try {
              await navigator.clipboard.writeText(quote.url);
              if (stillCurrent()) message('링크를 복사했어요. 가족에게 붙여 넣어 보내세요. ' + noWelfare);
            } catch {
              if (!stillCurrent()) return;
              manualFallbacks.add(quote.url);
              state.input.value = quote.url;
              state.fallback.hidden = false;
              message('자동 복사가 되지 않았어요. 아래 링크를 직접 복사해 주세요. ' + noWelfare);
              state.input.focus();
              state.input.select();
            }
          });
        }
        if (!state) return;
        state.row.hidden = !selected;
        state.button.hidden = !selected;
        if (state.url !== (selected?.url || '')) {
          if (state.url) manualFallbacks.delete(state.url);
          state.url = selected?.url || '';
          state.attempt += 1;
          state.fallback.hidden = true;
          state.input.value = '';
          state.status.hidden = true;
          state.status.textContent = '';
          state.button.setAttribute('aria-label', selected ? selected.model + ' 가족에게 공유' : '가족에게 공유');
          if (selected && manualFallbacks.has(selected.url)) {
            state.input.value = selected.url;
            state.fallback.hidden = false;
            state.status.hidden = false;
            state.status.textContent = '자동 복사가 되지 않았어요. 아래 링크를 직접 복사해 주세요. ' + noWelfare;
          }
        }
      });
    }
    function queue() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(decorate);
    }
    // A customer's deliberate filter change must not carry a previous link.
    const section = document.getElementById('purpose-recommend');
    const clearManual = () => {
      manualFallbacks.clear();
      root.querySelectorAll('.purpose-card').forEach(card => {
        const state = initialized.get(card);
        if (!state) return;
        state.attempt += 1;
        state.fallback.hidden = true;
        state.input.value = '';
        state.status.hidden = true;
        state.status.textContent = '';
      });
    };
    section?.addEventListener('change', event => {
      if (event.target.matches('#purpose-carrier,#purpose-join,#purpose-pension')) clearManual();
    }, true);
    section?.addEventListener('click', event => {
      if (event.target.closest('[data-purpose-category],[data-senior-type]')) clearManual();
    }, true);
    new MutationObserver(queue).observe(root, {childList: true, subtree: true, attributes: true, attributeFilter: ['data-device-id', 'data-plan-id', 'data-selected-method']});
    decorate();
  }

  function showRecipientNotice() {
    const params = new URLSearchParams(location.search);
    if (params.get('src') !== SOURCE) return;
    const result = document.getElementById('mobile-result');
    if (!result) return;
    const notice = document.createElement('p');
    notice.className = 'quote-condition-note';
    notice.setAttribute('role', 'status');
    const model = params.get('d'), plan = params.get('p'), carrier = params.get('c'), join = params.get('j'), method = params.get('m');
    const say = (text) => { notice.textContent = text + ' ' + noWelfare; };
    result.prepend(notice);
    if (!validId(model) || !validId(plan) || !carriers.has(carrier) || !joins.has(join) || !hasMethod(method) || params.get('mo') !== '24') {
      say('공유 링크의 조건을 확인하지 못했어요. 원하시는 기종과 요금제를 직접 선택해 주세요.');
      return;
    }
    say('가족이 보낸 조건을 불러와 최신 금액을 확인하고 있어요.');
    let restored = false;
    const matches = state => state?.device_id === model && state?.plan_id === plan && state?.join_type === join && state?.method === method && Number(state?.months) === 24 && document.getElementById('carrier')?.value === carrier;
    window.addEventListener('woongbi:quote-ready', event => {
      if (!matches(event.detail?.state)) return;
      restored = true;
      say(event.detail?.current?.known ? '가족이 보낸 조건으로 최신 예상 금액을 다시 계산했어요.' : '가족이 보낸 조건은 불러왔어요. 이 조건의 최종 금액은 매장에서 확인해 주세요.');
    });
    window.addEventListener('woongbi:quote-unavailable', event => {
      if (!matches(event.detail?.state)) return;
      restored = true;
      say('가족이 보낸 조건은 불러왔어요. 최신 금액은 다시 계산하거나 매장에 확인해 주세요.');
    });
    setTimeout(() => {
      if (!restored) say('공유된 기종·요금제·할인방식을 모두 불러오지 못했어요. 현재 선택 조건을 확인해 주세요.');
    }, 10000);
  }

  function init() {
    const results = document.getElementById('purpose-results');
    if (results) addShareControls(results);
    showRecipientNotice();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
