#!/usr/bin/env python3
"""Shared rental taxonomy and site-wide category navigation.

Single source of truth for the category slug map used by the product route and
category page generators, plus the footer navigation that links every rental hub
(14 item categories + food waste disposer + affiliate cards + 2 local landings)
as a static <a> element on every rental page.
"""
from __future__ import annotations

# products.json category -> public hub slug
CATEGORY_SLUGS = {
    "정수기": "water-purifier",
    "공기청정기": "air-purifier",
    "비데·연수기": "bidet",
    "매트리스·프레임": "mattress",
    "안마의자": "massage-chair",
    "세탁·건조·의류관리": "laundry",
    "냉장고·김치냉장고": "refrigerator",
    "TV·디지털": "tv-digital",
    "에어컨·청소기": "aircon-cleaner",
    "주방가전": "kitchen-appliance",
    "생활가전": "home-appliance",
    "건강·뷰티": "health-beauty",
    "가구·침대": "furniture-bed",
    "레저·자동차": "leisure-auto",
}

# Short labels for breadcrumbs (kept separate from the long hub titles).
CATEGORY_SHORT_LABELS = {
    "정수기": "정수기",
    "공기청정기": "공기청정기",
    "비데·연수기": "비데·연수기",
    "매트리스·프레임": "매트리스",
    "안마의자": "안마의자",
    "세탁·건조·의류관리": "세탁·건조기",
    "냉장고·김치냉장고": "냉장고",
    "TV·디지털": "TV·디지털",
    "에어컨·청소기": "에어컨·청소기",
    "주방가전": "주방가전",
    "생활가전": "생활가전",
    "건강·뷰티": "건강·뷰티",
    "가구·침대": "가구·침대",
    "레저·자동차": "레저·자동차",
}

# Every rental hub that must receive a static inbound link on every rental page.
# (slug, link label) — order matches the category order used on the rental hub.
NAV_ITEMS = [
    ("water-purifier", "정수기 렌탈"),
    ("air-purifier", "공기청정기 렌탈"),
    ("bidet", "비데·연수기 렌탈"),
    ("mattress", "매트리스 렌탈"),
    ("massage-chair", "안마의자 렌탈"),
    ("laundry", "세탁·건조기 렌탈"),
    ("refrigerator", "냉장고 렌탈"),
    ("kitchen-appliance", "주방가전 렌탈"),
    ("home-appliance", "생활가전 렌탈"),
    ("aircon-cleaner", "에어컨·청소기 렌탈"),
    ("tv-digital", "TV·디지털 렌탈"),
    ("health-beauty", "건강·뷰티 렌탈"),
    ("furniture-bed", "가구·침대 렌탈"),
    ("leisure-auto", "레저·자동차 렌탈"),
    ("food-waste-disposer", "음식물처리기 렌탈"),
    ("cards", "제휴카드 할인"),
    ("deokcheon", "덕천 렌탈"),
    ("hwamyeong", "화명동 렌탈"),
]


def category_slug(category: str) -> str:
    return CATEGORY_SLUGS.get(str(category or ""), "")


def category_short_label(category: str) -> str:
    return CATEGORY_SHORT_LABELS.get(str(category or ""), str(category or ""))


def category_nav_html() -> str:
    """Static footer navigation covering all 18 rental hubs."""
    links = "\n".join(
        f'        <li><a href="/rental/{slug}/">{label}</a></li>'
        for slug, label in NAV_ITEMS
    )
    return (
        '<nav class="rental-category-nav" aria-label="렌탈 품목별 안내">\n'
        '  <div class="rental-category-nav-inner">\n'
        '    <p class="rental-category-nav-title">품목별 렌탈 안내</p>\n'
        '    <ul>\n'
        f"{links}\n"
        '    </ul>\n'
        '  </div>\n'
        '</nav>'
    )


if __name__ == "__main__":
    print(category_nav_html())
