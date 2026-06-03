from __future__ import annotations

import html
import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_FILE = BASE_DIR / "catalog-data.js"
SITE_URL = "https://stolab.kz"

SECTION_MAP = {
    "pishchevaya_bezopasnost_i_analitika": {
        "key": "food",
        "icon": "🧪",
        "label": "Пищевая безопасность и аналитика",
        "short": "Пищевая безопасность",
        "description": "Тест-системы, наборы и решения для контроля качества пищевой продукции.",
        "order": 1,
    },
    "pribory_i_oborudovanie": {
        "key": "lab",
        "icon": "🔬",
        "label": "Лабораторные приборы и оборудование",
        "short": "Лаб. приборы",
        "description": "Весы, спектрофотометры, водоочистка, люминометры и другое лабораторное оборудование.",
        "order": 2,
    },
    "meditsina": {
        "key": "med",
        "icon": "🏥",
        "label": "Медицина и диагностика",
        "short": "Медицина",
        "description": "Анализаторы, микроскопы, экспресс-тесты и диагностические системы.",
        "order": 3,
    },
    "mikrobiologicheskiy_kontrol": {
        "key": "micro",
        "icon": "🦠",
        "label": "Микробиологический контроль",
        "short": "Микробиология",
        "description": "Питательные среды, контрольные штаммы, расходные материалы и оборудование.",
        "order": 4,
    },
    "veterinariya": {
        "key": "vet",
        "icon": "🐾",
        "label": "Ветеринария",
        "short": "Ветеринария",
        "description": "Экспресс-тесты и ветеринарные решения для лабораторной диагностики.",
        "order": 5,
    },
    "ifa_nabory_i_antitela_jonlnbio": {
        "key": "ifa",
        "icon": "🧬",
        "label": "ИФА-наборы и антитела Jonlnbio",
        "short": "ИФА Jonlnbio",
        "description": "Наборы для непрямого, конкурентного и сэндвич-ИФА.",
        "order": 6,
    },
    "allergodiagnostika_sugentech_inc": {
        "key": "allergy",
        "icon": "🌿",
        "label": "Аллергодиагностика Sugentech Inc.",
        "short": "Аллергодиагностика",
        "description": "Системы и тесты для аллергодиагностики.",
        "order": 7,
    },
}

BRAND_RULES = [
    ("R-Biopharm", ["ridascreen", "rida quick", "surefood", "surefast", "r-biopharm"]),
    ("Bioavid", ["bioavid"]),
    ("EuroProxima", ["europroxima"]),
    ("Kikkoman Biochemifa", ["kikkoman", "lumitester", "compact dry", "lucipac", "easyplate"]),
    ("Interscience", ["interscience", "bagmixer", "scan ", "scan®", "scan 500", "dilu", "air ideal", "flexipump"]),
    ("Microbiologics", ["microbiologics", "kwik-stik", "kwik stik", "lyfo disk"]),
    ("Sartorius", ["sartorius", "cubis", "quintix", "arium", "stedim", "picus", "midisart", "secosura"]),
    ("Implen", ["implen", "nanophotometer", "n60", "n50", "pearl"]),
    ("MEGACOR", ["megacor", "fastest"]),
    ("Jonlnbio", ["jonln", "jonlnbio"]),
    ("Sugentech", ["s-blot", "s blot", "sfiti", "sgti", "sugentech"]),
    ("Actim Oy", ["actim"]),
    ("Savyon Diagnostics", ["savyon", "toxoplasma", "seroelisa"]),
    ("TM Media / HiMedia", ["tm media", "himedia", "hicrome", "m1400", "m1293"]),
    ("HUMAN Diagnostics", ["human diagnostics", "humascope", "humaser", "humaclot", "humanlyzer", "humalyzer"]),
    ("BIOBASE", ["biobase"]),
    ("Thermo Fisher Scientific", ["thermo fisher", "thermofisher"]),
    ("VWR International", ["vwr"]),
    ("ZEULAB", ["zeulab"]),
    ("МиниМед", ["минимед"]),
    ("ГЕМ", ["ооо гем", "гем. рф"]),
    ("ЭКРОСХИМ", ["экросхим"]),
]


def clean(value: str) -> str:
    value = html.unescape(value or "")
    value = value.replace("\xa0", " ")
    value = re.sub(r"<[^>]+>", " ", value)
    value = re.sub(r"\s+", " ", value)
    return value.strip()


