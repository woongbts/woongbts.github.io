# Regenerate all category pages after 478/478 localized rental photos (2026-10-13).
#!/usr/bin/env python3
"""Generate SEO category landing pages for Woongbi Rental.

Each hub renders:
* the 12 recommended product cards (price/gift verified by website-integrity-check),
* a static index of **every** product in the category, so no indexable product is
  reachable only through JavaScript,
* a category-specific buying guide and FAQ (thin-hub fix), and
* the site-wide 18-hub footer navigation.
"""
from __future__ import annotations

import html
import json
import re
import shutil
from pathlib import Path
from urllib.parse import quote, urlencode

from rental_taxonomy import category_nav_html

ROOT = Path(__file__).resolve().parents[1]
RENTAL = ROOT / "rental"
PRODUCTS = RENTAL / "data/products.json"
GIFTS = RENTAL / "data/appliance-gift-options.json"
OVERRIDES = RENTAL / "data/catalog-overrides.json"

CATEGORIES = {
    "정수기": ("water-purifier", "정수기 렌탈", "직수·냉온·얼음정수기까지 월요금과 사은품, 관리방식을 한 번에 비교하세요."),
    "공기청정기": ("air-purifier", "공기청정기 렌탈", "공간 크기와 관리방식, 월 렌탈료와 사은품을 비교해 맞는 제품을 찾으세요."),
    "비데·연수기": ("bidet", "비데·연수기 렌탈", "자가관리·방문관리 조건과 월요금, 사은품을 비교하세요."),
    "매트리스·프레임": ("mattress", "매트리스·침대 렌탈", "매트리스·프레임의 사이즈와 케어 조건, 월요금과 혜택을 비교하세요."),
    "안마의자": ("massage-chair", "안마의자 렌탈", "안마의자 렌탈 상품의 월요금과 계약기간, 혜택을 비교하세요."),
    "세탁·건조·의류관리": ("laundry", "세탁기·건조기 렌탈", "세탁기·건조기·의류관리기 렌탈 조건과 월요금을 비교하세요."),
    "냉장고·김치냉장고": ("refrigerator", "냉장고 렌탈", "냉장고·김치냉장고 렌탈 상품의 월요금과 사은품을 비교하세요."),
    "TV·디지털": ("tv-digital", "TV·디지털가전 렌탈", "TV·모니터 등 디지털가전 렌탈 상품을 조건별로 비교하세요."),
    "에어컨·청소기": ("aircon-cleaner", "에어컨·청소기 렌탈", "에어컨·청소기 등 생활 필수 가전의 렌탈 조건을 비교하세요."),
    "주방가전": ("kitchen-appliance", "주방가전 렌탈", "식기세척기와 조리가전 등 주방가전 렌탈 조건을 비교하세요."),
    "생활가전": ("home-appliance", "생활가전 렌탈", "다양한 생활가전 렌탈 상품의 월요금과 혜택을 비교하세요."),
    "건강·뷰티": ("health-beauty", "건강·뷰티가전 렌탈", "건강·뷰티가전 렌탈 상품을 가격과 조건별로 비교하세요."),
    "가구·침대": ("furniture-bed", "가구·침대 렌탈", "생활가구와 침대 렌탈 상품의 월요금과 계약조건을 비교하세요."),
    "레저·자동차": ("leisure-auto", "레저·자동차 렌탈", "레저·자동차 관련 렌탈 상품의 조건과 월요금을 비교하세요."),
}

