# Hybrid inference

WATHIQA uses Firebase JS SDK 13.4 and imports `getAI`, `GoogleAIBackend`, `getGenerativeModel`, `InferenceMode`, and `InferenceSource` from `firebase/ai`. The installed SDK calls Chrome for eligible on-device inference. The application checks `LanguageModel.availability` with text input and output before choosing a request mode. The model preparation button calls `initializeDeviceModel` after a user interaction, and document tasks call `generateContent` with a bounded text prompt.

| User and runtime state | SDK mode |
| --- | --- |
| Compatible request without cloud consent and a usable Chrome model | `ONLY_ON_DEVICE` |
| Compatible request with per-request cloud consent, signed-in session, online browser, and cloud processing enabled | `PREFER_ON_DEVICE` |
| Detailed summary or user selects cloud, with the same cloud requirements | `ONLY_IN_CLOUD` |
| No authorized execution path | Explain what is unavailable and let the user change the request |

Before an authorized request can use the cloud, the app obtains an App Check token and checks the active Firebase identity. If attestation fails in the hybrid case and Chrome reports an installed model, the app can use on-device-only mode. The app labels a completed result from the SDK's `response.inferenceSource`. The source is separate from the browser's readiness signal. A cancelled or failed request produces no success badge.

The cloud model is explicitly set to `gemini-3.5-flash-lite`. On-device execution uses the model installed by Chrome. The documented API lets Chrome select its installed Gemini Nano runtime. A supported Chrome build with the appropriate Gemini Nano 4 runtime is needed to verify the hackathon’s exact model requirement.

## Browser requirements

Firebase's Web documentation specifies Chrome desktop 139+ and Firebase JS SDK 12.5.0+ for on-device functionality. Follow its Prompt API flag instruction where applicable and use a secure context. Chrome currently documents at least 22 GB free storage on the profile volume and either more than 4 GB VRAM or 16 GB RAM with at least four CPU cores. The initial download needs a suitable connection. Confirm Chrome's runtime and model readiness on the demo system, including `chrome://on-device-internals` where available. Chrome on Android and iOS cannot provide this desktop model.

## Prompt scope

PDF.js extracts selectable page text in the browser. The app requests one result at a time and packages page-labeled excerpts as untrusted data. Questions rank blocks by keyword overlap. Summaries can sample across a long PDF. Page-specific tasks accept a page or an exact passage from it. The application budgets excerpt characters conservatively and tells users when a result relied on partial source text. These limits are application guardrails rather than measured model token limits. The local request declares English text input and output for dependable Chrome compatibility.

[Firebase Web hybrid setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) · [Firebase inference modes and response source](https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options) · [Chrome Prompt API and hardware requirements](https://developer.chrome.com/docs/ai/prompt-api)