def extract(pattern: str, text: str) -> str:
    match = re.search(pattern, text, re.S | re.I)
    return clean(match.group(1)) if match else ""


def extract_raw(pattern: str, text: str) -> str:
    match = re.search(pattern, text, re.S | re.I)
    return html.unescape(match.group(1).strip()) if match else ""
SITE_URL = ""

def resolve_catalog_url(rel_path: Path) -> str:
    return f"/catalog/{rel_path.parent.as_posix()}/"


def normalize_image_url(image_url: str, rel_path: Path) -> str:
    if not image_url:
        return ""

    # Handle absolute URLs that might already be in the HTML
    image_url = image_url.replace("https://stolab.kz", "")

    normalized = urljoin(resolve_catalog_url(rel_path), image_url)

    # If the path starts with /upload/, make it ../upload/ to be relative to catalog/index.html
    if normalized.startswith("/upload/"):
        normalized = ".." + normalized

    blocked_fragments = (
        "/upload/CMax/",
        "/local/templates/aspro_max/images/svg/noimage_product.svg",
        "/local/templates/aspro_max/images/loaders/",
    )
    if normalized.endswith("/favicon.png") or any(fragment in normalized for fragment in blocked_fragments):
        return ""
    return normalized


def extract_source_image(text: str, rel_path: Path) -> str:
    candidates = [
        extract_raw(r'<link[^>]+href="([^"]+)"[^>]+itemprop="image"', text),
        extract_raw(r'<meta\s+property="og:image"\s+content="([^"]+)"', text),
        extract_raw(r'<link\s+rel="image_src"\s+href="([^"]+)"', text),
        extract_raw(r'<meta\s+itemprop="image"\s+content="([^"]+)"', text),
        extract_raw(r'<img[^>]+class="[^"]*product-detail-gallery__picture[^"]*"[^>]+(?:data-src|src)="([^"]+)"', text),
        extract_raw(r'<img[^>]+(?:data-src|src)="([^"]+)"[^>]+class="[^"]*product-detail-gallery__picture[^"]*"', text),
        extract_raw(r'<img[^>]+class="[^"]*detail_picture[^"]*"[^>]+(?:data-src|src)="([^"]+)"', text),
        extract_raw(r'<img[^>]+(?:data-src|src)="([^"]+)"[^>]+class="[^"]*detail_picture[^"]*"', text),
    ]
    for candidate in candidates:
        normalized = normalize_image_url(candidate, rel_path)
        if normalized:
            return normalized
    return ""


