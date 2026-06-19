import json
import logging
import re
import tempfile

from fastapi import APIRouter, File, HTTPException, UploadFile
from openai import OpenAI

from app.core.config import settings
from app.models import RecognizeImageRequest, RecognizeRequest, RecognizeResponse
from app.services.image_recognize import extract_text_from_base64
from app.services.voice_parse import merge_recognize_result, parse_spoken_product

router = APIRouter(tags=["recognize"])
logger = logging.getLogger(__name__)


def _article_to_str(value: object) -> str:
    if value is None or value == "":
        return ""
    if isinstance(value, bool):
        return str(value)
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        if value.is_integer():
            return str(int(value))
        return str(value)
    text = str(value).strip()
    if re.fullmatch(r"\d+\.0+", text):
        return text.split(".", 1)[0]
    return text

RECOGNIZE_PROMPT = (
    "Ты ассистент для парсинга товаров. Извлеки из текста:\n"
    "- product_name: название товара\n"
    "- firm: фирма (если есть)\n"
    "- supplier_article: ТОЛЬКО ПЕРВОЕ СЛОВО ПОСЛЕ «артикул» (например, «12345»), строка в JSON\n"
    "- description: описание (если есть)\n"
    "- purchase_price: закупочная цена (число)\n"
    "- sale_price: цена продажи (если есть, число)\n"
    "- discount_price: цена со скидкой (если есть, число)\n"
    "- quantity_oct: количество на Октябрьский (число, по умолчанию 0)\n"
    "- quantity_usp: количество на Успенский (число, по умолчанию 0)\n\n"
    "Артикул — только одно слово после «артикул», без цены и количества.\n"
    'Пример: «Молоко артикул 12345 цена 5000 10 штук в Успенский и 10 в Октябрьский» → '
    '{"product_name":"Молоко","firm":"","supplier_article":"12345","description":"",'
    '"purchase_price":5000,"sale_price":0,"discount_price":0,"quantity_oct":10,"quantity_usp":10}\n'
    "Верни ТОЛЬКО JSON без пояснений."
)


def _ai_result_from_json(data: dict) -> RecognizeResponse:
    article = data.get("supplier_article", data.get("article", ""))
    price = data.get("purchase_price", data.get("price", 0))
    return RecognizeResponse(
        product_name=str(data.get("product_name", data.get("name", ""))),
        article=_article_to_str(article).split()[0] if _article_to_str(article) else "",
        price=float(price or 0),
        firm=str(data.get("firm", "")),
        quantity_oct=float(data.get("quantity_oct", 0) or 0),
        quantity_usp=float(data.get("quantity_usp", 0) or 0),
    )

VISION_MODELS = ("gpt-4o-mini", "gpt-4o", "gpt-4-vision-preview")


def _mock_recognize(text: str) -> RecognizeResponse:
    return parse_spoken_product(text)


def recognize_text(body: RecognizeRequest) -> RecognizeResponse:
    api_key = settings.BOTHUB_API_KEY or settings.DEEPSEEK_API_KEY
    if not api_key:
        return _mock_recognize(body.text)

    client = OpenAI(
        api_key=api_key,
        base_url="https://openai.bothub.chat/v1",
    )

    try:
        completion = client.chat.completions.create(
            model="deepseek-chat",
            messages=[
                {"role": "system", "content": RECOGNIZE_PROMPT},
                {"role": "user", "content": body.text},
            ],
            response_format={"type": "json_object"},
            temperature=0,
        )
        content = completion.choices[0].message.content
        if not content:
            return _mock_recognize(body.text)
        data = json.loads(content)
        logger.info("DeepSeek recognize JSON: %s", data)
        ai_result = _ai_result_from_json(data)
        merged = merge_recognize_result(ai_result, body.text)
        logger.info(
            "Recognize merged: article=%s oct=%s usp=%s price=%s name=%s",
            merged.article,
            merged.quantity_oct,
            merged.quantity_usp,
            merged.price,
            merged.product_name,
        )
        return merged
    except Exception:
        return _mock_recognize(body.text)


def _to_data_url(image_base64: str) -> str:
    data = image_base64.strip()
    if data.startswith("data:"):
        return data
    raw = data.split(",", 1)[-1] if "," in data else data
    return f"data:image/jpeg;base64,{raw}"


