#!/usr/bin/env python3
"""Build the root and rental sitemaps.

Rules (2026-12):
* A URL is listed only when its generated HTML file exists — 404 leftovers never ship.
* Placeholder product pages (clover-import entries that still carry the boilerplate
  shortDescription) are ``noindex,follow`` on the page itself, so they are kept out of
  the sitemap. The moment real specs/descriptions are imported they are listed again.
* ``lastmod`` is the commit date of that page's own file (falling back to the product
  data commit date, then omitted) so hundreds of unchanged pages no longer share one
  blanket date.
"""
from pathlib import Path
import html
import json
import re
import subprocess
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[2]
SITEMAP = ROOT / "sitemap.xml"
RENTAL_SITEMAP = ROOT / "rental/sitemap.xml"
PRODUCTS = ROOT / "rental/data/products.json"

PLACEHOLDER_DESCRIPTION = "공개된 최저 월 렌탈료를 먼저 확인해 보세요"

CATEGORY_SLUGS = {
  "정수기":"water-purifier",
  "공기청정기":"air-purifier",
  "비데·연수기":"bidet",
  "매트리스·프레임":"mattress",
  "안마의자":"massage-chair",
  "세탁·건조·의류관리":"laundry",
  "냉장고·김치냉장고":"refrigerator",
  "TV·디지털":"tv-digital",
  "에어컨·청소기":"aircon-cleaner",
  "주방가전":"kitchen-appliance",
  "생활가전":"home-appliance",
  "건강·뷰티":"health-beauty",
  "가구·침대":"furniture-bed",
  "레저·자동차":"leisure-auto",
}

STATIC = {
    "https://woongbts.kr/": ["index.html","assets/site-pro.css","assets/readability-20260921.css","assets/ai-chat.min.js","assets/analytics-config.js","assets/conversion-tracker.min.js","assets/site-analytics.min.js"],
    "https://woongbts.kr/rates.html": ["rates.html","assets/rates.min.js","assets/rates.css","assets/conversion-tracker.min.js","sw.js","data/catalog.json","data/plans.json","data/supports.json","data/mvno-postpaid.json","data/prepaid.json","data/internet.json"],
    "https://woongbts.kr/galaxy-s26.html": ["galaxy-s26.html"],
    "https://woongbts.kr/iphone-18-pro.html": ["iphone-18-pro.html"],
    "https://woongbts.kr/galaxy-a18.html": ["galaxy-a18.html"],
    "https://woongbts.kr/manduk-mobile.html": ["manduk-mobile.html"],
    "https://woongbts.kr/deokcheon-mobile.html": ["deokcheon-mobile.html","assets/local-seo.css"],
    "https://woongbts.kr/hwamyeong-mobile.html": ["hwamyeong-mobile.html","assets/local-seo.css"],
    "https://woongbts.kr/deokcheon-internet.html": ["deokcheon-internet.html","assets/local-seo.css"],
    "https://woongbts.kr/hwamyeong-internet.html": ["hwamyeong-internet.html","assets/local-seo.css"],
    "https://woongbts.kr/manduk-kidsphone.html": ["manduk-kidsphone.html","assets/local-seo.css"],
    "https://woongbts.kr/manduk-senior-phone.html": ["manduk-senior-phone.html","assets/local-seo.css"],
    "https://woongbts.kr/deokcheon-mvno.html": ["deokcheon-mvno.html","assets/local-seo.css"],
    "https://woongbts.kr/hwamyeong-mvno.html": ["hwamyeong-mvno.html","assets/local-seo.css"],
    "https://woongbts.kr/manduk-prepaid.html": ["manduk-prepaid.html","assets/local-seo.css"],
    "https://woongbts.kr/deokcheon-prepaid.html": ["deokcheon-prepaid.html","assets/local-seo.css"],
    "https://woongbts.kr/hwamyeong-prepaid.html": ["hwamyeong-prepaid.html","assets/local-seo.css"],
    "https://woongbts.kr/world/": ["world/index.html"],
    "https://woongbts.kr/forensic/": ["forensic/index.html"],
    "https://woongbts.kr/direct/": ["direct/index.html"],
    "https://woongbts.kr/direct/tip/": ["direct/tip/index.html"],
    "https://woongbts.kr/privacy.html": ["privacy.html"],
    "https://woongbts.kr/rental/": ["rental/index.html","rental/assets/catalog.js","rental/assets/ai-recommend.js","rental/assets/ai-recommend.css","rental/assets/rental.css","rental/data/featured.json"],
    "https://woongbts.kr/rental/cards/": ["rental/cards/index.html","rental/assets/cards.js","rental/assets/cards.css","rental/data/affiliate-cards.json"],
    "https://woongbts.kr/rental/deokcheon/": ["rental/deokcheon/index.html","assets/local-seo.css"],
    "https://woongbts.kr/rental/hwamyeong/": ["rental/hwamyeong/index.html","assets/local-seo.css"],
}

