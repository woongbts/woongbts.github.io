(() => {
  'use strict';
  const TELECOM_CHAT = 'https://pf.kakao.com/_nWwNT/chat';
  const RENTAL_CHAT = 'https://pf.kakao.com/_xbrVrxb';
  const sheetCss = `
    dialog.quote-handoff{box-sizing:border-box;width:min(680px,calc(100vw - 24px));max-height:calc(100dvh - 28px);overflow:auto;border:0;border-radius:16px;background:#fff;color:#163b49;padding:clamp(12px,4vw,24px);font:inherit}
    dialog.quote-handoff::backdrop{background:#092733a6} .quote-handoff h2{margin:0 0 8px;font-size:clamp(20px,5vw,25px);line-height:1.3}
    .quote-handoff .quote-sheet-help{margin:0 0 12px;font-size:15px;line-height:1.5}
    .quote-handoff .quote-sheet-paper{background:#f7fbfa;border:1px solid #c8dfda;border-radius:12px;padding:12px;margin:0 0 12px}
    .quote-handoff .quote-sheet-paper pre{margin:0;font:inherit;font-size:clamp(14px,4vw,16px);line-height:1.55;color:#163b49;white-space:pre-wrap;overflow-wrap:anywhere}
    .quote-handoff .quote-handoff-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}
    .quote-handoff .quote-handoff-actions :is(a,button){box-sizing:border-box;display:flex;align-items:center;justify-content:center;text-align:center;border:1px solid #0e675e;border-radius:10px;padding:8px;min-height:44px;background:#f0f8f6;color:#0e5c53;text-decoration:none;font:inherit;font-size:15px;font-weight:800;cursor:pointer}
    .quote-handoff .quote-handoff-actions [data-copy]{background:#0e675e;color:white}
    .quote-handoff .quote-handoff-actions a{grid-column:1/-1}
    .quote-handoff .quote-handoff-actions [hidden]{display:none!important}
    .quote-handoff :focus-visible{outline:3px solid #16857c;outline-offset:2px}
    .quote-handoff .quote-manual-copy>summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:700}
    .quote-handoff .quote-manual-copy textarea{box-sizing:border-box;display:block;width:100%;min-height:180px;font:inherit;font-size:16px;line-height:1.6;padding:10px;resize:vertical}
    .quote-handoff [role="status"]{margin:8px 0;font-size:14px;line-height:1.45}
    .quote-handoff .quote-handoff-phone{font-size:14px;line-height:1.5}
    .quote-handoff .quote-handoff-phone span{display:block}
    @media print {
      body:is(.quote-sheet-printing,:has(>dialog.quote-handoff[open])){margin:0!important;background:white!important;overflow:visible!important;height:auto!important}
      body:is(.quote-sheet-printing,:has(>dialog.quote-handoff[open]))>*:not(dialog.quote-handoff[open]){display:none!important}
      body:is(.quote-sheet-printing,:has(>dialog.quote-handoff[open])) dialog.quote-handoff[open]{display:block!important;position:static!important;inset:auto!important;width:auto!important;max-width:none!important;height:auto!important;max-height:none!important;margin:0!important;padding:0!important;overflow:visible!important;border:0!important;border-radius:0!important;box-shadow:none!important;color:black!important}
      body:is(.quote-sheet-printing,:has(>dialog.quote-handoff[open])) dialog.quote-handoff::backdrop{display:none!important}
      body:is(.quote-sheet-printing,:has(>dialog.quote-handoff[open])) dialog.quote-handoff>:not(.quote-sheet-paper):not(h2){display:none!important}
      body:is(.quote-sheet-printing,:has(>dialog.quote-handoff[open])) .quote-sheet-paper{padding:8mm!important;background:white!important;border:1px solid #bbb!important;border-radius:0!important}
      body:is(.quote-sheet-printing,:has(>dialog.quote-handoff[open])) .quote-sheet-paper pre{color:black!important;font-size:11pt!important;line-height:1.35!important;white-space:pre-wrap!important;overflow-wrap:anywhere!important}
    }
  `;
  function show(text, options = {}, preview = false) {
    if (typeof text !== 'string' || !text.trim()) return false;
    document.getElementById('quote-handoff')?.close();
    const previous = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.id = 'quote-handoff';
    dialog.className = 'quote-handoff';
    dialog.setAttribute('aria-labelledby', 'quote-handoff-title');
    const rental = options.kind === 'rental';
    const title = rental ? '웅비렌탈 한눈견적' : '웅비통신 한눈견적';
    dialog.innerHTML = '<h2 id="quote-handoff-title"></h2><p class="quote-sheet-help">선택 조건을 먼저 확인한 뒤 복사하거나 공유하세요. 카카오톡 상담창을 열어도 내용이 자동 전송되지는 않습니다.</p><article class="quote-sheet-paper" aria-label="공유할 견적서"><pre></pre></article><p role="status" aria-live="polite"></p><div class="quote-handoff-actions"><button type="button" data-copy>견적 복사</button><button type="button" data-share>다른 앱으로 공유</button><button type="button" data-print>인쇄 · PDF 저장</button><button type="button" data-close>닫기</button><a data-kakao target="_blank" rel="noopener noreferrer">카카오톡 상담 열기</a></div><details class="quote-manual-copy"><summary>직접 복사할 텍스트</summary><label for="quote-handoff-text">견적 내용</label><textarea id="quote-handoff-text" readonly></textarea></details><p class="quote-handoff-phone"><a href="tel:0513437677">전화 상담 · 051-343-7677</a><span data-phone-guide></span></p>';
    dialog.querySelector('h2').textContent = title;
    const style = document.createElement('style');
    style.textContent = sheetCss;
    document.body.append(dialog);
    dialog.append(style);
    const area = dialog.querySelector('textarea');
    const status = dialog.querySelector('[role="status"]');
    area.value = text;
    dialog.querySelector('.quote-sheet-paper pre').textContent = text;
    dialog.querySelector('[data-kakao]').href = rental ? RENTAL_CHAT : TELECOM_CHAT;
    const quoteNumber = String(text).match(/^견적번호:\s*(.+)$/m)?.[1]?.trim();
    dialog.querySelector('[data-phone-guide]').textContent = quoteNumber
      ? `전화하실 때 선택한 조건과 견적번호 ${quoteNumber}를 함께 말씀해 주세요.`
      : '전화하실 때 선택한 상품과 요금 조건을 말씀해 주세요.';
    function notifyShared() {
      try { options.onShare?.(); } catch {}
    }
    async function copy() {
      try {
        if (!navigator.clipboard?.writeText) throw Error('unavailable');
        await navigator.clipboard.writeText(text);
        if (dialog.open) status.textContent = '견적을 복사했습니다. 원하는 채팅창에 붙여넣어 주세요.';
        notifyShared();
      } catch {
        if (dialog.open) {
          status.textContent = '자동 복사가 되지 않았습니다. 아래 선택된 견적을 길게 누르거나 Ctrl+C로 직접 복사해 주세요.';
          dialog.querySelector('.quote-manual-copy').open = true;
          area.focus(); area.select();
        }
      }
    }
    async function share() {
      if (typeof navigator.share !== 'function') return copy();
      try {
        // The URL is already present in the preview and copied/printed text.
        // Native share exposes a separate URL field without duplicating that line.
        const publicUrl = options.url;
        const body = publicUrl ? text.split('\n').filter(line => !line.endsWith(publicUrl)).join('\n') : text;
        await navigator.share({title, text: body, ...(publicUrl ? {url: publicUrl} : {})});
        if (dialog.open) status.textContent = '견적 공유창을 열었습니다.';
        notifyShared();
      } catch (error) {
        if (error?.name === 'AbortError') {
          if (dialog.open) status.textContent = '공유를 취소했어요.';
          return;
        }
        if (dialog.open) await copy();
      }
    }
    dialog.querySelector('[data-copy]').addEventListener('click', () => { void copy(); });
    const shareButton = dialog.querySelector('[data-share]');
    shareButton.hidden = !preview;
    shareButton.addEventListener('click', () => { void share(); });
    const printButton = dialog.querySelector('[data-print]');
    printButton.hidden = !preview || typeof window.print !== 'function';
    printButton.addEventListener('click', () => {
      document.body.classList.add('quote-sheet-printing');
      try { window.print(); }
      finally { document.body.classList.remove('quote-sheet-printing'); }
    });
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      document.body.classList.remove('quote-sheet-printing');
      dialog.remove();
      if (previous?.isConnected) previous.focus();
    }, {once:true});
    dialog.showModal();
    // Existing consultation path still copies the chosen quote on open.
    // Public-share preview never copies or transmits until an explicit next click.
    if (!preview) void copy();
    return true;
  }
  window.WoongbiQuoteHandoff = {
    open(text) { return show(text); },
    preview(text, options) { return show(text, options, true); }
  };

  if (typeof location !== 'undefined' && /\/rates\.html$/.test(location.pathname)) {
    const recommendBridge = document.createElement('script');
    recommendBridge.src = '/assets/recommend-api-bridge.min.js?v=20261001-2';
    recommendBridge.async = false;
    document.head.appendChild(recommendBridge);
  }
})();
