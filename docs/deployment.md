# Public deployment

The release is structured for Firebase Hosting plus a Docker-compatible HTTPS host for the FastAPI service. The local test contract uses Node.js 24, Python 3.12, and a compatible desktop Chromium. A public deployment needs control of the Firebase project, a GitHub account or organization, and a backend hosting account.

## Publish the repository

From the repository root with authenticated `gh`:

```sh
gh auth status
git status --short
gh repo create wathiqa-ai --public --source=. --remote=origin --push
```

Keep Firebase environment files and service-account credentials outside Git. Confirm dependency licensing before public distribution or service operation, including PyMuPDF’s AGPL/commercial terms.

## Deploy the API

1. Create a Docker web service on a platform such as Render. Connect the repository and set the service root to `backend`, Dockerfile to `./Dockerfile`, and health check path to `/api/health`.
2. Set `WATHIQA_CORS_ORIGINS=https://YOUR_PROJECT_ID.web.app` before deploying. Append additional custom frontend origins with commas. The image uses the host’s `PORT` or defaults to 8080.
3. Confirm the host accepts about 41 MiB for a comparison request and supports the intended processing timeout. Configure appropriate request-rate limits for the public PDF service.
4. Deploy and save the host’s HTTPS origin.

```sh
curl --fail --show-error https://YOUR_API_HOST/api/health
```

## Deploy Firebase and frontend

1. Complete [Firebase setup](firebase-setup.md) and set `VITE_API_ORIGIN=https://YOUR_API_HOST` in the frontend production environment along with the Web app configuration. Never copy the debug token into this build.
2. Build and deploy.

```sh
(cd frontend && npm ci && npm run build)
npx --yes firebase-tools@15.37.0 login
npx --yes firebase-tools@15.37.0 deploy --project YOUR_PROJECT_ID --only firestore:rules,hosting
```

3. Confirm the hosted workspace opens on a direct route such as `/app/documents` and reports the Python API connected. Test login, App Check enforcement, explicit server extraction, Firestore isolation, and an actual authorized cloud request. Use a compatible Chrome device to verify on-device and offline runs. Record model checks and replace the README’s public-demo status with the real hosted URL.
4. Add the public repository, actual demo URL, screenshots, and English video to Devpost. The release does not submit a Devpost entry automatically.

## Container smoke test

```sh
docker build -t wathiqa-ai-api:local backend
docker run --rm -p 127.0.0.1:8088:8080 wathiqa-ai-api:local
curl --fail http://127.0.0.1:8088/api/health
```

If the builder reaches PyPI through a custom TLS certificate authority, pass its trusted bundle at build time with `--secret id=package_ca,src=/path/to/ca-bundle.crt`. This mount applies during package installation.
