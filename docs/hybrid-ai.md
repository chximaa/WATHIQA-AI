# Hybrid inference

WATHIQA routes one analysis request to one engine. Chrome's native Prompt API handles on-device execution, including guest mode. The official Firebase AI Logic Web SDK handles cloud execution with the Gemini Developer API provider and the configured `gemini-3.5-flash-lite` model.

| Selection | Behavior |
| --- | --- |
| On-device only | Runs through the Chrome Prompt API after the installed text model reports availability. |
| On-device first | Chooses the installed Chrome model when available. Without one, the router can choose cloud before dispatch only after per-request consent, sign-in, App Check and the privacy checks. |
| Cloud only | Uses `ONLY_IN_CLOUD` after the same authorization checks. |
| Local error or cancellation | The local session is released. A new cloud run requires a separate approved request. |

For model setup, the app uses Chrome's `LanguageModel.availability`, `create`, and `downloadprogress`. Local analysis uses a session for a single prompt, checks the context budget when Chrome exposes it, passes the abort signal, and destroys the session after use. Cloud analysis uses `getAI`, `getGenerativeModel`, and `generateContent`. It accepts a cloud result only when `response.inferenceSource` confirms that execution source. The local result identifies the Chrome Gemini Nano runtime without claiming a specific model revision.

PDF.js extracts selectable text locally. Prompts contain bounded page-labeled excerpts and treat PDF text as untrusted evidence. The result stores cited page IDs within the supplied excerpt set and removes emitted page markers that target pages outside it. A citation establishes the referenced page was supplied. Review the page to verify the claim.

See the [manual setup guide](MANUAL_SETUP_GUIDE.md) for browser preparation and live model verification.

[Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) · [Firebase AI Logic Web](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) · [Firebase result source](https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options)
