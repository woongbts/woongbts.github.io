#!/usr/bin/env python3
"""Generate clean, crawlable rental product routes for GitHub Pages.

Source of truth stays in rental/product.html + rental/data/products.json.
Generated pages live at /rental/product/<id>/ and are not edited by hand.

Index policy (2026-12):
* A page whose shortDescription is still the clover-import placeholder gets
  ``noindex,follow`` and is dropped from the sitemap. As soon as real specs or a
  unique description are imported the same page becomes indexable again — the
  condition is evaluated from the product data, never from a hard-coded list.
* Every page carries a static breadcrumb (홈 › 렌탈 › 품목 › 모델), 8 same-category
  product links and the site-wide 18-hub footer navigation so no indexable
  product is an orphan page.
"""
from __future__ import annotations

import html
import json
import re
import shutil
from pathlib import Path
from urllib.parse import quote

from rental_taxonomy import (
    CATEGORY_SLUGS,
    category_nav_html,
    category_short_label,
)

ROOT = Path(__file__).resolve().parents[1]
RENTAL = ROOT / "rental"
PRODUCTS = RENTAL / "data/products.json"
TEMPLATE = RENTAL / "product.html"
OUT = RENTAL / "product"

# clover-import entries that were never enriched with specs keep this exact sentence.
PLACEHOLDER_DESCRIPTION = "공개된 최저 월 렌탈료를 먼저 확인해 보세요"
RELATED_LIMIT = 8


def is_placeholder(product: dict) -> bool:
    """True while the product page has no unique spec/description of its own."""
    description = str(product.get("shortDescription") or "").strip()
    if not description:
        return True
    return PLACEHOLDER_DESCRIPTION in description


def robots_content(product: dict) -> str:
    return "noindex,follow" if is_placeholder(product) else "index,follow,max-image-preview:large"


def brand_label(value: str) -> str:
    return {
        "COWAY": "코웨이",
        "CUCKOO": "쿠쿠",
        "LG퓨리케어": "LG 퓨리케어",
    }.get(value, value or "")


def sellable(option: dict) -> bool:
    text = " ".join(str(option.get(k) or "") for k in ("managementLabel", "sourceOption", "care"))
    try:
        float(option.get("monthly"))
    except (TypeError, ValueError):
        return False
    return not re.search(r"(?:^|\s)단종/", text)