def _parse_recognize_json(content: str, fallback_text: str = "") -> RecognizeResponse:
    if not content:
        if fallback_text.strip():
            return _mock_recognize(fallback_text)
        raise HTTPException(status_code=400, detail="Пустой ответ распознавания")
    data = json.loads(content)
    return _ai_result_from_json(data)


def _recognize_with_vision(image_base64: str) -> RecognizeResponse:
    api_key = settings.BOTHUB_API_KEY or settings.DEEPSEEK_API_KEY
    if not api_key:
        raise HTTPException(
            status_code=400,
            detail="Текст на бирке не распознан. Попробуйте сфотографировать ближе при хорошем свете.",
        )

    client = OpenAI(
        api_key=api_key,
        base_url="https://openai.bothub.chat/v1",
    )
    data_url = _to_data_url(image_base64)
    last_error: Exception | None = None

    for model in VISION_MODELS:
        try:
            completion = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": RECOGNIZE_PROMPT},
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": (
                                    "На фото бирка товара. Извлеки название, артикул и цену."
                                ),
                            },
                            {"type": "image_url", "image_url": {"url": data_url}},
                        ],
                    },
                ],
                response_format={"type": "json_object"},
                temperature=0,
            )
            content = completion.choices[0].message.content or ""
            return _parse_recognize_json(content)
        except HTTPException:
            raise
        except Exception as exc:
            last_error = exc
            continue

    raise HTTPException(
        status_code=400,
        detail="Не удалось распознать бирку. Сфотографируйте крупнее при ярком свете.",
    ) from last_error


def _transcribe_audio(data: bytes, filename: str) -> str:
    api_key = settings.BOTHUB_API_KEY or settings.DEEPSEEK_API_KEY
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="Распознавание голоса недоступно: не настроен API-ключ",
        )

    client = OpenAI(
        api_key=api_key,
        base_url="https://openai.bothub.chat/v1",
    )

    suffix = ".webm"
    if filename.endswith(".mp4") or filename.endswith(".m4a"):
        suffix = ".mp4"
    elif filename.endswith(".wav"):
        suffix = ".wav"
    elif filename.endswith(".ogg"):
        suffix = ".ogg"

    models = ("whisper-1", "whisper-large-v3")
    last_error: Exception | None = None

    for model in models:
        with tempfile.NamedTemporaryFile(suffix=suffix) as temp_file:
            temp_file.write(data)
            temp_file.flush()
            try:
                with open(temp_file.name, "rb") as audio_file:
                    transcript = client.audio.transcriptions.create(
                        model=model,
                        file=audio_file,
                        language="ru",
                    )
                if transcript.text.strip():
                    return transcript.text
            except Exception as exc:
                last_error = exc
                continue

    raise HTTPException(
        status_code=503,
        detail=(
            "Серверное распознавание речи недоступно. "
            "Используйте кнопку «Диктовать» в Chrome по HTTPS."
        ),
    ) from last_error


@router.post("/recognize", response_model=RecognizeResponse)
def recognize_text_endpoint(body: RecognizeRequest) -> RecognizeResponse:
    return recognize_text(body)


@router.post("/recognize-image", response_model=RecognizeResponse)
def recognize_image(body: RecognizeImageRequest) -> RecognizeResponse:
    ocr_text = ""
    try:
        ocr_text = extract_text_from_base64(body.image_base64)
    except Exception:
        ocr_text = ""

    if ocr_text.strip():
        return recognize_text(RecognizeRequest(text=ocr_text))

    return _recognize_with_vision(body.image_base64)


@router.post("/recognize-audio", response_model=RecognizeResponse)
async def recognize_audio(audio: UploadFile = File(...)) -> RecognizeResponse:
    data = await audio.read()
    if not data:
        raise HTTPException(status_code=400, detail="Пустой аудиофайл")

    try:
        text = _transcribe_audio(data, audio.filename or "voice.webm")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail="Не удалось распознать речь. Попробуйте ещё раз.",
        ) from exc

    if not text.strip():
        raise HTTPException(status_code=400, detail="Речь не распознана")

    return recognize_text(RecognizeRequest(text=text))
