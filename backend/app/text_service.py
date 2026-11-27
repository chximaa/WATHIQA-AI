import re
import unicodedata
from collections.abc import Iterable
from typing import Literal

from .schemas import Fact, TextReport

DATE = r"(?:\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:,?\s+\d{4})?\b)"
DEADLINE = re.compile(r"\b(?:deadline|due(?: date)?|no later than|submit by|date limite|échéance)\b[^\n]{0,80}?(" + DATE + ")", re.I)
PATTERNS = {
    "date": re.compile(DATE, re.I),
    "email": re.compile(r"\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b", re.I),
    "url": re.compile(r"https?://[^\s<>]+", re.I),
    "phone": re.compile(r"(?<!\w)\+\d(?:[ ()-]*\d){7,14}(?!\d)"),
    "reference": re.compile(r"\b(?:ref(?:erence)?|case|invoice)\s*(?:[:#]\s*|no\.?\s+)([A-Z\d][A-Z\d./-]{2,})\b", re.I),
    "number": re.compile(r"(?:[€$£]\s*\d[\d,.]*|\b\d[\d,.]*\s*(?:%|USD\b|EUR\b|MAD\b|GBP\b))", re.I),
}


def clean(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).replace("\r\n", "\n").replace("\r", "\n")
    text = "".join(c for c in text if c in "\n\t" or unicodedata.category(c) not in {"Cc", "Cf"})
    lines = [re.sub(r"[^\S\n]+", " ", line).strip() for line in text.split("\n")]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def language(text: str) -> Literal["ar", "en", "fr"] | None:
    letters = [c for c in text if c.isalpha()]
    if len(letters) >= 20 and sum("\u0600" <= c <= "\u06ff" for c in letters) > len(letters) * 0.7:
        return "ar"
    words = re.findall(r"[^\W\d_]+", text.casefold())
    counts = {
        "en": sum(word in {"the", "and", "from", "with", "this", "shall", "of"} for word in words),
        "fr": sum(word in {"les", "des", "une", "pour", "avec", "dans", "est", "et"} for word in words),
    }
    best: Literal["en", "fr"] = "en" if counts["en"] >= counts["fr"] else "fr"
    return best if counts[best] >= 4 and counts[best] > min(counts.values()) * 2 else None


def extract_facts(sources: Iterable[tuple[int | None, str]]) -> list[Fact]:
    result: list[Fact] = []
    seen: set[tuple[str, str, int | None]] = set()
    for page, text in sources:
        for kind, matches in [("deadline", DEADLINE.finditer(text)), *((kind, pattern.finditer(text)) for kind, pattern in PATTERNS.items())]:
            for match in matches:
                value = (match.group(1) if kind == "deadline" else match.group()).rstrip(".,;:)")
                if kind == "date" and ("deadline", value, page) in seen:
                    continue
                key = (kind, value, page)
                if key not in seen:
                    seen.add(key)
                    result.append(Fact(kind=kind, value=value, page=page))
                if len(result) >= 300:
                    return result
    return result


def analyze(sources: list[tuple[int | None, str]]) -> TextReport:
    text = "\n\n".join(source for _, source in sources if source)
    paragraphs = re.split(r"\n\s*\n", text) if text else []
    unique = {" ".join(item.casefold().split()) for item in paragraphs}
    return TextReport(text=text, paragraphs=paragraphs, duplicate_paragraphs=len(paragraphs) - len(unique),
                      language=language(text), facts=extract_facts(sources))