def metrics(product: dict):
    options = [o for o in product.get("options", []) if sellable(o)]
    monthly = [int(o["monthly"]) for o in options if o.get("monthly") is not None]
    gifts = []
    for o in options:
        try:
            gifts.append((int(o.get("gift")) // 1000) * 1000)
        except (TypeError, ValueError):
            pass
    return (
        min(monthly) if monthly else None,
        max(monthly) if monthly else None,
        max(gifts) if gifts else None,
        len(options),
    )


def related_products(product: dict, siblings: list, limit: int = RELATED_LIMIT) -> list:
    """Same-category products, price-nearest first, indexable pages preferred."""
    current, *_ = metrics(product)
    base = current if current is not None else 999_999_999

    def sort_key(item: dict):
        price, *_ = metrics(item)
        gap = abs((price if price is not None else 999_999_999) - base)
        return (
            1 if is_placeholder(item) else 0,
            gap,
            str(item.get("name") or ""),
            str(item.get("id") or ""),
        )

    others = [p for p in siblings if str(p.get("id")) != str(product.get("id"))]
    return sorted(others, key=sort_key)[:limit]


def related_list_html(items: list) -> str:
    rows = []
    for item in items:
        pid = quote(str(item.get("id") or ""), safe="-_")
        minimum, *_ = metrics(item)
        price = f"월 {minimum:,}원부터" if minimum is not None else "월요금 상담 확인"
        subtitle = " ".join(
            x for x in (brand_label(str(item.get("brand") or "")), str(item.get("model") or "")) if x.strip()
        )
        rows.append(
            f'<li><a href="product/{pid}/"><strong>{html.escape(str(item.get("name") or "상품"))}</strong>'
            f'<span>{html.escape(subtitle)}</span><em>{price}</em></a></li>'
        )
    return "\n".join(rows)


def breadcrumb_html(product: dict) -> str:
    category = str(product.get("category") or "")
    slug = CATEGORY_SLUGS.get(category, "")
    model = str(product.get("model") or "")
    name = str(product.get("name") or "상품")
    parts = ['<div class="wrap breadcrumb" id="product-breadcrumb">',
             '<a href="/">홈</a>',
             '<span aria-hidden="true">›</span>',
             '<a href="./">렌탈</a>']
    if slug:
        parts.append('<span aria-hidden="true">›</span>')
        parts.append(f'<a href="{slug}/">{html.escape(category_short_label(category))}</a>')
    parts.append('<span aria-hidden="true">›</span>')
    parts.append(f'<b id="breadcrumb-model">{html.escape(model or name)}</b></div>')
    return "".join(parts)


def breadcrumb_jsonld(product: dict) -> str:
    category = str(product.get("category") or "")
    slug = CATEGORY_SLUGS.get(category, "")
    items = [
        ("홈", "https://woongbts.kr/"),
        ("렌탈", "https://woongbts.kr/rental/"),
    ]
    if slug:
        items.append((category_short_label(category), f"https://woongbts.kr/rental/{slug}/"))
    items.append((str(product.get("model") or product.get("name") or "상품"), ""))
    elements = []
    for position, (label, url) in enumerate(items, start=1):
        element = {"@type": "ListItem", "position": position, "name": label}
        if url:
            element["item"] = url
        elements.append(element)
    return json.dumps(
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": elements},
        ensure_ascii=False,
        separators=(",", ":"),
    )


def indented(text: str, prefix: str) -> str:
    return "\n".join(prefix + line if line.strip() else line for line in text.splitlines())


def replace_meta(source: str, product: dict, siblings: list) -> str:
    pid = str(product.get("id") or "")
    brand = brand_label(str(product.get("brand") or ""))
    name = str(product.get("name") or "상품")
    model = str(product.get("model") or "")
    category = str(product.get("category") or "")
    minimum, maximum_monthly, maximum_gift, offer_count = metrics(product)
    canonical = f"https://woongbts.kr/rental/product/{quote(pid, safe='-_')}/"
    title = f"{brand} {name} 렌탈 | 웅비렌탈".strip()
    desc_parts = [f"모델 {model}" if model else ""]
    if minimum is not None:
        desc_parts.append(f"월 {minimum:,}원부터")
    if maximum_gift is not None:
        desc_parts.append(f"고객사은품 최대 {maximum_gift:,}원")
    desc_parts.append("최종 접수 전 최신 조건 확인")
    desc = " · ".join(x for x in desc_parts if x)

    image = str(product.get("image") or "").strip()
    if image.startswith("assets/"):
        image = "https://woongbts.kr/rental/" + image
    elif not image:
        image = "https://woongbts.kr/rental/assets/woongbi-rental-icon-180.png"

    # A rental page sells a rental service with monthly terms, not a one-off product purchase.
    # Describing it as schema.org/Service keeps the honest price data (no invented reviews or
    # ratings) and stops Google's Product-snippet report from asking for review/aggregateRating
    # fields a rental shop has no real reviews for.
    jsonld = {
        "@context": "https://schema.org",
        "@type": "Service",
        "@id": canonical + "#rental-service",
        "name": f"{brand} {name} 렌탈".strip(),
        "serviceType": "가전 렌탈",
        "category": category or None,
        "brand": {"@type": "Brand", "name": brand or "웅비렌탈"},
        "model": model or None,
        "sku": pid,
        "description": desc,
        "url": canonical,
        "image": [image] if image else None,
        "provider": {
            "@type": "LocalBusiness",
            "@id": "https://woongbts.kr/#store",
            "name": "웅비통신 덕천만덕점",
            "url": "https://woongbts.kr/",
            "telephone": "+82-51-343-7677",
            "address": {
                "@type": "PostalAddress",
                "streetAddress": "만덕대로178번길 17",
                "addressLocality": "북구",
                "addressRegion": "부산광역시",
                "addressCountry": "KR",
            },
        },
        "areaServed": [
            {"@type": "Place", "name": "만덕동, 부산 북구"},
            {"@type": "Place", "name": "덕천동, 부산 북구"},
            {"@type": "Place", "name": "화명동, 부산 북구"},
        ],
        "offers": {
            "@type": "AggregateOffer",
            "priceCurrency": "KRW",
            "lowPrice": minimum,
            "highPrice": maximum_monthly if maximum_monthly is not None else minimum,
            "offerCount": max(1, offer_count),
            "availability": "https://schema.org/InStock",
            "url": canonical,
            "priceSpecification": {
                "@type": "UnitPriceSpecification",
                "price": minimum,
                "priceCurrency": "KRW",
                "unitText": "월 렌탈료",
            },
        } if minimum is not None else None,
    }
    jsonld = {k: v for k, v in jsonld.items() if v not in (None, "", [])}

    source = source.replace("<head>", '<head>\n  <base href="/rental/">', 1)
    source = re.sub(r'(<meta name="description" id="product-meta-description" content=")[^"]*(">)', lambda m: m.group(1) + html.escape(desc, quote=True) + m.group(2), source, count=1)
    source = re.sub(r'(<meta name="robots" id="product-robots" content=")[^"]*(">)', lambda m: m.group(1) + robots_content(product) + m.group(2), source, count=1)
    source = re.sub(r'(<link rel="canonical" id="product-canonical" href=")[^"]*(">)', lambda m: m.group(1) + canonical + m.group(2), source, count=1)
    source = re.sub(r'(<meta property="og:title" id="product-og-title" content=")[^"]*(">)', lambda m: m.group(1) + html.escape(title, quote=True) + m.group(2), source, count=1)
    source = re.sub(r'(<meta property="og:description" id="product-og-description" content=")[^"]*(">)', lambda m: m.group(1) + html.escape(desc, quote=True) + m.group(2), source, count=1)
    source = re.sub(r'(<meta property="og:url" id="product-og-url" content=")[^"]*(">)', lambda m: m.group(1) + canonical + m.group(2), source, count=1)
    source = re.sub(r'(<meta property="og:image" id="product-og-image" content=")[^"]*(">)', lambda m: m.group(1) + html.escape(image, quote=True) + m.group(2), source, count=1)
    source = re.sub(r'(<meta property="og:image:alt" id="product-og-image-alt" content=")[^"]*(">)', lambda m: m.group(1) + html.escape(f"{brand} {name} 렌탈 상품 이미지", quote=True) + m.group(2), source, count=1)
    source = re.sub(r'(<meta name="twitter:title" id="product-twitter-title" content=")[^"]*(">)', lambda m: m.group(1) + html.escape(title, quote=True) + m.group(2), source, count=1)
    source = re.sub(r'(<meta name="twitter:description" id="product-twitter-description" content=")[^"]*(">)', lambda m: m.group(1) + html.escape(desc, quote=True) + m.group(2), source, count=1)
    source = re.sub(r'(<meta name="twitter:image" id="product-twitter-image" content=")[^"]*(">)', lambda m: m.group(1) + html.escape(image, quote=True) + m.group(2), source, count=1)
    source = re.sub(r'<script type="application/ld\+json" id="product-jsonld">.*?</script>', '<script type="application/ld+json" id="product-jsonld">' + json.dumps(jsonld, ensure_ascii=False, separators=(",", ":")) + '</script>', source, count=1)
    source = re.sub(r'<script type="application/ld\+json" id="product-breadcrumb-jsonld">.*?</script>', '<script type="application/ld+json" id="product-breadcrumb-jsonld">' + breadcrumb_jsonld(product) + '</script>', source, count=1)
    source = re.sub(r"<title>.*?</title>", "<title>" + html.escape(title) + "</title>", source, count=1)

    if 'content="' + robots_content(product) + '"' not in source:
        raise ValueError(f"Robots meta was not rewritten for {pid}")

    # The base HTML must identify the product even before JavaScript executes.
    # The existing client-side renderer updates these same IDs with live policy data.
    escaped_name = html.escape(name)
    escaped_brand = html.escape(brand or "웅비렌탈")
    model_text = " · ".join(
        str(x).strip() for x in (model, product.get("color")) if str(x or "").strip()
    )
    raw_summary = str(
        product.get("shortDescription") or product.get("description") or ""
    ).strip()
    # Keep initial copy concise and unique to the actual catalog entry.
    summary = raw_summary[:280] if raw_summary else (
        f"{brand} {name} 렌탈 상품입니다. 계약기간과 관리방식에 따른 조건을 비교할 수 있습니다."
    )
    price_facts = []
    if minimum is not None:
        price_facts.append(f"월 렌탈료 {minimum:,}원부터")
    if maximum_gift is not None:
        price_facts.append(f"고객사은품 최대 {maximum_gift:,}원")
    if price_facts:
        summary += " " + " · ".join(price_facts) + (
            ". 금액과 혜택은 동일 옵션 기준이 아닐 수 있으며 "
            "신청 전 선택 조건별 최신 정책을 확인합니다."
        )
    tags = product.get("tags") if isinstance(product.get("tags"), list) else []
    highlights = product.get("highlights")
    highlights = highlights if isinstance(highlights, list) else tags
    highlights_html = "".join(
        f"<span>{html.escape(str(value))}</span>"
        for value in highlights[:8] if str(value or "").strip()
    )

    initial_values = (
        ('<span class="brand-label" id="generic-brand">WOONGBI RENTAL</span>',
         f'<span class="brand-label" id="generic-brand">{escaped_brand}</span>'),
        ('<h1 id="generic-title">상품 정보를 불러오는 중입니다.</h1>',
         f'<h1 id="generic-title">{escaped_name}</h1>'),
        ('<p class="model" id="generic-model"></p>',
         f'<p class="model" id="generic-model">{html.escape(model_text)}</p>'),
        ('<p id="generic-description" class="generic-product-description"></p>',
         f'<p id="generic-description" class="generic-product-description">{html.escape(summary)}</p>'),
        ('<div id="generic-highlights" class="generic-highlight-list" aria-label="핵심 특징"></div>',
         f'<div id="generic-highlights" class="generic-highlight-list" aria-label="핵심 특징">{highlights_html}</div>'),
    )
    for before, after in initial_values:
        if source.count(before) != 1:
            raise ValueError(f"Missing or duplicated product template anchor: {before}")
        source = source.replace(before, after, 1)

    # Static breadcrumb (홈 › 렌탈 › 품목 › 모델) replaces the template placeholder.
    breadcrumb_anchor = (
        '<div class="wrap breadcrumb" id="product-breadcrumb">'
        '<a href="./">홈</a><span>›</span><b id="breadcrumb-model">상품 상세</b></div>'
    )
    if source.count(breadcrumb_anchor) != 1:
        raise ValueError(f"Missing product breadcrumb anchor: {pid}")
    source = source.replace(breadcrumb_anchor, breadcrumb_html(product), 1)

    # Static related products (same category) so the page is never a crawl dead end.
    related_anchor = '<ul class="related-product-list" id="related-products" aria-label="같은 카테고리 상품"></ul>'
    related = related_products(product, siblings)
    if source.count(related_anchor) != 1:
        raise ValueError(f"Missing related products anchor: {pid}")
    source = source.replace(related_anchor, '<ul class="related-product-list" id="related-products" aria-label="같은 카테고리 상품">\n'
                            + indented(related_list_html(related), "          ") + "\n        </ul>", 1)

    # Site-wide hub navigation in the footer.
    nav_anchor = "    <!--RENTAL_CATEGORY_NAV-->"
    if source.count(nav_anchor) != 1:
        raise ValueError(f"Missing footer navigation anchor: {pid}")
    source = source.replace(nav_anchor, indented(category_nav_html(), "    "), 1)

    return source


def main():
    data = json.loads(PRODUCTS.read_text(encoding="utf-8"))
    template = TEMPLATE.read_text(encoding="utf-8")
    products = [
        p for p in data.get("products", [])
        if p.get("availability") != "inactive"
        and not re.search(r"접수불가|접수중지|단종", str(p.get("name") or ""))
        and str(p.get("id") or "").strip()
    ]
    by_category = {}
    for product in products:
        by_category.setdefault(str(product.get("category") or ""), []).append(product)

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True, exist_ok=True)

    for product in products:
        pid = quote(str(product["id"]), safe="-_")
        target = OUT / pid
        target.mkdir(parents=True, exist_ok=True)
        siblings = by_category.get(str(product.get("category") or ""), [])
        (target / "index.html").write_text(replace_meta(template, product, siblings), encoding="utf-8")

    placeholders = sum(1 for p in products if is_placeholder(p))
    print(
        f"generated {len(products)} clean rental product routes "
        f"({len(products) - placeholders} indexable, {placeholders} placeholder noindex)"
    )


if __name__ == "__main__":
    main()
