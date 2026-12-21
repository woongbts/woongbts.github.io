/* Naver Booking visit-reservation link for rate-plan cards (웅비통신 덕천만덕점). */
(() => {
  'use strict';
  const BIZ = 'https://booking.naver.com/booking/6/bizes/281910';
  // 2026-12-21: 네이버 예약에는 선불폰 전용 상품이 없어
  // 알뜰폰(+선불폰) 상담 예약(items/3498000)으로 후불·선불 요금제 카드를 함께 연결합니다.
  const ITEMS = Object.freeze({
    postpaid: BIZ + '/items/3498000',
    prepaid: BIZ + '/items/3498000'
  });
  const LABEL = '상담신청 또는 방문예약';
  window.WoongbiNaverBooking = Object.freeze({
    label: LABEL,
    href(category) {
      return Object.prototype.hasOwnProperty.call(ITEMS, category) ? ITEMS[category] : ITEMS.postpaid;
    }
  });
})();