def git_date(paths):
    """Commit date (YYYY-MM-DD) of the newest commit touching any of the paths."""
    existing=[p for p in paths if (ROOT/p).exists()]
    if not existing:
        return None
    cmd=["git","log","-1","--format=%cs","--",*existing]
    out=subprocess.run(cmd,cwd=ROOT,text=True,capture_output=True).stdout.strip()
    return out if re.fullmatch(r"\d{4}-\d{2}-\d{2}",out) else None

def latest_date(paths):
    out = git_date(paths)
    if not out:
        raise SystemExit(f"Could not determine lastmod: {paths}")
    return out

def entry(loc,lastmod=None,changefreq="weekly",priority="0.5"):
    parts=[f"<loc>{html.escape(loc,quote=False)}</loc>"]
    if lastmod:
        parts.append(f"<lastmod>{lastmod}</lastmod>")
    parts.append(f"<changefreq>{changefreq}</changefreq>")
    parts.append(f"<priority>{priority}</priority>")
    return "  <url>" + "".join(parts) + "</url>"

def exists(url_path):
    relative = url_path.lstrip("/")
    if not relative or relative.endswith("/"):
        relative += "index.html"
    return (ROOT/relative).is_file()

def is_placeholder(product):
    description = str(product.get("shortDescription") or "").strip()
    if not description:
        return True
    return PLACEHOLDER_DESCRIPTION in description

def product_entries(products, priority="0.4"):
    rows=[]
    fallback=git_date(["rental/data/products.json","rental/data/appliance-gift-options.json","rental/product.html","rental/assets/product-generic.js"])
    for p in sorted(products,key=lambda x:str(x.get("id") or "")):
        pid=quote(str(p.get("id") or ""),safe="-_")
        if not pid:
            continue
        path=f"/rental/product/{pid}/"
        if is_placeholder(p):
            continue  # page is noindex,follow — keep it out of the sitemap
        file_rel=f"rental/product/{pid}/index.html"
        if not (ROOT/file_rel).is_file():
            continue  # 404 leftover from an older catalogue
        rows.append(entry("https://woongbts.kr"+path,git_date([file_rel]) or fallback,"monthly",priority))
    return rows

