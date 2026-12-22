from __future__ import annotations

import textwrap
from datetime import datetime, timezone
from typing import List, Tuple


def _pdf_escape(text: str) -> str:
    safe = (
        text.replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
        .encode("latin-1", errors="replace")
        .decode("latin-1")
    )
    return safe


class InstitutionalPDFBuilder:
    """
    Zero-dependency pure-Python PDF 1.4 generator producing clean multi-page
    A4 institutional reports with civic navy header bars, section dividers,
    key-value metadata, wrapped paragraphs, tables, page numbers, and mandatory
    RPL boundary disclaimers.
    """

    PAGE_W = 595.0
    PAGE_H = 842.0
    MARGIN_X = 44.0
    CONTENT_W = PAGE_W - 2 * MARGIN_X

    def __init__(self, title: str, subtitle: str = ""):
        self.title = title
        self.subtitle = subtitle
        self.generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
        self.pages: List[List[str]] = []
        self.y = 0.0
        self._start_page(first_page=True)

    def _start_page(self, first_page: bool = False) -> None:
        cmds: List[str] = []
        # Top civic navy header banner
        banner_h = 68.0 if first_page else 36.0
        cmds.append(f"0.043 0.145 0.271 rg 0 {self.PAGE_H - banner_h:.1f} {self.PAGE_W:.1f} {banner_h:.1f} re f")
        cmds.append("1 1 1 rg")
        if first_page:
            cmds.append(f"BT /F2 15 Tf {self.MARGIN_X:.1f} {self.PAGE_H - 30:.1f} Td ({_pdf_escape('Skill2Qualify — ' + self.title)}) Tj ET")
            sub = self.subtitle or "Turning Experience into Recognised Competencies | RPL Support Record"
            cmds.append(f"BT /F1 9 Tf {self.MARGIN_X:.1f} {self.PAGE_H - 48:.1f} Td ({_pdf_escape(sub[:105])}) Tj ET")
            cmds.append(f"BT /F1 8 Tf {self.PAGE_W - 155:.1f} {self.PAGE_H - 18:.1f} Td ({_pdf_escape('Generated: ' + self.generated_at)}) Tj ET")
        else:
            cmds.append(f"BT /F2 10 Tf {self.MARGIN_X:.1f} {self.PAGE_H - 23:.1f} Td ({_pdf_escape('Skill2Qualify — ' + self.title)}) Tj ET")
        cmds.append("0.067 0.094 0.153 rg")
        self.pages.append(cmds)
        self.y = self.PAGE_H - banner_h - 24.0

    def _ensure_space(self, needed: float) -> None:
        if self.y - needed < 66.0:
            self._start_page(first_page=False)

    def add_notice_box(self, text: str) -> None:
        wrapped = textwrap.wrap(text, width=88)
        box_h = 16.0 + len(wrapped) * 12.0
        self._ensure_space(box_h + 10.0)
        cmds = self.pages[-1]
        y_bottom = self.y - box_h
        cmds.append(f"0.996 0.984 0.922 rg {self.MARGIN_X:.1f} {y_bottom:.1f} {self.CONTENT_W:.1f} {box_h:.1f} re f")
        cmds.append(f"0.85 0.65 0.15 RG 0.6 w {self.MARGIN_X:.1f} {y_bottom:.1f} {self.CONTENT_W:.1f} {box_h:.1f} re S")
        cmds.append("0.573 0.251 0.055 rg")
        ty = self.y - 14.0
        for line in wrapped:
            cmds.append(f"BT /F2 8.5 Tf {self.MARGIN_X + 10:.1f} {ty:.1f} Td ({_pdf_escape(line)}) Tj ET")
            ty -= 12.0
        cmds.append("0.067 0.094 0.153 rg")
        self.y = y_bottom - 14.0

    def add_section(self, heading: str) -> None:
        self._ensure_space(28.0)
        cmds = self.pages[-1]
        cmds.append("0.043 0.145 0.271 rg")
        cmds.append(f"BT /F2 11.5 Tf {self.MARGIN_X:.1f} {self.y:.1f} Td ({_pdf_escape(heading)}) Tj ET")
        cmds.append(f"0.82 0.85 0.90 RG 0.7 w {self.MARGIN_X:.1f} {self.y - 5:.1f} m {self.PAGE_W - self.MARGIN_X:.1f} {self.y - 5:.1f} l S")
        cmds.append("0.067 0.094 0.153 rg")
        self.y -= 20.0

    def add_kv_pairs(self, pairs: List[Tuple[str, str]]) -> None:
        for key, value in pairs:
            val_lines = textwrap.wrap(str(value or "Not provided"), width=66) or ["Not provided"]
            self._ensure_space(len(val_lines) * 13.0 + 4.0)
            cmds = self.pages[-1]
            cmds.append("0.28 0.33 0.41 rg")
            cmds.append(f"BT /F2 9 Tf {self.MARGIN_X:.1f} {self.y:.1f} Td ({_pdf_escape(key + ':')}) Tj ET")
            cmds.append("0.067 0.094 0.153 rg")
            for idx, line in enumerate(val_lines):
                cmds.append(f"BT /F1 9 Tf {self.MARGIN_X + 145:.1f} {self.y - idx * 13:.1f} Td ({_pdf_escape(line)}) Tj ET")
            self.y -= max(15.0, len(val_lines) * 13.0 + 3.0)
        self.y -= 6.0

    def add_paragraph(self, text: str, bold: bool = False) -> None:
        font = "/F2" if bold else "/F1"
        lines = textwrap.wrap(str(text or ""), width=92) or [""]
        self._ensure_space(len(lines) * 13.0 + 6.0)
        cmds = self.pages[-1]
        for line in lines:
            cmds.append(f"BT {font} 9.5 Tf {self.MARGIN_X:.1f} {self.y:.1f} Td ({_pdf_escape(line)}) Tj ET")
            self.y -= 13.0
        self.y -= 5.0

    def add_bullet(self, text: str) -> None:
        lines = textwrap.wrap(str(text or ""), width=86) or [""]
        self._ensure_space(len(lines) * 12.5 + 4.0)
        cmds = self.pages[-1]
        for idx, line in enumerate(lines):
            prefix = "- " if idx == 0 else "  "
            cmds.append(f"BT /F1 9 Tf {self.MARGIN_X + 8:.1f} {self.y:.1f} Td ({_pdf_escape(prefix + line)}) Tj ET")
            self.y -= 12.5
        self.y -= 2.0

    def build_bytes(self) -> bytes:
        total = len(self.pages)
        disclaimer = (
            "Skill2Qualify RPL Support Record — AI-identified skills are unverified potential skills. "
            "Human assessors evaluate competence; official certification authority rests solely with recognised Awarding Bodies."
        )
        for idx, cmds in enumerate(self.pages, start=1):
            cmds.append(f"0.85 0.87 0.90 RG 0.5 w {self.MARGIN_X:.1f} 44 m {self.PAGE_W - self.MARGIN_X:.1f} 44 l S")
            cmds.append("0.39 0.45 0.55 rg")
            cmds.append(f"BT /F1 7.2 Tf {self.MARGIN_X:.1f} 32 Td ({_pdf_escape(disclaimer[:110])}) Tj ET")
            cmds.append(f"BT /F1 7.2 Tf {self.MARGIN_X:.1f} 22 Td ({_pdf_escape(disclaimer[110:])}) Tj ET")
            cmds.append(f"BT /F1 8 Tf {self.PAGE_W - 88:.1f} 26 Td (Page {idx} of {total}) Tj ET")

        # Assemble minimal compliant PDF 1.4 object graph
        objects: List[bytes] = []

        def add_obj(content: bytes) -> int:
            objects.append(content)
            return len(objects)

        font_regular = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
        font_bold = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

        page_obj_ids: List[int] = []
        pages_placeholder_idx = len(objects)
        objects.append(b"")  # placeholder for /Pages
        pages_id = pages_placeholder_idx + 1

        for cmds in self.pages:
            stream_data = "\n".join(cmds).encode("latin-1", errors="replace")
            stream_obj = (
                f"<< /Length {len(stream_data)} >>\nstream\n".encode("latin-1")
                + stream_data
                + b"\nendstream"
            )
            content_id = add_obj(stream_obj)
            page_dict = (
                f"<< /Type /Page /Parent {pages_id} 0 R "
                f"/MediaBox [0 0 {self.PAGE_W:.0f} {self.PAGE_H:.0f}] "
                f"/Resources << /Font << /F1 {font_regular} 0 R /F2 {font_bold} 0 R >> >> "
                f"/Contents {content_id} 0 R >>"
            ).encode("latin-1")
            page_obj_ids.append(add_obj(page_dict))

        kids_ref = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
        objects[pages_placeholder_idx] = (
            f"<< /Type /Pages /Kids [{kids_ref}] /Count {len(page_obj_ids)} >>".encode("latin-1")
        )
        catalog_id = add_obj(f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode("latin-1"))

        out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets: List[int] = [0]
        for idx, obj in enumerate(objects, start=1):
            offsets.append(len(out))
            out.extend(f"{idx} 0 obj\n".encode("latin-1"))
            out.extend(obj)
            out.extend(b"\nendobj\n")

        xref_pos = len(out)
        out.extend(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
        out.extend(b"0000000000 65535 f \n")
        for off in offsets[1:]:
            out.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
        out.extend(
            f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode(
                "latin-1"
            )
        )
        return bytes(out)
