import re

_WORD_TO_NUM: dict[str, int] = {
    "один": 1,
    "одна": 1,
    "одну": 1,
    "два": 2,
    "две": 2,
    "три": 3,
    "четыре": 4,
    "пять": 5,
    "шесть": 6,
    "семь": 7,
    "восемь": 8,
    "девять": 9,
    "десять": 10,
    "одиннадцать": 11,
    "двенадцать": 12,
    "тринадцать": 13,
    "четырнадцать": 14,
    "пятнадцать": 15,
    "шестнадцать": 16,
    "семнадцать": 17,
    "восемнадцать": 18,
    "девятнадцать": 19,
    "двадцать": 20,
    "тридцать": 30,
    "сорок": 40,
    "пятьдесят": 50,
    "шестьдесят": 60,
    "семьдесят": 70,
    "восемьдесят": 80,
    "девяносто": 90,
    "сто": 100,
    "двести": 200,
    "триста": 300,
    "четыреста": 400,
    "пятьсот": 500,
    "шестьсот": 600,
    "семьсот": 700,
    "восемьсот": 800,
    "девятьсот": 900,
}

_NUMBER_TOKEN = r"(\d+(?:[.,]\d+)?|[а-яё]+)"


def expand_spoken_amounts(text: str) -> str:
    def replace_thousands(match: re.Match[str]) -> str:
        token = match.group(1).lower()
        if token.isdigit():
            return str(int(token) * 1000)
        amount = _WORD_TO_NUM.get(token)
        if amount is not None:
            return str(amount * 1000)
        return match.group(0)

    result = re.sub(r"(\w+)\s+тысяч\w*", replace_thousands, text, flags=re.IGNORECASE)
    return re.sub(r"(\d+)\s+тысяч\w*", lambda m: str(int(m.group(1)) * 1000), result)


def normalize_spoken_number(raw: str) -> float:
    cleaned = raw.strip()
    if not cleaned:
        return 0.0

    compact = re.sub(r"\s+", "", cleaned)

    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+", compact):
        return float(compact.replace(".", ""))

    if re.fullmatch(r"\d{1,3}(?:,\d{3})+", compact):
        return float(compact.replace(",", ""))

    if re.fullmatch(r"\d+,\d{1,2}", compact):
        return float(compact.replace(",", "."))

    try:
        return float(compact.replace(",", "."))
    except ValueError:
        return 0.0


def parse_number_token(raw: str) -> float:
    token = raw.strip()
    if not token:
        return 0.0

    expanded = expand_spoken_amounts(token)
    if expanded != token:
        return normalize_spoken_number(expanded)

    lower = token.lower()
    if lower in _WORD_TO_NUM:
        return float(_WORD_TO_NUM[lower])

    return normalize_spoken_number(token)


def format_spoken_number(raw: str) -> str:
    value = parse_number_token(raw)
    if value <= 0:
        return ""
    if abs(value - round(value)) < 0.001:
        return str(int(round(value)))
    return str(value).rstrip("0").rstrip(".")


WAREHOUSE_QTY_PATTERNS: dict[str, tuple[str, ...]] = {
    "oct": (
        rf"{_NUMBER_TOKEN}\s+штук\w*\s+(?:в|на)\s+октябрьск\w*",
        rf"(?:и\s+)?{_NUMBER_TOKEN}\s+(?:в|на)\s+октябрьск\w*",
        rf"(?:в|на)\s+октябрьск\w*\s+{_NUMBER_TOKEN}",
        rf"октябрьск\w*\s+{_NUMBER_TOKEN}",
        rf"{_NUMBER_TOKEN}\s+(?:шт\.?|штук\w*)\s+(?:в|на)\s+окт\w*",
    ),
    "usp": (
        rf"{_NUMBER_TOKEN}\s+штук\w*\s+(?:в|на)\s+успенск\w*",
        rf"(?:и\s+)?{_NUMBER_TOKEN}\s+(?:в|на)\s+успенск\w*",
        rf"(?:в|на)\s+успенск\w*\s+{_NUMBER_TOKEN}",
        rf"успенск\w*\s+{_NUMBER_TOKEN}",
        rf"{_NUMBER_TOKEN}\s+(?:шт\.?|штук\w*)\s+(?:в|на)\s+усп\w*",
    ),
}