def choose_local_image(
    name: str,
    brand: str,
    section_key: str,
    subcategory: str,
    allow_family_matches: bool = False,
) -> str:
    haystack = " ".join([name, brand, subcategory]).lower()

    specific_rules = [
        ("assets/sblot2.png", ["s-blot 2", "s blot 2"]),
        ("assets/sblot3.jpg", ["s-blot 3", "s blot 3"]),
        ("assets/sgti_allergy_screen.png", ["sfiti-allergy screen", "sfiti allergy screen", "sgti-allergy screen", "sgti allergy screen"]),
        ("assets/lumitester_smart.jpg", ["lumitester smart"]),
        ("assets/kikkoman_pd30.jpg", ["pd-30", "pd30"]),
        ("assets/implen_n60.jpg", ["nanophotometer n60", "implen nanophotometer n60"]),
        ("assets/bagmixer_400w.jpg", ["bagmixer 400w", "bagmixer 400 w"]),
        ("assets/scan500.jpg", ["scan 500", "scan® 500", "scan®500"]),
        ("assets/actim_prom_pack.jpg", ["actim prom"]),
        ("assets/savyon_seroelisa.png", ["toxoplasma igg"]),
        ("assets/hicrome_ecc_agar.png", ["hicrome ecc agar"]),
        ("assets/compact_dry_ec.jpg", ["compact dry ec"]),
        ("assets/megacor_felv.jpg", ["fastest® felv", "fastest felv", "felv-fiv", "felv fiv"]),
        ("assets/megacor_ehrlichia.jpg", ["ehrlichia canis"]),
        ("assets/megacor_ecoli_k99.jpg", ["e.coli-k99", "e.coli k99", "ecoli-k99"]),
        ("assets/jonln_mfge8.jpg", ["mfge8"]),
        ("assets/jonln_ctsk.jpg", ["ctsk"]),
        ("assets/jonln_sdf1a.jpg", ["sdf-1", "sdf1"]),
        ("assets/rbi_gluten.jpg", ["allergen gluten"]),
        ("assets/rbi_peanut.jpg", ["fast peanut"]),
        ("assets/rbi_aflatoxin.jpg", ["aflatoxin b1"]),
        ("assets/rbi_gliadin.jpg", ["quick gliadin"]),
        ("assets/rbi_gmo.jpg", ["gmo screen plus"]),
        ("assets/euro_tetracycline.jpg", ["tetracycline"]),
        ("assets/premitest25.jpg", ["premi®test", "premi® test", "premi test", "premi®test urin", "premi test urin"]),
        ("assets/tanbead_maelstrom.png", ["maelstrom 4800"]),
    ]
    for image, keywords in specific_rules:
        if any(keyword in haystack for keyword in keywords):
            return image

    if not allow_family_matches:
        return ""

    family_rules = [
        ("assets/euro_tetracycline.jpg", ["europroxima"]),
        ("assets/rbi_gliadin.jpg", ["bioavid lateral flow", "bioavid", "rida quick", "rida®quick"]),
        ("assets/rbi_gliadin.jpg", ["sample decolorant", "sample buffer", "probenpuffer", "absorptionspuffer", "absorbent buffer", "cocktail"]),
        ("assets/rbi_peanut.jpg", ["ridascreen fast", "ridafast"]),
        ("assets/rbi_aflatoxin.jpg", ["ridascreen®", "ridascreen "]),
        ("assets/rbi_gluten.jpg", ["surefood", "allergen"]),
        ("assets/rbi_gmo.jpg", ["surefast", "gmo"]),
        ("assets/jonln_elisa_kit.jpg", ["jonlnbio", "jonln"]),
        ("assets/microbiologics_kwikstik.jpg", ["microbiologics", "lyfo disk", "epower"]),
        ("assets/humascope.jpg", ["humascope"]),
        ("assets/hicrome_ecc_agar.png", ["chromogenic agar", "hicrome agar", "agar base"]),
        ("assets/kwik_stik_ecoli.png", ["kwik-stik", "kwik stik"]),
        ("assets/scan500.jpg", ["scan 100", "scan 500", "scan 1200", "scan 300", "scan 4000", "colony counter"]),
        ("assets/interscience_bagmixer.png", ["bagmixer", "dilu", "flexipump", "air ideal"]),
        ("assets/compact_dry_ec.jpg", ["compact dry", "easyplate"]),
        ("assets/sartorius_quintix.jpg", ["quintix"]),
        ("assets/sartorius_cubis.jpg", ["cubis ii", "cubis"]),
        ("assets/sartorius_arium.jpg", ["arium advance", "arium®", "arium ", "smart station"]),
        ("assets/sartorius_moisture_family.jpg", ["анализатор влажности sartorius", "влагомер sartorius", "moisture analyzer ma", "ma-100", "ma-35", "ma-37", "ma-160"]),
        ("assets/tanbead_maelstrom.png", ["tanbead", "maelstrom"]),
    ]
    for image, keywords in family_rules:
        if any(keyword in haystack for keyword in keywords):
            return image

    if brand == "TM Media / HiMedia":
        if any(keyword in haystack for keyword in ["agar", "agarose", "broth", "bouillon", "peptone", "media base", "dehydrated culture media", "chromogenic", "hicrome", "medium"]):
            if not any(blocker in haystack for blocker in ["paper", "бумаг", "лакмус", "indicator", "диск", "disc", "reagent disc", "reagent discs", "strip"]):
                return "assets/hicrome_ecc_agar.png"
        if any(keyword in haystack for keyword in ["compact dry", "easy plate", "easyplate"]):
            return "assets/compact_dry_ec.jpg"

    if brand == "Interscience":
        if any(keyword in haystack for keyword in ["scan 100", "scan 300", "scan 500", "scan 1200", "scan 4000", "colony counter"]):
            return "assets/scan500.jpg"
        if any(keyword in haystack for keyword in ["bagmixer", "dilu", "flexipump", "air ideal"]):
            return "assets/interscience_bagmixer.png"

    return ""


