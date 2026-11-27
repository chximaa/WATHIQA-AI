from difflib import SequenceMatcher
from threading import Lock

import pymupdf

from .schemas import Change, Comparison, DocumentReport, Fact, Metadata, Page, PageSimilarity
from .text_service import analyze, clean

MAX_BYTES = 20 * 1024 * 1024
MAX_PAGES = 300
MAX_TEXT = 500_000
MAX_DIFF_BLOCKS = 2_000
MAX_CHANGES = 200
_PDF_LOCK = Lock()
pymupdf.TOOLS.mupdf_display_errors(False)
pymupdf.TOOLS.mupdf_display_warnings(False)


class DocumentError(ValueError):
    pass


def parse_pdf(data: bytes, name: str) -> DocumentReport:
    if not data.startswith(b"%PDF-"):
        raise DocumentError("This file does not have a valid PDF header.")
    pages: list[Page] = []
    empty: list[int] = []
    total = 0
    try:
        with _PDF_LOCK, pymupdf.open(stream=data, filetype="pdf") as pdf:
            if pdf.needs_pass:
                raise DocumentError("Password-protected PDFs are unsupported.")
            if pdf.is_repaired:
                raise DocumentError("The PDF is damaged. Export a new copy and try again.")
            if pdf.page_count == 0:
                raise DocumentError("The PDF contains no pages.")
            if pdf.page_count > MAX_PAGES:
                raise DocumentError(f"The PDF exceeds the {MAX_PAGES}-page processing limit.")
            properties = {key: value[:1000] for key, value in (pdf.metadata or {}).items() if value}
            for index, page in enumerate(pdf, 1):
                blocks = page.get_text("blocks", sort=True, flags=pymupdf.TEXTFLAGS_BLOCKS & ~pymupdf.TEXT_PRESERVE_IMAGES)
                text = clean("\n\n".join(block[4] for block in blocks if block[6] == 0))
                total += len(text)
                if total > MAX_TEXT:
                    raise DocumentError("The PDF exceeds the extracted text processing limit.")
                ocr = not text and bool(page.get_image_info())
                if not text and not ocr:
                    empty.append(index)
                pages.append(Page(number=index, text=text, words=len(text.split()), characters=len(text), ocr_required=ocr))
    except (pymupdf.FileDataError, RuntimeError) as error:
        raise DocumentError("The PDF could not be opened or read.") from error
    return DocumentReport(metadata=Metadata(name=name, pages=len(pages), words=sum(p.words for p in pages),
                                             characters=total, empty_pages=empty,
                                             ocr_required=any(p.ocr_required for p in pages), properties=properties),
                          pages=pages, analysis=analyze([(p.number, p.text) for p in pages]))


def different_facts(current: list[Fact], other: list[Fact]) -> list[Fact]:
    known = {(fact.kind, fact.value) for fact in other}
    changes = []
    for fact in current:
        key = (fact.kind, fact.value)
        if key not in known:
            changes.append(fact)
            known.add(key)
        if len(changes) == 50:
            break
    return changes


def compare(before: DocumentReport, after: DocumentReport) -> Comparison:
    old, new = before.analysis.paragraphs, after.analysis.paragraphs
    if not old or not new:
        raise DocumentError("Both PDFs must contain selectable text. Run OCR on image-only PDFs first.")
    if max(len(old), len(new)) > MAX_DIFF_BLOCKS:
        raise DocumentError(f"Comparison supports at most {MAX_DIFF_BLOCKS} text blocks per PDF.")
    sequence = SequenceMatcher(None, [" ".join(p.split()) for p in old],
                               [" ".join(p.split()) for p in new], autojunk=False)
    changes = []
    totals = {"added": 0, "removed": 0, "modified": 0}
    for operation, i, j, k, m in sequence.get_opcodes():
        if operation == "equal":
            continue
        paired = min(j - i, m - k) if operation == "replace" else 0
        segments = [
            ("modified", old[i:i+paired], new[k:k+paired]),
            ("removed", old[i+paired:j], []),
            ("added", [], new[k+paired:m]),
        ]
        for kind, left, right in segments:
            if left or right:
                totals[kind] += max(len(left), len(right))
                changes.append(Change(kind=kind, before=left, after=right))
    page_scores = []
    for index in range(max(len(before.pages), len(after.pages))):
        score = None
        if index < min(len(before.pages), len(after.pages)):
            a, b = before.pages[index], after.pages[index]
            if not a.ocr_required and not b.ocr_required:
                score = round(SequenceMatcher(None, a.text.split(), b.text.split()).ratio(), 4)
        page_scores.append(PageSimilarity(page=index + 1, similarity=score))
    similarity = SequenceMatcher(None, before.analysis.text.split(), after.analysis.text.split()).ratio()
    return Comparison(added_facts=different_facts(after.analysis.facts, before.analysis.facts),
                      removed_facts=different_facts(before.analysis.facts, after.analysis.facts),
                      similarity=round(similarity, 4), changes=changes[:MAX_CHANGES],
                      truncated=len(changes) > MAX_CHANGES, pages=page_scores,
                      incomplete=before.metadata.ocr_required or after.metadata.ocr_required, **totals)
