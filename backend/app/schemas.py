from typing import Literal
from pydantic import BaseModel, Field


class CleanInput(BaseModel):
    text: str = Field(max_length=500_000)


class Fact(BaseModel):
    kind: Literal["date", "deadline", "email", "url", "phone", "reference", "number"]
    value: str
    page: int | None = None


class TextReport(BaseModel):
    text: str
    paragraphs: list[str]
    duplicate_paragraphs: int
    language: Literal["ar", "en", "fr"] | None
    facts: list[Fact]


class Page(BaseModel):
    number: int
    text: str
    words: int
    characters: int
    ocr_required: bool


class Metadata(BaseModel):
    name: str
    pages: int
    words: int
    characters: int
    empty_pages: list[int]
    ocr_required: bool
    properties: dict[str, str]


class DocumentReport(BaseModel):
    metadata: Metadata
    pages: list[Page]
    analysis: TextReport


class Change(BaseModel):
    kind: Literal["added", "removed", "modified"]
    before: list[str]
    after: list[str]


class PageSimilarity(BaseModel):
    page: int
    similarity: float | None


class Comparison(BaseModel):
    similarity: float
    added: int
    removed: int
    modified: int
    changes: list[Change]
    added_facts: list[Fact]
    removed_facts: list[Fact]
    truncated: bool
    pages: list[PageSimilarity]
    incomplete: bool


class Overview(BaseModel):
    extracted: int
    compared: int
    pages_processed: int
