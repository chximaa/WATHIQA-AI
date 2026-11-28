# WATHIQA AI manual setup

Guest mode requires Node.js, Python for the optional PDF API, and a browser. Live on-device AI requires a supported Chrome device. Firebase setup is needed for account features, metadata sync, and cloud AI.

## A. Chrome and Gemini Nano

1. On your computer, open `chrome://settings/help`. Update to the latest desktop Google Chrome. The native web API is documented from Chrome 138. Use current stable Chrome for the hackathon and verify the installed Gemini Nano runtime. Google Chrome on Windows 10/11, macOS 13+, supported Linux, and eligible Chromebook Plus devices can offer the Prompt API.
2. Confirm at least 22 GB free on the Chrome profile volume, an unmetered connection for the download, and either more than 4 GB of GPU VRAM or at least 16 GB RAM and four CPU cores. Open the app at `http://127.0.0.1:5173` locally or at its HTTPS address.
3. In **AI Assistant**, look at the model status. If Chrome can download it, click **Prepare on-device model** and wait until Chrome reports the model is available. If necessary, see the release-specific instructions in Chrome and Firebase's official guides. Current Chrome versions can expose the API without changing flags.
4. Choose **On-device only**, open a synthetic PDF with selectable text, and run a concise summary. Expect a completed result labeled **On-device AI · Chrome Gemini Nano** with source pages. Check `chrome://on-device-internals` if the browser provides it to confirm the installed runtime. After a production app load and model installation, repeat with the browser offline.
5. If the app reports unavailable, verify the browser version, disk space, OS, hardware, and managed Chrome policies. If preparation is refused, click the preparation button in the active tab. If the request exceeds Chrome's context, choose a shorter passage. Chrome does not report a specific model version in the application's Prompt API response.

[Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) · [Chrome hardware requirements and model download](https://developer.chrome.com/docs/ai/get-started) · [Firebase Web browser requirements](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started)

## B. Firebase Console

Use a Firebase project you control. Keep test and production configuration separate when possible. Complete the following while signed in to the Firebase console.

| Service | Where and what to do | Expected result and common errors |
| --- | --- | --- |
| Project and Web app | **Add project** or select your project. In **Project settings → Your apps**, choose **Web**, register WATHIQA AI, and copy the four Web configuration values listed below. | The project lists a registered Web app. Keep fields from the same app and project. |
| Email and password | **Build → Authentication → Sign-in method → Email/Password → Enable**. In the app's **Settings**, register a test account, sign out, and sign in again. | The test user appears under **Authentication → Users**. If the app says the operation is disabled, recheck the provider and project ID. |
| Google sign-in | In **Authentication → Sign-in method** enable **Google** and select a project support email. Under **Settings → Authorized domains**, add the development host you actually use and the HTTPS app's hostname. | The popup completes and WATHIQA shows the signed-in account. For an unauthorized domain or blocked popup, check the exact hostname and browser popup settings. |
| Firestore | **Build → Firestore Database → Create database**. Choose a suitable location and Native mode. Apply the repository's `firestore.rules` using the command below. | A signed-in user can sync metadata and load their records. Check that a second account cannot access those records and that the stored fields are only `task`, `source`, and `createdAt`. A permission error can indicate unpublished rules, the wrong project, or missing App Check. |
| Firebase AI Logic | Open **Firebase AI Logic** and finish its console onboarding with the **Gemini Developer API** provider. Confirm access and quota for `gemini-3.5-flash-lite`. | A signed-in user can select **Cloud only**, consent to a synthetic request, and receive a **Cloud AI** result. If it fails, verify provider setup, model availability, quota, and App Check before retrying. |
| App Check | Create a reCAPTCHA Enterprise **Website** key for the intended hostnames. Under **App Check → Apps**, register the Web app with the site key. After checking request metrics, enable enforcement for **Cloud Firestore** and **Firebase AI Logic**. Review Authentication enforcement support in your project before activating it. | Test history and cloud AI from the intended host. If tokens fail, check the enterprise key, domain and registration. For local development only, use the debug procedure below. |
| Remote Config | Optionally add a Boolean parameter named `cloud_ai_enabled` under **Remote Config**. Set its project value to `true` or `false` and publish it. | A fresh authenticated session with the activated `false` value cannot submit cloud requests. If the result appears stale, test in a fresh profile and allow for the Remote Config fetch interval. The browser privacy block remains independent. |

From the repository root in PowerShell, authenticate and apply the reviewed rules to the exact project:

```powershell
npx.cmd --yes firebase-tools@15.37.0 login
npx.cmd --yes firebase-tools@15.37.0 deploy --project YOUR_PROJECT_ID --only firestore:rules
```

For a localhost development build, set `VITE_FIREBASE_APP_CHECK_DEBUG=true` in `frontend/.env.local` only if needed. Restart Vite, open the app's **Settings**, find the SDK-generated debug token in the browser console, and register it in **App Check → Apps → Manage debug tokens**. Reload. Keep the token private and revoke it when finished. Deployment builds ignore the debug switch.

[Firebase AI Logic Web setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) · [App Check for Web](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) · [App Check debug provider](https://firebase.google.com/docs/app-check/web/debug-provider)

## C. Environment variables

From the repository root, copy the frontend example once:

```powershell
Copy-Item .\frontend\.env.example .\frontend\.env.local
```

| Variable | Value and verification |
| --- | --- |
| `BACKEND_ORIGIN` | Optional Vite dev and preview proxy target. Use `http://127.0.0.1:8000` for the local API. A proxy error usually means Uvicorn is down or using a different port. |
| `VITE_API_ORIGIN` | Leave blank for Vite's proxy or a same-origin reverse proxy. For separate production hosting use the API's full HTTPS origin without a trailing path. Verify `/api/health` and exact CORS allowlisting. |
| `VITE_FIREBASE_API_KEY` | Firebase Web app `apiKey`. This is public client configuration. Apply Firebase-recommended API restrictions and App Check in the project. |
| `VITE_FIREBASE_AUTH_DOMAIN` | Web app `authDomain`, as a hostname without a scheme. Verify it matches the chosen Firebase project and OAuth setup. |
| `VITE_FIREBASE_PROJECT_ID` | Web app `projectId`. Verify it matches the deployment target. |
| `VITE_FIREBASE_APP_ID` | Web app `appId` from the same registration. |
| `VITE_FIREBASE_APP_CHECK_SITE_KEY` | Public reCAPTCHA Enterprise site key for the Web app. |
| `VITE_FIREBASE_APP_CHECK_DEBUG` | Use `true` only for local Vite development with a registered debug token. Keep `false` elsewhere. |
| `WATHIQA_CORS_ORIGINS` | Backend process environment. Comma-separated exact HTTPS frontend origins in production. Loopback HTTP is allowed for development. A path, wildcard, or non-loopback HTTP causes startup to stop. |
| `PORT` | Optional backend container port supplied by a Docker host. Default 8080. |
| `WATHIQA_CHROMIUM`, `WATHIQA_QA_ORIGIN`, `WATHIQA_SCREENSHOTS` | Optional browser test settings. Set the executable path on Windows. The suite defaults to the production preview at `http://127.0.0.1:4373`. Set a screenshot path only if desired. |

Vite exposes `VITE_*` values in the client bundle. Keep service-account keys, Gemini Developer API secret keys, reCAPTCHA administrative credentials, and App Check debug tokens out of frontend environment files and Git. WATHIQA's Python API needs no Firebase credentials. Restart Vite or rebuild after changes.

## D. Local testing on Windows

Install Node.js 22.13+ on the 22.x line, 24.x, or 26+, Python 3.11+, and Google Chrome. Start from the extracted `wathiqa-ai` folder. Use separate PowerShell terminals for the backend and frontend. The commands use the venv interpreter directly and invoke npm through `npm.cmd`.

**Backend**

```powershell
Set-Location .\backend
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Frontend**

```powershell
Set-Location .\frontend
npm.cmd ci
npm.cmd run lint
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173`. Verify the API at `http://127.0.0.1:8000/api/health` and the workspace with a synthetic PDF. For the browser suite, run `npm.cmd run preview -- --host 127.0.0.1 --port 4373` in a frontend terminal. In a separate frontend terminal:

```powershell
$env:WATHIQA_CHROMIUM = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
Test-Path $env:WATHIQA_CHROMIUM
npm.cmd run test:browser
```

If `Test-Path` returns false, set the variable to the actual installed executable. If `py` is unavailable, install the Python Launcher or use `python -m venv .venv`. If a port is occupied, close the other application or use another port and update `BACKEND_ORIGIN` or `WATHIQA_QA_ORIGIN` as appropriate.

For the local Firebase suite, install Java 21 and run from the project root:

```powershell
npx.cmd --yes firebase-tools@15.37.0 emulators:exec --project demo-wathiqa --only auth,firestore 'npm.cmd --prefix frontend run test:emulators'
```

## E. Deployment

1. On a Docker-compatible platform you control, create a service from `backend/Dockerfile` and set `/api/health` as its health check. Configure exact frontend origins in `WATHIQA_CORS_ORIGINS`, HTTPS, request-rate limits, and a body allowance of about 41 MiB if you offer explicit backend PDF comparisons. Confirm health and extraction with a synthetic file. If CORS fails, inspect the actual browser Origin header and update the allowlist.
2. Set `VITE_API_ORIGIN` to the HTTPS backend origin in the frontend build environment if hosting separately. Set the intended Firebase app variables, turn off debug mode, and complete the Firebase authorized domains and reCAPTCHA Enterprise configuration for the deployed host. Build and deploy from PowerShell using credentials for the intended Firebase project.

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
npx.cmd --yes firebase-tools@15.37.0 deploy --project YOUR_PROJECT_ID --only firestore:rules,hosting
```

3. Open the deployed site and a direct route such as `/app/documents`. Verify HTTPS, Python health, Firebase sign-in, App Check enforcement, and one synthetic request per AI engine. If the frontend still points to your local API, correct the build-time variable, rebuild, and redeploy.

## F. Manual verification checklist

- [ ] **Chrome** — Check model availability in AI Assistant and run an on-device summary with a synthetic PDF. Verify **On-device AI**, a source-page list, and no Firebase inference request in the Network panel.
- [ ] **Firebase console** — Verify a registered Web app, both sign-in providers, Firestore rules, authorized domains, AI Logic provider access, and successful App Check metrics.
- [ ] **Cloud consent** — Sign in, select **Cloud only**, approve one request, and verify **Cloud AI**. The next cloud run must require fresh consent. Toggle the browser block in another tab and verify the next cloud submission is blocked.
- [ ] **Firestore privacy** — Sync one run from **History**. Check the console for its three metadata fields, then delete Firebase history in **Privacy Center** and confirm browser history is still present. Clear browser history separately. Verify a second account cannot load the first account's records.
- [ ] **Hosted smoke test** — Check the HTTPS frontend and API health, then validate an uploaded PDF, an offline reload after caching, and both real AI engines. Use the relevant section above if a setup step fails.
