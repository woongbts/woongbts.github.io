// Only copy the user's existing receipt details, on an explicit click.
// Nothing from the receipt is sent to another service or stored by this helper.
export function mountReceiptCopy(anchor, receiptNumber) {
  if (!anchor?.isConnected) return;
  anchor.parentElement.querySelector('[data-receipt-copy]')?.remove();
  const number = String(receiptNumber || '').trim();
  const href = anchor.hidden ? '' : anchor.getAttribute('href') || '';
  let privateUrl = '';
  if (href) {
    const url = new URL(href, location.origin);
    if (url.origin === location.origin && url.pathname === '/application-status.html' && url.searchParams.get('t')) privateUrl = url.href;
  }
  if (!number && !privateUrl) return;

  if (!document.getElementById('wb-receipt-copy-style')) {
    const style = document.createElement('link');
    style.id = 'wb-receipt-copy-style';
    style.rel = 'stylesheet';
    style.href = '/assets/receipt-copy.css?v=20261207-1';
    document.head.append(style);
  }

  const section = document.createElement('div');
  section.dataset.receiptCopy = '';
  section.className = 'wb-receipt-copy';
  const actions = document.createElement('div');
  actions.className = 'wb-receipt-copy-actions';
  const status = document.createElement('p');
  status.setAttribute('role','status');
  const field = document.createElement('textarea');
  field.hidden = true;
  field.readOnly = true;
  field.rows = 2;

  function add(label, done, value) {
    if (!value) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
      field.hidden = true;
      field.value = '';
      try {
        if (!navigator.clipboard?.writeText) throw Error('clipboard unavailable');
        await navigator.clipboard.writeText(value);
        status.textContent = done;
      } catch {
        status.textContent = '자동 복사가 되지 않았어요. 아래 내용을 직접 복사해 주세요.';
        field.value = value;
        field.setAttribute('aria-label', label === '신청번호 복사' ? '복사할 신청번호' : '복사할 개인 조회 링크');
        field.hidden = false;
        field.focus({preventScroll:true});
        field.select();
      }
    });
    actions.append(button);
  }
  add('신청번호 복사','신청번호를 복사했어요.',number);
  add('내 조회 링크 복사','조회 링크를 복사했어요. 나중에 열 수 있게 본인만 보관해 주세요.',privateUrl);
  section.append(actions);
  if (privateUrl) {
    const note = document.createElement('small');
    note.textContent = '화면을 닫기 전에 조회 링크를 복사해 본인만 보관해 주세요.';
    section.append(note);
  }
  section.append(status,field);
  anchor.after(section);
}
