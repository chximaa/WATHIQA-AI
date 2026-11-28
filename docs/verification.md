# Verification and release status

## Local test commands

```sh
(cd frontend && npm ci && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build)
(cd backend && .venv/bin/python -m pytest -q)
```

Run Auth and Firestore against an isolated Firebase demo project. The test harness talks only to the configured loopback emulator ports.

```sh
npx --yes firebase-tools@15.37.0 emulators:exec --project demo-wathiqa --only auth,firestore 'npm --prefix frontend run test:emulators'
```

Start the backend on port 8000 and the built frontend with `npm --prefix frontend run preview -- --host 127.0.0.1 --port 4373`. Run `npm --prefix frontend run test:browser` separately.

## Last verified results

- 25 frontend unit tests, 8 Python tests, 3 Firebase emulator and SDK checks, and 2 Chromium end-to-end flows passed. The guest AI browser flow used a simulated Prompt API.
- ESLint, Prettier verification, strict TypeScript checking, and the Vite production build passed.
- The Dockerized API returned HTTP 200 for health and extracted the expected text from a synthetic PDF.
- Chromium 156 reported its on-device text model unavailable. Zero live Gemini runs were performed. The Firebase CLI could not authenticate, and GitHub rejected the available token.

## Verification matrix

| Feature | Verification |
| --- | --- |
| Landing page, navigation, library, IndexedDB, preview and removal | Frontend unit and Chromium integration tests |
| Explicit Python extraction, metadata, text cleanup, comparison and API activity | Pytest and Chromium integration tests against FastAPI |
| Scanned or broken PDFs, oversized requests, page references and normalization | Pytest |
| Offline app reload, persisted cloud block and in-browser PDF text extraction | Chromium end-to-end test with the production service worker |
| Firebase Authentication email registration, sign-out and sign-in | Auth emulator using the real Firebase SDK |
| Google sign-in | Implemented. Live OAuth awaits project access and authorized domain configuration |
| Firestore owner reads, writes and deletes; cross-user denial and field restrictions | Local Firestore emulator |
| reCAPTCHA Enterprise App Check | Provider wired. Unit tests verify the cloud path stops on failed attestation. Production attestation and enforcement await Firebase configuration |
| Firebase Remote Config | Wired with a local default. Live project flag verification is pending |
| Firebase AI Logic model setup | Real SDK constructs the model in a local integration test. The unit suite mocks model responses when testing routing and failure states |
| Actual Gemini Nano 4 inference | Pending. Requires desktop Chrome with the qualifying model installed and available |
| Actual Gemini Cloud inference | Pending. Requires Firebase configuration, App Check, a signed-in user and Gemini model access |
| Public hosting and GitHub | Deployment configuration and local repository prepared. Publishing credentials were unavailable |

## Live model acceptance checks

1. Use a short synthetic, selectable-text PDF. Confirm Firebase sign-in, App Check in the intended browser, and availability of the configured cloud model. Keep the network panel open to observe destinations.
2. On supported Chrome hardware, verify the installed model in Chrome. In AI Assistant, prepare the model if required. Choose a concise summary, keep cloud consent unchecked, and generate. Record a real result with the app’s `on_device` label. Repeat offline after the production shell cache and model are ready.
3. Reconnect, select Cloud only, approve this request, and generate. Record a real result with SDK source `in_cloud`. After it finishes, confirm the consent checkbox is clear.
4. On a browser where the on-device model is unavailable, select On-device first. With consent checked for that run, verify the router chooses Firebase AI Logic and the SDK reports cloud execution. Repeat without checking consent and verify there is no cloud model request.
5. Disable Cloud AI in Privacy Center and verify cloud requests cannot run. Verify source badges appear only for completed results.

Record browser and SDK versions, the observed model availability, the returned execution source, and the test date. Use dummy documents when capturing a demo or sharing logs.
