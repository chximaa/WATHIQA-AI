# WATHIQA AI

WATHIQA AI is a privacy-first PDF assistant for the #BuildHybridAI hackathon. Long forms, applications, agreements, and policies bury deadlines, requirements, and changes across pages. WATHIQA brings the original PDF, extracted evidence, and tasks such as summaries and checklists into one browser workspace.

## What it does

- Store, preview, download, and delete PDFs in the local browser library.
- Extract selectable text with PDF.js, including after an offline reload once the production app has cached its files.
- Send a selected PDF to FastAPI for page-by-page text, metadata, pattern-matched facts, and statistics. Send two versions for a readable text diff and page similarity.
- Run summaries, explanations, definitions, document questions, and checklists through Chrome Gemini Nano or Firebase AI Logic. Every result shows its execution source.
- Sign in with email/password or Google for cloud AI and Firestore history. Sync analysis metadata by explicit action. PDFs, excerpts, filenames, questions, and model responses stay out of Firestore.
- Clear browser and Firebase history separately in Privacy Center. Block future cloud AI requests on this browser.

## Run the project

Use Node.js 22.13+ on the 22.x line, Node.js 24.x, or Node.js 26+, npm, and Python 3.11+. The development environment used Node.js 24.22.3 and Python 3.12.14. From the repository root, open two terminals.

**Python API**

```sh
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Frontend**

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```

Open <http://127.0.0.1:5173>. Swagger is at <http://127.0.0.1:8000/docs>. Vite forwards development `/api` requests to Uvicorn. Configure `BACKEND_ORIGIN` to override that proxy, or set the build-time `VITE_API_ORIGIN` for a separately hosted API. Uvicorn reads `WATHIQA_CORS_ORIGINS` from its process environment. On Windows use `.venv\Scripts\python.exe` for the interpreter.

Guest mode includes the library, PDF viewer, browser extraction, the optional Python tools, and on-device AI on compatible Chrome devices. Use the [Firebase setup guide](docs/firebase-setup.md) to enable Authentication, App Check, Firestore, Remote Config, and AI Logic in a Firebase project.

[Manual setup for Windows, Chrome, Firebase, and hosting](docs/MANUAL_SETUP_GUIDE.md) · [Implementation audit](docs/IMPLEMENTATION_AUDIT.md) · [Implementation report](docs/IMPLEMENTATION_REPORT.md)

## Verify

```sh
(cd frontend && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build)
(cd backend && .venv/bin/python -m pytest -q)
```

With Uvicorn running, serve a production build with `npm run preview -- --host 127.0.0.1 --port 4373` inside `frontend` and run `npm run test:browser` in another terminal. Set `WATHIQA_CHROMIUM` to a Chrome or Chromium executable if it differs from `/usr/bin/chromium`. Set `WATHIQA_SCREENSHOTS` to a directory to capture QA screenshots.

The emulator suite uses the real Auth and Firestore SDKs against isolated local services. The hybrid unit suite mocks model result payloads and tests routing, consent, App Check failure, offline behavior, and error handling. See [verification](docs/verification.md) for results and the live model test checklist.

## Architecture and release

| Layer | Implementation |
| --- | --- |
| Browser | React, TypeScript, Vite, Tailwind, React Router, IndexedDB and PDF.js |
| Document API | FastAPI, Uvicorn, Pydantic, PyMuPDF and in-memory analytics |
| Firebase | Auth, Firestore owner-only rules, reCAPTCHA Enterprise App Check, Remote Config and Firebase AI Logic |
| Inference | Chrome-provided Gemini Nano for eligible on-device prompts and Gemini 3.5 Flash-Lite through Firebase AI Logic for cloud runs |

[Architecture and REST API](docs/architecture.md) · [Hybrid routing](docs/hybrid-ai.md) · [Privacy and offline behavior](docs/privacy.md) · [Deployment](docs/deployment.md) · [Hackathon demo plan](docs/demo.md)

**Public demo** — Deployment awaits access to the Firebase project, a backend hosting account, and a GitHub account with publishing access. The release guide contains the deployment commands and post-deploy checks.

## Screenshots

![Dashboard with two synthetic PDFs in the browser library](docs/screenshots/dashboard.png)

[Landing page](docs/screenshots/landing.png) · [Comparison of two sample PDFs](docs/screenshots/comparison.png)

## Limitations and future improvements

- The extraction path is for selectable text. Image-only pages are flagged for OCR. Password-protected PDFs are unsupported by the extraction tools.
- The browser caps text extraction and AI context. A response can use only part of a long document, and AI citations should be checked against the PDF.
- Chrome controls local model availability. Installed assets, hardware, flags, and the Chrome profile determine whether Gemini Nano is usable. Local generation uses individual document-grounded requests.
- Future work includes OCR, tests across more PDF scripts and layouts, and a durable multi-worker analytics store.

## License

First-party source is available under the [MIT License](LICENSE). Third-party dependencies retain their licenses. PyMuPDF is offered under AGPL and commercial terms. Review the applicable obligations before distributing or hosting a PyMuPDF-powered backend. [PyMuPDF licensing](https://pymupdf.readthedocs.io/en/latest/about.html#license)