def main():
    rows=['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    priorities={
      "https://woongbts.kr/":("weekly","1.0"),
      "https://woongbts.kr/rates.html":("daily","0.9"),
      "https://woongbts.kr/galaxy-s26.html":("weekly","0.8"),
      "https://woongbts.kr/iphone-18-pro.html":("weekly","0.8"),
      "https://woongbts.kr/galaxy-a18.html":("weekly","0.8"),
      "https://woongbts.kr/manduk-mobile.html":("weekly","0.8"),
      "https://woongbts.kr/deokcheon-mobile.html":("weekly","0.8"),
      "https://woongbts.kr/hwamyeong-mobile.html":("weekly","0.8"),
      "https://woongbts.kr/deokcheon-internet.html":("weekly","0.8"),
      "https://woongbts.kr/hwamyeong-internet.html":("weekly","0.8"),
      "https://woongbts.kr/manduk-kidsphone.html":("weekly","0.8"),
      "https://woongbts.kr/manduk-senior-phone.html":("weekly","0.8"),
      "https://woongbts.kr/deokcheon-mvno.html":("weekly","0.8"),
      "https://woongbts.kr/hwamyeong-mvno.html":("weekly","0.8"),
      "https://woongbts.kr/manduk-prepaid.html":("weekly","0.8"),
      "https://woongbts.kr/deokcheon-prepaid.html":("weekly","0.8"),
      "https://woongbts.kr/hwamyeong-prepaid.html":("weekly","0.8"),
      "https://woongbts.kr/world/":("monthly","0.5"),
      "https://woongbts.kr/forensic/":("weekly","0.8"),
      "https://woongbts.kr/direct/":("daily","0.8"),
      "https://woongbts.kr/direct/tip/":("monthly","0.7"),
      "https://woongbts.kr/privacy.html":("yearly","0.4"),
      "https://woongbts.kr/rental/":("daily","0.9"),
      "https://woongbts.kr/rental/cards/":("weekly","0.7"),
      "https://woongbts.kr/rental/deokcheon/":("weekly","0.75"),
      "https://woongbts.kr/rental/hwamyeong/":("weekly","0.75"),
    }
    for loc,paths in STATIC.items():
      if not exists(loc[len("https://woongbts.kr"):]):
        continue
      freq,prio=priorities[loc]
      rows.append(entry(loc,latest_date(paths),freq,prio))

    data=json.loads(PRODUCTS.read_text(encoding="utf-8"))
    products=[
      p for p in data.get("products",[])
      if p.get("availability")!="inactive" and not re.search(r"접수불가|접수중지|단종",str(p.get("name") or ""))
    ]
    categories=sorted({str(p.get("category") or "") for p in products if p.get("category") in CATEGORY_SLUGS})
    category_date=latest_date(["rental/data/products.json","rental/data/appliance-gift-options.json","rental/assets/category.css","scripts/build-rental-category-pages.py"])
    for category in categories:
      slug=CATEGORY_SLUGS[category]
      if not (ROOT/f"rental/{slug}/index.html").exists(): continue
      rows.append(entry(f"https://woongbts.kr/rental/{slug}/",category_date,"weekly","0.75"))
    rows.extend(product_entries(products))
    rows.append("</urlset>")
    SITEMAP.write_text("\n".join(rows)+"\n",encoding="utf-8")

    rental_rows=['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    rental_rows.append(entry("https://woongbts.kr/rental/",latest_date(STATIC["https://woongbts.kr/rental/"]),"daily","0.9"))
    rental_rows.append(entry("https://woongbts.kr/rental/cards/",latest_date(STATIC["https://woongbts.kr/rental/cards/"]),"weekly","0.7"))
    rental_rows.append(entry("https://woongbts.kr/rental/deokcheon/",latest_date(STATIC["https://woongbts.kr/rental/deokcheon/"]),"weekly","0.75"))
    rental_rows.append(entry("https://woongbts.kr/rental/hwamyeong/",latest_date(STATIC["https://woongbts.kr/rental/hwamyeong/"]),"weekly","0.75"))
    for category in categories:
      slug=CATEGORY_SLUGS[category]
      if not (ROOT/f"rental/{slug}/index.html").exists(): continue
      rental_rows.append(entry(f"https://woongbts.kr/rental/{slug}/",category_date,"weekly","0.75"))
    rental_rows.extend(product_entries(products))
    rental_rows.append("</urlset>")
    RENTAL_SITEMAP.write_text("\n".join(rental_rows)+"\n",encoding="utf-8")

if __name__=="__main__":
    main()
