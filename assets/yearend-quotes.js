(() => {
  'use strict';
  const engine = window.WoongbiRecommendationV2;
  if (!engine?.ready) return;
  engine.ready.then(() => {
    for (const card of document.querySelectorAll('#wb-yearend-picks [data-yearend-device]')) {
      const row = engine.recommend(card.dataset.yearendCategory).find(item => item.d?.id === card.dataset.yearendDevice);
      if (!row || row.quoteUnavailable || !['contract', 'support'].includes(row.best?.method)) continue;
      const url = new URL(card.href);
      if (url.searchParams.get('p') !== row.p?.id || url.searchParams.get('c') !== row.d?.carrier || url.searchParams.get('j') !== row.join) continue;
      const amount = row.best.monthly;
      if (!Number.isFinite(amount) || amount <= 0) continue;
      url.searchParams.set('m', row.best.method);
      card.href = url.pathname + url.search;
      card.querySelector('[data-yearend-price]').textContent = '예상 월 ' + Math.round(amount).toLocaleString('ko-KR') + '원';
      const discount = card.querySelector('[data-yearend-discount]');
      discount.textContent = row.best.method === 'support' ? '공시지원금 기준' : '선택약정 25% 기준';
      discount.hidden = false;
    }
  }).catch(() => {
    // The prefilled calculator links still work if homepage estimates are unavailable.
  });
})();
