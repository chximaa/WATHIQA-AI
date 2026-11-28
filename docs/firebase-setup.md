# Firebase setup

1. Create or select a Firebase project you control. Add a Web app and copy its Web configuration. Enable Firestore in Native mode in the required region.
2. In Authentication, enable **Email/Password** and **Google**. For Google sign-in, select the project support email. Add the production hosting domain under **Authentication → Settings → Authorized domains**. For development, authorize the local hostname used to open Vite, typically `localhost` or `127.0.0.1`.
3. In Firebase AI Logic, select the **Gemini Developer API** provider. Finish the Firebase console setup and confirm access to `gemini-3.5-flash-lite` and suitable quota. Configure the AI Logic quota for the intended demo traffic.
4. Register the Web app with **App Check** using **reCAPTCHA Enterprise**. Create a website site key with the intended domains, register it against this Web app, and configure enforcement for Firebase AI Logic and Cloud Firestore after verifying real attestation. Review Firebase Authentication’s App Check availability for your project before enabling enforcement there.
5. Copy `frontend/.env.example` to `frontend/.env.local` and populate the Web app values. Leave `VITE_FIREBASE_APP_CHECK_DEBUG=false` for production.
6. In Remote Config, optionally publish a Boolean `cloud_ai_enabled`. The app defaults to true after successful Remote Config initialization. An invalid value or an unsupported Remote Config runtime blocks cloud use. The parameter is a client feature control. App Check, provider quotas, and Firestore rules are configured independently.
7. Deploy the rules from the repository root and verify owner isolation on the target project with a test account.

```sh
npx --yes firebase-tools@15.37.0 login
npx --yes firebase-tools@15.37.0 deploy --project YOUR_PROJECT_ID --only firestore:rules
```

| Variables | Purpose |
| --- | --- |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | Web app configuration |
| `VITE_FIREBASE_APP_CHECK_SITE_KEY` | Public Enterprise site key registered with App Check |
| `VITE_FIREBASE_APP_CHECK_DEBUG` | Dev-only debug mode when set to true |
| `VITE_API_ORIGIN` | HTTPS FastAPI origin for the hosted frontend |

For a localhost dev run with App Check enabled, set the debug flag to true in your local file, open the app, and register the SDK-generated debug token printed by the browser under **App Check → Manage debug tokens**. Reload. Keep that token private and leave it out of the repository. The flag is ignored by production builds.

The Firestore record is `users/{uid}/analysis_history/{id}`. Reads and deletes require the matching Firebase identity. Creates allow only task, reported execution source, and a server timestamp. Updates and unrelated paths are denied. Browser history is separate.

[Firebase Web hybrid setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) · [App Check for Web](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider) · [AI Logic with App Check](https://firebase.google.com/docs/ai-logic/app-check) · [App Check debug provider](https://firebase.google.com/docs/app-check/web/debug-provider)
