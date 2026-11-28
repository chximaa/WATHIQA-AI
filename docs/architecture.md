# Architecture

```mermaid
flowchart LR
    UI[React workspace] --> IDB[IndexedDB PDF library and analysis history]
    UI --> PDF[PDF.js worker]
    UI -->|Explicit PDF processing action| API[FastAPI and PyMuPDF]
    UI --> Router[AI router]
    Router -->|On-device| Chrome[Chrome Prompt API and Gemini Nano]
    Router -->|Signed-in and consented cloud| AI[Firebase AI Logic Web SDK]
    AI --> Cloud[Gemini cloud model]
    UI --> Auth[Firebase Authentication and App Check]
    UI -->|Explicit metadata sync| DB[Firestore owner-scoped records]
    UI --> RC[Remote Config cloud feature flag]
```

The frontend uses React Router for the landing page, dashboard, library, PDF preview, assistant, comparisons, history, Privacy Center, and settings. Native Chrome preview uses a temporary object URL. PDF.js loads in a separate chunk with a browser worker for text extraction. The production service worker precaches only app assets. The application starts in guest mode when Firebase configuration is absent.

FastAPI owns PDF validation, page extraction, cleanup, rule-based fact matching, diff computation, and request counters. PyMuPDF parsing is serialized within each process. Upload data is held transiently during processing. Small multipart uploads stay in memory and larger ones may be spooled by Starlette. The application closes uploads after processing, and analysis output uses `Cache-Control: no-store`.

## REST endpoints

| Method | Path | Input and result |
| --- | --- | --- |
| GET | `/api/health` | Service health |
| POST | `/api/documents/extract` | Multipart `file`; page text, document metadata, statistics and deterministic facts |
| POST | `/api/documents/metadata` | Multipart `file`; document and file metadata |
| POST | `/api/documents/compare` | Multipart `before` and `after`; text block additions, removals, modifications, positional page similarity and changed fact candidates |
| POST | `/api/documents/clean` | JSON `{"text":"..."}`; normalized text, paragraphs, duplicate count, likely language and facts |
| GET | `/api/analytics/overview` | Process-local request and page counts |

The PDF limit is 20 MiB per file, 300 pages, and 500,000 extracted characters. Comparison reads at most 2,000 blocks per document and displays at most 200 change groups. Similarity percentages measure word-sequence overlap. A replacement group pairs blocks by position. Review the source to judge whether an obligation changed. Pattern-matched dates, amounts and references should be checked against the original. The language classifier returns no language when evidence is weak.

Interactive API schemas are available at `/docs` and `/openapi.json`.
