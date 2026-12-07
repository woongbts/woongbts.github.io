(() => {
  'use strict';
  const cards = [...document.querySelectorAll('#wb-yearend-picks [data-yearend-device]')];
  if (!cards.length) return;
  const engine = window.WoongbiRecommendationV2;
  function show(card, url, quote) {
    if (!['contract', 'support'].includes(quote?.method) || !Number.isFinite(quote.monthly) || quote.monthly <= 0) return false;
    url.searchParams.set('m', quote.method);
    card.href = url.pathname + url.search;
    card.querySelector('[data-yearend-price]').textContent = '예상 월 ' + Math.round(quote.monthly).toLocaleString('ko-KR') + '원';
    const discount = card.querySelector('[data-yearend-discount]');
    discount.textContent = quote.method === 'support' ? '공시지원금 기준' : '선택약정 25% 기준';
    discount.hidden = false;
    return true;
  }
  async function fill(card) {
    const url = new URL(card.href), p = url.searchParams;
    const row = engine?.recommend(card.dataset.yearendCategory).find(item => item.d?.id === card.dataset.yearendDevice);
    if (row && !row.quoteUnavailable && row.p?.id === p.get('p') && row.d?.carrier === p.get('c') && row.join === p.get('j') && show(card, url, row.best)) return;
    // A recommendation in another category must not block these two quote cards.
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 12000);
      try {
        const response = await fetch('https://woongbi-quote-api.woongbts.workers.dev/quote/mobile', {
          method:'POST', headers:{'Content-Type':'application/json'}, signal:ctl.signal,
          body:JSON.stringify({device_id:p.get('d'), plan_id:p.get('p'), join_type:p.get('j'), method:'contract', months:24, welfare_type:'none'})
        });
        if (!response.ok) continue;
        const data = await response.json(), q = data.quote;
        if (data.ok && q?.known && q.planFee === 33000 && q.contractDiscount === 8250 && show(card, url, {method:'contract', monthly:q.monthly})) return;
      } catch {
        // Keep the prefilled calculator link without showing an unverified amount.
      } finally {
        clearTimeout(timer);
      }
    }
  }
  Promise.resolve(engine?.ready).catch(() => {}).then(() => Promise.allSettled(cards.map(fill)));
})();