# Category-specific copy: one intro paragraph, three selection criteria and four FAQs.
# Written to explain how to compare terms, never to promise a price or a benefit.
CONTENT = {
    "정수기": {
        "intro": "정수기는 정수 방식과 냉온·얼음 기능, 관리방식(방문관리·셀프관리), 계약기간에 따라 월요금이 달라집니다. 같은 브랜드라도 모델별 월 렌탈료와 사은품 조건이 다르므로, 아래 목록에서 조건이 비슷한 상품을 나란히 놓고 비교하시는 편이 좋습니다. 표시된 금액은 등록된 옵션 기준 최저가이며, 실제 접수 전에는 렌탈사 최신 정책을 다시 확인합니다.",
        "checks": [
            ("정수 방식", "직수형은 물탱크 없이 바로 정수하고, 냉온정수기는 온수 탱크와 전원·배수 환경을 함께 봐야 합니다."),
            ("관리 방식", "방문관리는 정기 방문으로 필터 교체와 소독을 받고, 셀프관리는 필터를 직접 교체하는 대신 월요금이 낮은 편입니다."),
            ("설치 환경", "주방 하부장 수납 공간과 급수·배수 위치, 콘센트 유무에 따라 설치 가능한 모델과 추가 공사 여부가 달라집니다."),
        ],
        "faqs": [
            ("렌탈료가 가장 낮은 상품을 고르면 되나요?", "월요금이 낮아도 관리방식과 계약기간이 다르면 총 부담이 달라집니다. 월요금·계약기간·관리방식·사은품을 같은 조건으로 놓고 비교해 보세요."),
            ("방문관리와 셀프관리 중 어떤 게 유리한가요?", "정기 점검과 필터 교체를 직접 하기 어렵다면 방문관리가 편하고, 관리가 가능하고 월요금을 낮추고 싶다면 셀프관리가 맞습니다. 두 방식 모두 계약기간 조건을 함께 확인해야 합니다."),
            ("설치비나 철거비가 따로 있나요?", "표준 설치 기준으로는 설치비를 받지 않습니다. 다만 추가 배관·전원 공사가 필요한 현장은 접수 전에 별도 안내드리고, 해지 시 철거 조건은 렌탈사 약관을 따릅니다."),
            ("사은품은 언제 받을 수 있나요?", "설치 완료 후 신청 계좌로 지급 안내를 드리는 것을 원칙으로 하며, 12개월 이내 미납·정지·해지 시 사은품 반환 조건이 있습니다. 금액은 선택한 조건에 따라 달라집니다."),
        ],
    },
    "공기청정기": {
        "intro": "공기청정기는 사용할 공간의 면적과 필터 구성, 관리방식에 따라 적합한 모델이 달라집니다. 같은 브랜드에서도 권장 면적이 20평형대부터 60평형대까지 나뉘고, 반려동물·새집증후군·알레르기용 필터 옵션이 따로 있습니다. 목록의 월요금과 사은품은 등록된 옵션 기준이므로, 실제 설치 공간과 관리 조건을 먼저 정한 뒤 비교하시는 편이 좋습니다.",
        "checks": [
            ("권장 면적", "거실·침실 등 실제 사용 공간의 평수를 기준으로 고르고, 필터 성능이 같다면 면적이 맞는 쪽이 유리합니다."),
            ("필터 구성", "기본 헤파 필터 외에 탈취·항균 필터가 추가되면 교체 주기와 유지 비용이 달라집니다."),
            ("소음과 이동", "침실에서 사용한다면 취침 모드 소음과 본체 무게, 바퀴 유무까지 확인하는 편이 좋습니다."),
        ],
        "faqs": [
            ("평수는 어떻게 고르나요?", "제조사 권장 면적은 최대 성능 기준입니다. 실제로는 사용 공간보다 한 단계 여유 있는 모델을 고르면 소음과 전기요금 부담이 적습니다."),
            ("필터 교체 비용도 렌탈료에 포함되나요?", "방문관리형은 정기 방문 시 필터 교체가 포함되는 경우가 많고, 셀프관리형은 필터를 직접 구매합니다. 계약 전 포함 범위를 확인해 주세요."),
            ("사무실이나 매장에도 설치할 수 있나요?", "가능합니다. 설치 대수와 전기 용량, 설치 위치에 따라 조건이 달라지므로 상담 시 공간 정보를 알려주시면 맞는 모델을 골라 드립니다."),
            ("필터 성능 등급은 어떻게 보나요?", "제품 표기에서 집진 효율과 탈취 성능, 필터 등급을 확인할 수 있습니다. 등급이 높아도 교체 주기를 지키지 않으면 성능이 떨어지므로 유지 조건을 함께 보세요."),
        ],
    },
    "비데·연수기": {
        "intro": "비데와 연수기는 욕실 설치 환경과 관리방식에 따라 선택이 갈립니다. 비데는 직수형·저수조형, 조작 방식(리모컨·다이얼·자동센서)에 따라 가격대가 다르고, 연수기는 물이 센 지역이나 세탁기·보일러 배관에 스케일이 잘 끼는 집에서 쓰입니다. 설치 전 변기 주변의 전원과 급수 위치를 확인해 두세요.",
        "checks": [
            ("전원과 급수", "콘센트가 없는 욕실은 배선 공사가 필요할 수 있어 접수 전 설치 기사 확인이 필요합니다."),
            ("관리 방식", "방문관리는 노즐 세척과 살균 관리를 받고, 셀프관리는 직접 청소하는 대신 월요금이 낮습니다."),
            ("사용 인원", "가족 수와 동시 사용 여부에 따라 저수조 용량과 온수 방식이 달라집니다."),
        ],
        "faqs": [
            ("비데 렌탈 시 설치 공사가 필요한가요?", "급수 연결은 기본이고, 전원 콘센트가 없으면 배선 작업이 필요할 수 있습니다. 설치 환경 사진을 보내주시면 가능 여부를 먼저 확인해 드립니다."),
            ("연수기는 꼭 필요한가요?", "물이 센 지역이거나 세탁기·보일러 배관에 스케일이 자주 끼는 집이라면 도움이 됩니다. 그렇지 않다면 비데만으로 충분한 경우가 많습니다."),
            ("이사하면 옮길 수 있나요?", "이전 설치가 가능한 모델이 있지만 렌탈사별 조건이 다릅니다. 이사 계획이 있으면 계약 전에 이전 설치 가능 여부를 확인해 주세요."),
            ("욕실이 좁아도 설치되나요?", "변기와 벽 사이 공간, 도어 개폐 방향에 따라 설치 가능한 모델이 달라집니다. 실측 치수를 알려주시면 들어가는 모델만 골라 드립니다."),
        ],
    },
    "매트리스·프레임": {
        "intro": "매트리스와 침대 프레임은 사이즈(슈퍼싱글·퀸·킹·라지킹)와 케어 방식(토탈케어·매트리스만)에 따라 월요금이 크게 달라집니다. 같은 브랜드에서도 두께와 경도, 프레임 소재가 다르므로 잠자는 인원과 방 크기를 먼저 정하는 편이 좋습니다. 표시 금액은 등록된 옵션 기준 최저가입니다.",
        "checks": [
            ("사이즈", "싱글·슈퍼싱글·퀸·킹·라지킹 중 침실 폭과 사용 인원에 맞춰 고릅니다."),
            ("케어 범위", "토탈케어는 프레임과 매트리스 관리가 함께이고, 매트리스만 렌탈하는 조건은 월요금이 낮습니다."),
            ("경도와 소재", "메모리폼·스프링·라텍스에 따라 눕는 느낌이 달라 매장에서 직접 확인하시는 편이 좋습니다."),
        ],
        "faqs": [
            ("매트리스만 렌탈할 수 있나요?", "가능합니다. 프레임은 그대로 두고 매트리스만 교체하는 조건이 있고, 토탈케어보다 월요금이 낮은 편입니다."),
            ("오래된 매트리스는 수거해 주나요?", "신규 설치 시 기존 매트리스 수거를 함께 요청할 수 있습니다. 수거 가능 여부와 비용은 접수 전에 확인해 드립니다."),
            ("사이즈를 바꾸면 조건이 달라지나요?", "같은 모델이라도 사이즈가 커지면 월요금과 사은품이 달라집니다. 이사나 가구 교체 계획이 있으면 미리 알려주세요."),
            ("예전에 쓰던 프레임에 새 매트리스를 올릴 수 있나요?", "프레임 규격과 매트리스 두께가 맞아야 합니다. 프레임 사이즈와 구조를 알려주시면 호환 여부를 확인해 드립니다."),
        ],
    },
    "안마의자": {
        "intro": "안마의자는 본체 크기와 무게, 설치 공간, 관리 조건이 중요합니다. 같은 모델도 색상과 등급(프리미엄·스탠다드)에 따라 월요금이 다르고, 문 폭과 엘리베이터 크기에 따라 반입이 어려운 경우도 있습니다. 배송 전에 설치 동선을 확인해 두는 편이 안전합니다.",
        "checks": [
            ("설치 공간", "본체를 뒤로 젖히는 공간까지 확보해야 하므로 벽과의 거리를 재어 두세요."),
            ("반입 동선", "문 폭과 계단 회전 반경을 확인해야 합니다. 완제품으로 오는 모델은 반입이 어려울 수 있습니다."),
            ("케어 조건", "가죽 교체와 내부 소모품 관리를 포함하는지에 따라 월 부담이 달라집니다."),
        ],
        "faqs": [
            ("집에 들어갈지 미리 알 수 있나요?", "본체 치수와 문 폭·엘리베이터 크기를 알려주시면 반입 가능 여부를 먼저 확인해 드립니다."),
            ("사은품이 큰 상품이 유리한가요?", "사은품은 선택한 조건에 따라 달라지고 12개월 이내 해지 시 반환 조건이 있습니다. 월요금과 계약기간을 함께 보세요."),
            ("렌탈 중 고장이 나면 어떻게 하나요?", "렌탈사 A/S 절차를 따르며, 방문관리 조건이면 점검 주기가 정해져 있습니다."),
            ("매장에서 미리 앉아볼 수 있나요?", "상담하실 때 원하는 모델을 알려주시면 모델별 차이(크기·강도·관리 조건)를 설명해 드리고, 직접 체험할 수 있는 경로를 함께 안내해 드립니다."),
        ],
    },
    "세탁·건조·의류관리": {
        "intro": "세탁기·건조기·의류관리기는 용량과 설치 방식(일반·빌트인), 관리방식에 따라 조건이 나뉩니다. 건조기는 배기형·콘덴싱형에 따라 배수와 환기 조건이 다르고, 의류관리기는 옷장형과 스타일러형으로 나뉩니다. 설치할 공간의 폭과 높이를 먼저 확인해 두세요.",
        "checks": [
            ("용량", "1~2인 가구는 9~12kg, 3인 이상은 14kg 이상을 많이 선택합니다."),
            ("설치 방식", "빌트인은 기존 수납장 치수와 배수 위치에 맞춰야 하므로 실측이 필요합니다."),
            ("건조 방식", "배기형은 배기구 위치가, 콘덴싱형은 물 배수와 환기가 중요합니다."),
        ],
        "faqs": [
            ("세탁기와 건조기를 같이 렌탈할 수 있나요?", "가능합니다. 두 대를 함께 설치하면 동선과 전기 용량을 확인해야 하고, 세트 조건이 따로 있는 경우가 있습니다."),
            ("설치 공간이 좁으면 어떻게 하나요?", "슬림형 세탁기나 건조기 단독 조건도 있습니다. 실측 치수를 알려주시면 들어가는 모델만 골라 드립니다."),
            ("배수와 전원은 어떻게 확인하나요?", "설치 위치의 급수·배수 호스와 220V 콘센트를 확인하시고, 사진을 보내주시면 설치 가능 여부를 확인해 드립니다."),
            ("의류관리기는 어떤 경우에 맞나요?", "정장·니트처럼 세탁이 어려운 옷이 많거나 다림질 시간을 줄이고 싶을 때 많이 찾습니다. 설치 공간과 전원 용량을 함께 확인해 주세요."),
        ],
    },
    "냉장고·김치냉장고": {
        "intro": "냉장고는 용량과 도어 방식(양문·4도어·프렌치), 설치 공간의 폭과 깊이에 따라 선택이 달라집니다. 김치냉장고는 뚜껑형·스탠드형으로 나뉘고, 주방 수납장과 나란히 배치할 때는 치수 확인이 필요합니다. 냉장고는 반입 동선도 함께 봐야 하므로 엘리베이터와 문 폭을 미리 확인해 주세요.",
        "checks": [
            ("용량", "1인 가구는 300L대, 3~4인 가구는 800L대를 많이 선택하며 보관 습관에 따라 달라집니다."),
            ("설치 치수", "도어를 열 공간과 벽면 여유를 포함해 재어 두세요."),
            ("반입 동선", "엘리베이터와 문 폭, 계단 회전 반경을 확인해야 합니다."),
        ],
        "faqs": [
            ("기존 냉장고는 처리해 주나요?", "신규 설치 시 기존 제품 수거를 함께 요청할 수 있습니다. 수거 가능 여부와 조건은 접수 전에 확인해 드립니다."),
            ("빌트인 냉장고도 렌탈되나요?", "수납장 치수에 맞는 빌트인 모델이 있습니다. 실측 치수와 수납장 구조를 알려주시면 가능한 모델을 확인해 드립니다."),
            ("김치냉장고를 냉장고와 함께 설치할 수 있나요?", "함께 설치하는 경우가 많습니다. 두 제품의 설치 위치와 전원 용량을 함께 확인해 주세요."),
            ("도어 방향을 바꿀 수 있나요?", "모델에 따라 도어 방향 변경이 가능합니다. 주방 동선을 고려해 접수 전에 요청해 주세요."),
        ],
    },
    "TV·디지털": {
        "intro": "TV·모니터 등 디지털가전은 화면 크기와 설치 방식(스탠드·벽걸이), 사용 목적에 따라 조건이 다릅니다. 벽걸이 설치는 벽 재질과 높이에 따라 추가 작업이 필요할 수 있고, 모델별로 반입 동선과 설치 인원이 달라집니다. 목록의 월요금은 등록된 옵션 기준입니다.",
        "checks": [
            ("화면 크기", "시청 거리와 방 크기에 맞춰 고르고, 같은 크기라도 패널 종류에 따라 가격이 다릅니다."),
            ("설치 방식", "벽걸이는 벽 재질과 콘센트 위치를 확인하고, 스탠드는 장식장 폭을 재어 두세요."),
            ("사용 목적", "게임·영화용이라면 주사율과 HDR 지원 여부를 함께 봅니다."),
        ],
        "faqs": [
            ("벽걸이 설치도 가능한가요?", "가능하지만 벽 재질과 브라켓 규격을 확인해야 합니다. 콘크리트 벽이 아니면 별도 보강이 필요할 수 있습니다."),
            ("기존 TV는 어떻게 하나요?", "수거를 함께 요청할 수 있습니다. 크기와 수량을 알려주시면 가능 여부를 확인해 드립니다."),
            ("인터넷·TV 결합과 별개인가요?", "렌탈은 렌탈사 계약이고, 통신 결합은 별도 상품입니다. 두 조건을 함께 비교하고 싶으시면 말씀해 주세요."),
            ("설치 높이는 어떻게 정하나요?", "소파에 앉았을 때 화면 중심이 눈높이에 오도록 잡습니다. 시청 거리와 거실 구조를 알려주시면 높이를 함께 정해 드립니다."),
        ],
    },
    "에어컨·청소기": {
        "intro": "에어컨은 평형과 설치 형태(벽걸이·스탠드·시스템), 배관 경로에 따라 설치 조건이 크게 달라집니다. 청소기는 유선·무선, 흡입 방식과 먼지통 구조에 따라 관리 방법이 다릅니다. 설치 전에 실외기 위치와 배관 구멍 여부를 확인해 두세요.",
        "checks": [
            ("평형", "사용 면적과 단열 상태에 맞춰 고르고, 거실과 방을 함께 쓰면 한 단계 위 평형이 낫습니다."),
            ("설치 형태", "벽걸이는 벽 강도와 배관 경로를, 스탠드는 실외기 공간을 확인해야 합니다."),
            ("청소기 관리", "먼지통 세척 방식과 필터 교체 주기를 확인하면 유지 부담을 줄일 수 있습니다."),
        ],
        "faqs": [
            ("이사 가면 에어컨을 옮길 수 있나요?", "이전 설치가 가능한 조건이 있지만 렌탈사별로 다릅니다. 이사 계획이 있으면 계약 전에 확인해 주세요."),
            ("설치비가 추가되나요?", "기본 설치 범위를 넘는 배관 연장이나 앵글 작업은 별도 비용이 발생할 수 있어 접수 전에 안내드립니다."),
            ("청소기 배터리는 소모품인가요?", "배터리는 사용에 따라 성능이 줄어드는 소모품입니다. 교체 조건과 비용을 계약 전에 확인하세요."),
            ("에어컨 청소 서비스도 있나요?", "렌탈 조건에 포함된 관리 범위를 확인해 주세요. 포함되지 않는 경우 별도 서비스로 안내드립니다."),
        ],
    },
    "주방가전": {
        "intro": "주방가전은 식기세척기·전기레인지·광파오븐처럼 설치형과 거치형이 나뉩니다. 식기세척기는 빌트인·프리스탠딩 여부와 식기량, 급수·배수 위치에 따라 선택이 갈립니다. 주방 수납장 치수를 먼저 재어 두면 상담이 빨라집니다.",
        "checks": [
            ("설치 방식", "빌트인은 수납장 폭·높이와 배수 위치가 맞아야 합니다."),
            ("용량", "6인용·12인용 등 식기량과 조리 습관에 맞춰 고릅니다."),
            ("전원", "고출력 제품은 전용 콘센트가 필요할 수 있습니다."),
        ],
        "faqs": [
            ("빌트인 식기세척기로 교체할 수 있나요?", "기존 수납장 치수와 급배수 위치를 확인하면 교체 가능 여부를 알 수 있습니다. 실측 사진을 보내주세요."),
            ("설치 공사가 필요한가요?", "빌트인은 수납장 개조가 필요한 경우가 있고, 프리스탠딩은 급수·배수 연결로 설치가 끝나는 경우가 많습니다."),
            ("주방가전도 사은품이 있나요?", "상품과 조건에 따라 다릅니다. 목록의 사은품은 등록된 옵션 기준이며 접수 전 최신 정책을 확인합니다."),
            ("요리 종류에 따라 어떤 제품이 맞나요?", "조리 방식과 사용 빈도에 따라 필요한 기능이 다릅니다. 자주 쓰는 조리법을 알려주시면 맞는 제품을 추천해 드립니다."),
        ],
    },
    "생활가전": {
        "intro": "생활가전은 선풍기·가습기·제습기·전기포트처럼 계절과 생활 패턴에 따라 필요한 제품이 달라집니다. 같은 품목이라도 용량과 소음, 필터 유무에 따라 월요금이 다르고, 계절 상품은 재고와 프로모션에 따라 조건이 자주 바뀝니다. 지금 필요한 기능을 먼저 정리해 보세요.",
        "checks": [
            ("사용 공간", "가습·제습은 사용 면적과 환기 조건에 맞춰 용량을 고릅니다."),
            ("관리 난이도", "물통 세척과 필터 교체가 쉬운 구조인지 확인하세요."),
            ("계절성", "성수기에는 재고와 배송 일정이 달라질 수 있습니다."),
        ],
        "faqs": [
            ("계절 상품도 렌탈이 되나요?", "품목에 따라 다릅니다. 목록에 있는 상품은 등록된 렌탈 조건이 있는 제품이고, 재고는 접수 시점에 확인합니다."),
            ("짧은 기간만 빌릴 수 있나요?", "계약기간은 렌탈사 조건을 따릅니다. 단기 조건이 필요하면 상담 시 말씀해 주세요."),
            ("생활가전은 관리 서비스가 있나요?", "품목별로 다릅니다. 방문관리 대상인지, 셀프관리인지 계약 전에 확인해 드립니다."),
            ("한 번에 여러 제품을 신청할 수 있나요?", "가능합니다. 설치 일정과 배송을 함께 조율하니 원하는 품목을 모아서 알려주세요."),
        ],
    },
    "건강·뷰티": {
        "intro": "건강·뷰티가전은 안마기·피부관리기·헤어케어 제품처럼 개인 사용 목적이 뚜렷한 품목입니다. 같은 기기라도 등급과 구성품, 관리 조건에 따라 월요금이 다르고, 위생 관리 방식이 중요합니다. 사용 목적과 관리 부담을 먼저 정한 뒤 비교하세요.",
        "checks": [
            ("사용 목적", "피부·두피·근육 등 목적에 따라 적합한 기기가 다릅니다."),
            ("위생 관리", "접촉 부위 소모품 교체 주기와 세척 방법을 확인하세요."),
            ("설치·보관", "거치형은 설치 공간과 전원 위치를 함께 봐야 합니다."),
        ],
        "faqs": [
            ("건강·뷰티 제품도 방문관리가 있나요?", "일부 품목은 방문관리 조건이 있고, 대부분은 셀프관리입니다. 상품별 조건을 확인해 드립니다."),
            ("효과를 보장하나요?", "개인차가 있는 제품군이라 효과를 단정하지 않습니다. 사용 목적과 관리 조건을 기준으로 비교해 주세요."),
            ("소모품은 어디서 구하나요?", "제조사·렌탈사 경로로 구매하며, 계약 시 소모품 비용 포함 여부를 확인하는 편이 좋습니다."),
            ("매장에서 사용해 볼 수 있나요?", "품목에 따라 다릅니다. 상담 시 원하는 제품을 알려주시면 체험 가능한 경로를 안내해 드립니다."),
        ],
    },
    "가구·침대": {
        "intro": "가구·침대 렌탈은 소파·식탁·수납장처럼 공간에 맞춰 고르는 품목입니다. 같은 제품도 소재와 크기, 배송·조립 조건에 따라 월요금이 다르고, 반입 동선과 조립 여부를 확인해야 합니다. 이사 계획이 있으면 이동과 해지 조건도 함께 보세요.",
        "checks": [
            ("치수", "배치할 공간의 폭과 통로 폭을 재어 두세요."),
            ("소재", "패브릭·가죽·원목에 따라 관리 방법과 내구성이 다릅니다."),
            ("배송·조립", "조립형은 설치 인력이 필요한 경우가 있습니다."),
        ],
        "faqs": [
            ("가구를 옮기면 다시 조립할 수 있나요?", "대부분 가능하지만 일부 제품은 재조립 시 내구성이 떨어질 수 있습니다. 이사 전에 상담해 주세요."),
            ("색상 선택이 가능한가요?", "등록된 옵션 안에서 선택할 수 있습니다. 재고 상황은 접수 시점에 확인합니다."),
            ("중도해지하면 어떻게 되나요?", "위약금과 잔여 렌탈료는 렌탈사 약관을 따릅니다. 계약 전에 해지 조건을 확인해 드립니다."),
            ("기존 가구는 어떻게 처리하나요?", "수거를 함께 요청할 수 있는 경우가 있습니다. 품목과 수량을 알려주시면 가능 여부를 확인해 드립니다."),
        ],
    },
    "레저·자동차": {
        "intro": "레저·자동차 렌탈은 전동자전거·캠핑용품처럼 취미와 이동 수단을 위한 품목입니다. 같은 제품도 배터리 용량과 액세서리 구성, 관리 조건에 따라 월요금이 다르고, 배터리 같은 소모품 비용을 함께 봐야 합니다. 주행 거리와 보관 장소를 먼저 정하세요.",
        "checks": [
            ("주행 거리", "배터리 용량과 1회 충전 주행 거리를 실제 이동 거리와 비교하세요."),
            ("보관·충전", "실내 보관 공간과 충전 콘센트 위치를 확인해야 합니다."),
            ("소모품", "배터리·타이어 등 소모품 교체 주기와 비용을 확인하세요."),
        ],
        "faqs": [
            ("전기자전거는 도로에서 바로 탈 수 있나요?", "전동보조 자전거는 관련 법규에 따라 안전장비와 주행 조건이 정해져 있습니다. 사용 전 규정을 확인해 주세요."),
            ("배터리 교체 비용은 포함인가요?", "보통 별도 소모품입니다. 포함 여부와 교체 주기를 계약 전에 확인하세요."),
            ("캠핑용품도 렌탈되나요?", "품목에 따라 다릅니다. 목록에 등록된 상품 기준으로 안내드리고, 재고는 접수 시점에 확인합니다."),
            ("보관 장소가 없으면 어떻게 하나요?", "실내 보관이 어려우면 설치·보관 조건을 함께 상담해 드립니다. 옥외 보관 가능 여부는 제품별로 다릅니다."),
        ],
    },
}