def prettify_slug(slug: str) -> str:
    slug = slug.replace("_", " ").replace("-", " ")
    slug = re.sub(r"\s+", " ", slug).strip()
    if not slug:
        return "Раздел каталога"
    return slug[:1].upper() + slug[1:]


def infer_brand(name: str, category: str, description: str, path_parts: list[str]) -> str:
    haystack = " ".join(
        [
            name.lower(),
            category.lower(),
            description.lower(),
            " ".join(path_parts).lower(),
        ]
    )
    for brand, keywords in BRAND_RULES:
        if any(keyword in haystack for keyword in keywords):
            return brand
    top = path_parts[0] if path_parts else ""
    if top == "ifa_nabory_i_antitela_jonlnbio":
        return "Jonlnbio"
    if top == "allergodiagnostika_sugentech_inc":
        return "Sugentech"
    return ""


def build_product(file_path: Path) -> dict | None:
    rel_path = file_path.relative_to(BASE_DIR)
    if len(rel_path.parts) < 3 or not rel_path.parts[-2].isdigit():
        return None

    text = file_path.read_text("utf-8", errors="ignore")
    name = extract(r'<meta\s+itemprop="name"\s+content="([^"]+)"', text)
    if not name:
        return None

    category = extract(r'<meta\s+itemprop="category"\s+content="([^"]+)"', text)
    description = extract(r'<meta\s+itemprop="description"\s+content="([^"]+)"', text)
    sku = extract(r'<meta\s+itemprop="sku"\s+content="([^"]+)"', text)
    top_dir = rel_path.parts[0]
    section = SECTION_MAP.get(top_dir)
    if not section:
        return None

    category_parts = [part.strip() for part in category.split("/") if part.strip()]
    subcategory = ""
    if len(category_parts) >= 2:
        subcategory = category_parts[1]
    elif len(category_parts) == 1:
        subcategory = category_parts[0]
    else:
        subcategory = prettify_slug(rel_path.parts[-3])

    brand = infer_brand(name, category, description, list(rel_path.parts))
    source_image = extract_source_image(text, rel_path)
    local_image = choose_local_image(
        name,
        brand,
        section["key"],
        subcategory,
        allow_family_matches=not source_image,
    )
    summary = description[:200].strip()
    summary = re.sub(r"\s+", " ", summary)
    if len(description) > 200:
        summary = summary.rstrip(" ,.;:") + "..."

    return {
        "id": sku or rel_path.parts[-2],
        "name": name,
        "section": section["key"],
        "sectionLabel": section["label"],
        "sectionShort": section["short"],
        "sectionIcon": section["icon"],
        "sectionOrder": section["order"],
        "subcategory": subcategory,
        "brand": brand,
        "code": sku or rel_path.parts[-2],
        # Prefer curated local assets when we have them: they are cleaner
        # product shots than the generic/promotional images scraped from pages.
        "image": local_image or source_image,
        "summary": summary,
        "sourcePath": rel_path.as_posix(),
    }


def main() -> None:
    products: list[dict] = []
    seen: set[str] = set()

    for file_path in sorted(BASE_DIR.rglob("index.html")):
        if file_path == BASE_DIR / "index.html":
            continue
        product = build_product(file_path)
        if not product:
            continue
        unique_key = product["sourcePath"]
        if unique_key in seen:
            continue
        seen.add(unique_key)
        products.append(product)

    products.sort(
        key=lambda item: (
            item["sectionOrder"],
            item["subcategory"].lower(),
            item["brand"].lower(),
            item["name"].lower(),
        )
    )

    section_counts = Counter(item["section"] for item in products)
    brand_counts = Counter(item["brand"] or "Без бренда" for item in products)

    data = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "total": len(products),
        "sections": [
            {
                **meta,
                "count": section_counts.get(meta["key"], 0),
            }
            for meta in sorted(SECTION_MAP.values(), key=lambda item: item["order"])
        ],
        "brands": [
            {"name": name, "count": count}
            for name, count in sorted(
                brand_counts.items(),
                key=lambda item: (-item[1], item[0].lower()),
            )
            if name and name != "Без бренда"
        ],
        "products": products,
    }

    OUTPUT_FILE.write_text(
        "window.stolabCatalogData = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";",
        encoding="utf-8",
    )

    print(f"Generated {OUTPUT_FILE} with {len(products)} products")


if __name__ == "__main__":
    main()
