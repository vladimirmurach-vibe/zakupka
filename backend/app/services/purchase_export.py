import io
import re
import zipfile
from datetime import datetime

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt

from app.models import Purchase, PurchaseItem

TABLE_HEADERS = [
    "№",
    "Закуп",
    "Артикул",
    "Описание товара",
    "Октяба",
    "Успен",
    "Цена",
]
# Widths in fiftieths of a percent (5000 = 100%): 5/8/18/40/7/7/15
COL_WIDTHS_PCT = [250, 400, 900, 2000, 350, 350, 750]
CELL_MARGIN_LEFT_TWIPS = 90  # ~6px
PARAGRAPH_INDENT_TWIPS = 90


def _format_export_num(value: float | None) -> str:
    if value is None:
        return ""
    rounded = round(float(value), 2)
    if rounded == int(rounded):
        return str(int(rounded))
    return str(rounded).replace(".", ",")


def _format_qty(value: float) -> str:
    if not value:
        return "—"
    return _format_export_num(value)


def _item_description(item: PurchaseItem) -> str:
    parts: list[str] = []
    if item.product_name:
        parts.append(item.product_name.strip())
    if item.firm:
        parts.append(item.firm.strip())
    if item.supplier_article:
        parts.append(item.supplier_article.strip())
    if item.description:
        parts.append(item.description.strip())
    return " ".join(parts)


def _item_price_cell(item: PurchaseItem) -> str:
    if item.discount_price is not None:
        return (
            f"{_format_export_num(item.discount_price)} / "
            f"{_format_export_num(item.sale_price)}"
        )
    return _format_export_num(item.sale_price)


def _is_clearance_item(item: PurchaseItem) -> bool:
    return item.discount_price is not None and item.discount_price > 0


def _purchase_export_label(purchase: Purchase) -> str:
    label = re.sub(r"^Закупка\s*", "", purchase.title, flags=re.IGNORECASE).strip()
    return label or str(purchase.id)[-6:]


def _format_export_date(dt: datetime) -> str:
    return dt.strftime("%d.%m.%Y")


def _safe_filename(title: str) -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\n\r]', "_", title).strip()
    return cleaned[:80] or "zakupka"


def _set_cell_width_pct(cell: object, pct: int) -> None:
    tc = cell._tc  # type: ignore[attr-defined]
    tc_pr = tc.get_or_add_tcPr()
    tc_w = OxmlElement("w:tcW")
    tc_w.set(qn("w:w"), str(pct))
    tc_w.set(qn("w:type"), "pct")
    tc_pr.append(tc_w)


def _set_cell_margin_left(cell: object, twips: int = CELL_MARGIN_LEFT_TWIPS) -> None:
    tc = cell._tc  # type: ignore[attr-defined]
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = OxmlElement("w:tcMar")
    left = OxmlElement("w:left")
    left.set(qn("w:w"), str(twips))
    left.set(qn("w:type"), "dxa")
    tc_mar.append(left)
    tc_pr.append(tc_mar)


def _set_paragraph_indent(paragraph: object, twips: int = PARAGRAPH_INDENT_TWIPS) -> None:
    p_pr = paragraph._p.get_or_add_pPr()  # type: ignore[attr-defined]
    ind = OxmlElement("w:ind")
    ind.set(qn("w:left"), str(twips))
    p_pr.append(ind)


def _write_cell(cell: object, text: str, *, bold: bool = False, col_idx: int) -> None:
    cell.text = ""  # type: ignore[attr-defined]
    paragraph = cell.paragraphs[0]  # type: ignore[attr-defined]
    _set_paragraph_indent(paragraph)
    run = paragraph.add_run(text)
    run.bold = bold
    run.font.size = Pt(10)
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER  # type: ignore[attr-defined]
    _set_cell_width_pct(cell, COL_WIDTHS_PCT[col_idx])
    _set_cell_margin_left(cell)


def _build_department_rows(items: list[PurchaseItem]) -> list[list[str]]:
    if not items:
        return [["", "", "", "Нет товаров", "", "", ""]]
    rows: list[list[str]] = []
    for index, item in enumerate(items, start=1):
        rows.append(
            [
                str(index),
                _format_export_num(item.purchase_price),
                "",
                _item_description(item),
                _format_qty(item.quantity_oct),
                _format_qty(item.quantity_usp),
                _item_price_cell(item),
            ]
        )
    return rows


def _build_department_docx(
    purchase: Purchase,
    department_title: str,
    items: list[PurchaseItem],
) -> bytes:
    export_label = _purchase_export_label(purchase)
    export_date = _format_export_date(purchase.purchase_date)
    trip_title = f"Закупка №{export_label}, дата {export_date}"

    document = Document()
    title_paragraph = document.add_paragraph()
    _set_paragraph_indent(title_paragraph)
    title_run = title_paragraph.add_run(trip_title)
    title_run.bold = True
    title_run.font.size = Pt(10)

    dept_paragraph = document.add_paragraph()
    _set_paragraph_indent(dept_paragraph)
    dept_run = dept_paragraph.add_run(f"Отдел: {department_title}")
    dept_run.font.size = Pt(10)

    document.add_paragraph()

    rows = _build_department_rows(items)
    table = document.add_table(rows=1 + len(rows), cols=len(TABLE_HEADERS))
    table.style = "Table Grid"
    table.autofit = False

    tbl_pr = table._tbl.tblPr
    tbl_w = OxmlElement("w:tblW")
    tbl_w.set(qn("w:w"), "5000")
    tbl_w.set(qn("w:type"), "pct")
    tbl_pr.append(tbl_w)

    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    tbl_pr.append(layout)

    header_cells = table.rows[0].cells
    for col_idx, header in enumerate(TABLE_HEADERS):
        _write_cell(header_cells[col_idx], header, bold=True, col_idx=col_idx)

    for row_idx, row_data in enumerate(rows, start=1):
        row_cells = table.rows[row_idx].cells
        for col_idx, value in enumerate(row_data):
            _write_cell(row_cells[col_idx], value, col_idx=col_idx)

    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def build_purchase_export_zip(
    purchase: Purchase, items: list[PurchaseItem]
) -> tuple[bytes, str]:
    main_items = [item for item in items if not _is_clearance_item(item)]
    sale_items = [item for item in items if _is_clearance_item(item)]
    safe_title = _safe_filename(purchase.title or "zakupka")

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        main_doc = _build_department_docx(purchase, "Основной", main_items)
        archive.writestr(f"Основной_отдел_{safe_title}.docx", main_doc)

        sale_doc = _build_department_docx(purchase, "Распродажа", sale_items)
        archive.writestr(f"Распродажа_{safe_title}.docx", sale_doc)

    zip_name = f"zakupka_{safe_title}.zip"
    return zip_buffer.getvalue(), zip_name