BRAND_LABELS = {"COWAY": "코웨이", "CUCKOO": "쿠쿠", "LG퓨리케어": "LG 퓨리케어"}
BRAND_RANK = {"COWAY": 1, "LG퓨리케어": 2, "SK매직": 3, "CUCKOO": 4}


def load(path: Path, fallback=None):
    if not path.exists():
        return fallback
    return json.loads(path.read_text(encoding="utf-8"))


def sellable(option: dict) -> bool:
    text = " ".join(str(option.get(k) or "") for k in ("managementLabel", "sourceOption", "care"))
    try:
        monthly = int(option.get("monthly"))
    except (TypeError, ValueError):
        return False
    return monthly > 0 and not re.search(r"(?:^|\s)단종/", text)


def apply_overrides(products, gift_data, override_data):
    overrides = (override_data or {}).get("products", {})
    gifts = (gift_data or {}).get("products", {})
    for product in products:
        pid = str(product.get("id") or "")
        if pid in overrides:
            product.update(overrides[pid])
        if product.get("sourceKind") == "clover-import" and pid in gifts:
            product.update(gifts[pid])


def rounded_gift(option):
    try:
        value = int(option.get("gift"))
    except (TypeError, ValueError):
        return None
    return (value // 1000) * 1000 if value >= 0 else None


def paired_option(product):
    # Details expose the first sellable variant per management/term pair.
    selectable = {}
    for option in product.get("options") or []:
        if sellable(option):
            key = (option.get("management"), str(option.get("term")))
            selectable.setdefault(key, option)

    def rank(option):
        gift = rounded_gift(option)
        return int(option["monthly"]), -(gift if gift is not None else -1)

    return min(selectable.values(), key=rank, default=None)


def minimum_monthly(product):
    return min((int(o["monthly"]) for o in product.get("options") or [] if sellable(o)), default=None)


def image_url(product):
    value = str(product.get("image") or product.get("imageSourceOriginal") or "").strip()
    if value.startswith("assets/"):
        return "/rental/" + value + "?v=20261013-productcuts4"
    return value


def brand_label(value):
    return BRAND_LABELS.get(str(value or ""), str(value or ""))


def product_card(product):
    pid = quote(str(product.get("id") or ""), safe="-_")
    option = paired_option(product) or {}
    monthly = int(option["monthly"]) if option else None
    gift = rounded_gift(option)
    management = option.get("management")
    management_label = str(option.get("managementLabel") or management or "관리방식 상세 확인")
    term = option.get("term")
    condition = html.escape(f"{management_label} · {term}개월" if term else f"{management_label} · 기간 상세 확인")
    query = "?" + urlencode({"mgmt": management, "term": term}) if management and term else ""
    img = image_url(product)
    model = str(product.get("model") or "")
    brand = brand_label(product.get("brand"))
    image = f'<img src="{html.escape(img, quote=True)}" alt="{html.escape(str(product.get("name") or ""))}" loading="lazy">' if img else '<span>W</span>'
    return f"""<article class="category-product">
      <div class="category-product-image">{image}</div>
      <small>{html.escape(brand)}{(" · " + html.escape(model)) if model else ""}</small>
      <h3>{html.escape(str(product.get("name") or "상품"))}</h3>
      <p>{html.escape(str(product.get("shortDescription") or product.get("category") or ""))}</p>
      <div class="category-product-price">
        <span>월 렌탈료<strong>{(f"{monthly:,}원" if monthly is not None else "상담 확인")}</strong></span>
        <span>고객사은품<strong>{(f"{gift:,}원" if gift is not None else "상담 확인")}</strong></span>
      </div>
      <p class="category-product-option">{condition} 기준</p>
      <a href="product/{pid}/{html.escape(query, quote=True)}">조건 자세히 보기 →</a>
    </article>"""


def all_products_html(products):
    """Static index of every product in the category (no JavaScript required)."""
    ordered = sorted(
        products,
        key=lambda p: (BRAND_RANK.get(str(p.get("brand") or ""), 99), str(p.get("name") or ""), str(p.get("id") or "")),
    )
    rows = []
    for product in ordered:
        pid = quote(str(product.get("id") or ""), safe="-_")
        minimum = minimum_monthly(product)
        price = f"{minimum:,}원부터" if minimum is not None else "상담 확인"
        subtitle = " ".join(
            x for x in (brand_label(product.get("brand")), str(product.get("model") or "")) if x.strip()
        )
        rows.append(
            f'        <li><a href="product/{pid}/"><span>{html.escape(str(product.get("name") or "상품"))}'
            f'<small>{html.escape(subtitle)}</small></span><em>{price}</em></a></li>'
        )
    return "\n".join(rows)


def guide_html(category, title):
    content = CONTENT[category]
    checks = "\n".join(
        f'<article><span>{index:02d}</span><strong>{html.escape(head)}</strong><p>{html.escape(body)}</p></article>'
        for index, (head, body) in enumerate(content["checks"], start=1)
    )
    faqs = "\n".join(
        f'<details><summary>{html.escape(question)}</summary><p>{html.escape(answer)}</p></details>'
        for question, answer in content["faqs"]
    )
    return f"""      <section class="category-guide" id="category-guide" aria-labelledby="category-guide-title">
        <h2 id="category-guide-title">{html.escape(title)}, 이렇게 비교하세요.</h2>
        <p>{html.escape(content["intro"])}</p>
        <div class="category-guide-grid">{checks}</div>
        <div class="category-faq">
          <h2>{html.escape(title)} 자주 묻는 질문</h2>
          {faqs}
        </div>
      </section>"""


def page(category, slug, title, desc, products, policy_date):
    canonical = f"https://woongbts.kr/rental/{slug}/"
    page_title = f"{title} | 월요금·사은품 비교 | 웅비렌탈"
    top = sorted(products, key=lambda p:(BRAND_RANK.get(str(p.get("brand") or ""),99), minimum_monthly(p) or 999999999, str(p.get("name") or "")))[:12]
    cards = "\n".join(product_card(p) for p in top)
    items = [
        {"@type":"ListItem","position":i+1,"url":f"https://woongbts.kr/rental/product/{quote(str(p.get('id') or ''),safe='-_')}/","name":str(p.get("name") or "")}
        for i,p in enumerate(products)
    ]
    jsonld = json.dumps({"@context":"https://schema.org","@type":"ItemList","name":title,"itemListElement":items},ensure_ascii=False,separators=(",",":"))
    ai_url = "/rental/?ai=1&cat=" + quote(category)
    return f"""<!doctype html>
<html lang="ko">
<head>
  <base href="/rental/">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="description" content="{html.escape(desc,quote=True)}">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <link rel="canonical" href="{canonical}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="웅비렌탈">
  <meta property="og:title" content="{html.escape(page_title,quote=True)}">
  <meta property="og:description" content="{html.escape(desc,quote=True)}">
  <meta property="og:url" content="{canonical}">
  <meta property="og:image" content="https://woongbts.kr/rental/assets/woongbi-rental-icon-180.png">
  <script type="application/ld+json">{jsonld}</script>
  <title>{html.escape(page_title)}</title>
  <meta name="theme-color" content="#168FD1">
  <link rel="icon" href="assets/woongbi-rental-favicon.svg?v=20261003-blue3" type="image/svg+xml">
  <link rel="stylesheet" href="assets/rental.css?v=20261004-core17">
  <link rel="stylesheet" href="assets/category.css?v=20261004-cat1">
  <link rel="stylesheet" href="assets/seo-index-structure.css?v=20261207-1">
</head>
<body class="category-page">
  <header class="site-header"><div class="wrap nav"><a class="brand" href="./" aria-label="웅비렌탈 홈"><img class="brand-mark" src="assets/woongbi-rental-mark.svg?v=20261003-mark2" alt=""><span>웅비렌탈<small>WOONGBI RENTAL</small></span></a><div class="nav-actions"><a class="nav-home-link" href="../" aria-label="웅비통신 홈페이지로 이동"><img src="assets/woongbi-telecom-mark.svg" alt=""><span><strong>웅비통신</strong><small>덕천만덕점</small></span></a><a class="nav-cta" href="https://pf.kakao.com/_xbrVrxb" target="_blank" rel="noopener noreferrer">카톡 상담</a></div></div></header>
  <main>
    <section class="category-hero"><div class="wrap category-hero-grid"><div><p class="eyebrow dark">웅비렌탈 품목별 가이드</p><h1><em>{html.escape(title)}</em><br>복잡한 조건을 쉽게 비교하세요.</h1><p>{html.escape(desc)}</p><div class="category-hero-actions"><a class="primary" href="{ai_url}">AI로 3개 추천받기</a><a class="ghost" href="#all-products">전체 상품 보기</a></div></div><aside class="category-fresh"><span>최근 정책 확인</span><strong>{html.escape(policy_date or "최신 정책")}</strong><small>월요금·사은품·프로모션은 실제 접수 전 최신 조건을 다시 확인합니다.</small></aside></div></section>
    <section class="category-content"><div class="wrap"><div class="category-title-row"><h2>{html.escape(title)} 추천 상품</h2><p>현재 등록 상품 중 브랜드 선호도와 월요금을 함께 보고 대표 상품을 먼저 보여드립니다.</p></div><div class="category-products">{cards}</div>
      <div class="category-all-products" id="all-products">
        <h2>{html.escape(title)} 전체 상품 <small>{len(products)}개</small></h2>
        <p>월요금과 사은품 조건이 등록된 {html.escape(title)} 상품을 모두 모았습니다. 상품 이름을 누르면 옵션별 조건을 바로 확인할 수 있습니다.</p>
        <ul>
{all_products_html(products)}
        </ul>
      </div>
      <section class="category-help"><h2>렌탈 고를 때 이것만 확인하세요.</h2><div class="category-help-grid"><article><span>01</span><strong>월요금</strong><p>월 납부액과 계약기간을 함께 확인합니다.</p></article><article><span>02</span><strong>관리·설치 조건</strong><p>자가관리·방문관리와 설치 조건을 확인합니다.</p></article><article><span>03</span><strong>사은품·최신 정책</strong><p>사은품과 프로모션은 최종 접수 전 다시 확인합니다.</p></article></div></section>
{guide_html(category, title)}
      <div class="category-trust"><strong>웅비통신 덕천만덕점이 직접 상담합니다.</strong><p>홈페이지에서 본 상품과 조건을 이어 받아 최신 월요금·사은품을 확인하고 렌탈사 공식 절차로 접수를 진행합니다.</p></div>
    </div></section>
  </main>
  <footer class="footer">{category_nav_html()}<div class="wrap footer-inner"><div><strong>웅비렌탈</strong><span>웅비통신 덕천만덕점</span></div><div><a href="tel:0513437677">051-343-7677</a><span>부산 북구 만덕대로178번길 17</span></div></div><div class="wrap footer-note">상품·요금·프로모션·사은품 조건은 변경될 수 있으며 최종 접수 전 상담을 통해 확인합니다.</div></footer>
  <script src="/rental/assets/category-image-fallback.js?v=20261013-1" defer></script>
  <script src="/assets/analytics-config.js?v=20260929-2" defer></script>
  <script src="/assets/conversion-tracker.min.js?v=20261004-ops1" defer></script>
  <script src="/assets/site-analytics.min.js?v=20261004-source1" defer></script>
</body>
</html>"""


def main():
    data = load(PRODUCTS, {"products":[]}) or {"products":[]}
    gift_data = load(GIFTS, {}) or {}
    override_data = load(OVERRIDES, {}) or {}
    products = [dict(p) for p in data.get("products", [])]
    apply_overrides(products, gift_data, override_data)
    active = [
        p for p in products
        if p.get("availability") != "inactive"
        and not re.search(r"접수불가|접수중지|단종", str(p.get("name") or ""))
        and str(p.get("id") or "").strip()
        and any(sellable(o) for o in (p.get("options") or []))
    ]
    policy_date = str(gift_data.get("generatedAt") or data.get("updatedAt") or "")[:10]

    count = 0
    for category,(slug,title,desc) in CATEGORIES.items():
        target = RENTAL / slug
        if target.exists():
            shutil.rmtree(target)
        rows = [p for p in active if p.get("category") == category]
        if not rows:
            continue
        target.mkdir(parents=True,exist_ok=True)
        (target / "index.html").write_text(page(category,slug,title,desc,rows,policy_date),encoding="utf-8")
        count += 1

    print(f"generated {count} rental category pages")


if __name__ == "__main__":
    main()
