import re

from app.models import RecognizeResponse
from app.services.spoken_number import (
    WAREHOUSE_QTY_PATTERNS,
    expand_spoken_amounts,
    parse_number_token,
)


def _parse_quantity(text: str, warehouse: str) -> float:
    for pattern in WAREHOUSE_QTY_PATTERNS[warehouse]:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            return parse_number_token(match.group(1))
    return 0.0


def _parse_firm_explicit(text: str) -> str:
    match = re.search(
        r"фирма[:\s]+(.+?)(?=\s+артикул|\s+цена|\s+закуп|\s+(?:\d+|[а-яё]+)\s+(?:в|на)\s+окт|\s+(?:\d+|[а-яё]+)\s+(?:в|на)\s+усп|$)",
        text,
        flags=re.IGNORECASE,
    )
    return match.group(1).strip() if match else ""


def _extract_brand_from_name(name: str) -> tuple[str, str]:
    words = name.split()
    if len(words) < 2:
        return name, ""

    last = words[-1]
    if re.match(r"^[A-Za-z][A-Za-z0-9&.\-]*$", last):
        return " ".join(words[:-1]).strip(), last

    return name, ""


def _strip_segments(text: str) -> str:
    result = text
    for patterns in WAREHOUSE_QTY_PATTERNS.values():
        for pattern in patterns:
            result = re.sub(pattern, " ", result, flags=re.IGNORECASE)
    result = re.sub(
        r"фирма[:\s]+.+?(?=\s+артикул|\s+цена|\s+закуп|$)",
        " ",
        result,
        flags=re.IGNORECASE,
    )
    return re.sub(r"\s+", " ", result).strip()


def _parse_price(text: str) -> float:
    price_match = re.search(
        r"(?:закупочн\w*\s*)?цена[:\s]+(\d+(?:[.,]\d+)?|\d+\s+тысяч\w*|[а-яё]+(?:\s+тысяч\w*)?)",
        text,
        flags=re.IGNORECASE,
    )
    if price_match:
        return parse_number_token(price_match.group(1))

    thousands_match = re.search(
        r"(\d+(?:[.,]\d+)?|[а-яё]+)\s+тысяч\w*",
        text,
        flags=re.IGNORECASE,
    )
    if thousands_match:
        return parse_number_token(thousands_match.group(0))

    return 0.0


def _parse_article(text: str) -> str:
    match = re.search(r"артикул[:\s]+(\S+)", text, flags=re.IGNORECASE)
    if not match:
        return ""
    return match.group(1).strip(",.").strip()[:64]


def _sanitize_article(candidate: str, raw_text: str) -> str:
    parsed = _parse_article(raw_text)
    if parsed:
        return parsed

    article = candidate.strip().split()[0] if candidate.strip() else ""
    if not article:
        return ""

    lower = article.lower()
    if (
        "цена" in lower
        or "октябрьск" in lower
        or "успенск" in lower
        or len(article) > 40
    ):
        return ""

    return article[:64]


def parse_spoken_product(text: str) -> RecognizeResponse:
    cleaned = re.sub(r"\s+", " ", expand_spoken_amounts(text)).strip()
    if not cleaned:
        return RecognizeResponse(product_name="", article="", price=0.0)

    quantity_oct = _parse_quantity(cleaned, "oct")
    quantity_usp = _parse_quantity(cleaned, "usp")
    firm = _parse_firm_explicit(cleaned)
    article = _parse_article(cleaned)
    price = _parse_price(cleaned)

    product_name = cleaned
    if "артикул" in cleaned.lower():
        product_name = re.split(r"артикул", product_name, maxsplit=1, flags=re.IGNORECASE)[0]
    elif article:
        product_name = re.sub(
            re.escape(article),
            "",
            product_name,
            count=1,
            flags=re.IGNORECASE,
        )

    product_name = re.split(r"цена", product_name, maxsplit=1, flags=re.IGNORECASE)[0]
    product_name = re.split(r"закупочн", product_name, maxsplit=1, flags=re.IGNORECASE)[0]
    product_name = _strip_segments(product_name)
    product_name = re.sub(r"\d+(?:[.,]\d+)?\s*р\.?", "", product_name, flags=re.IGNORECASE)
    product_name = re.sub(r"\s+", " ", product_name).strip(" ,.-")

    if not firm:
        product_name, firm = _extract_brand_from_name(product_name)

    return RecognizeResponse(
        product_name=product_name or cleaned,
        article=article,
        price=price,
        firm=firm,
        quantity_oct=quantity_oct,
        quantity_usp=quantity_usp,
    )


def merge_recognize_result(
    ai_result: RecognizeResponse, raw_text: str
) -> RecognizeResponse:
    parsed = parse_spoken_product(raw_text)
    name = ai_result.product_name.strip()
    article = _parse_article(raw_text) or _sanitize_article(ai_result.article, raw_text)
    price = parsed.price if parsed.price > 0 else ai_result.price
    if parsed.price >= 100 and 0 < ai_result.price < 100:
        price = parsed.price
    firm = parsed.firm or ai_result.firm.strip()
    quantity_oct = (
        parsed.quantity_oct if parsed.quantity_oct > 0 else ai_result.quantity_oct
    )
    quantity_usp = (
        parsed.quantity_usp if parsed.quantity_usp > 0 else ai_result.quantity_usp
    )

    lower_name = name.lower()
    use_parsed_name = (
        not name
        or "артикул" in lower_name
        or "цена" in lower_name
        or "октябрьск" in lower_name
        or "успенск" in lower_name
        or (parsed.product_name and len(name) > len(parsed.product_name) + 5)
        or (not article and parsed.article)
    )

    product_name = parsed.product_name if use_parsed_name else name
    if not product_name:
        product_name = parsed.product_name or name

    if not firm and parsed.firm:
        firm = parsed.firm
    elif firm and parsed.firm and firm.lower() in product_name.lower():
        product_name = parsed.product_name

    return RecognizeResponse(
        product_name=product_name,
        article=article,
        price=price,
        firm=firm,
        quantity_oct=quantity_oct,
        quantity_usp=quantity_usp,
    )
