# PAM

## Settings

Every PAM setting is listed in `.env.example` with a one-line comment and a placeholder value. PAM reads its settings from a file named `.env` in the repository root when it starts.

1. Copy the example file:

   ```sh
   cp .env.example .env
   ```

2. Open `.env` and replace the placeholder values with the values for your environment. At least these must be correct:
   - `PAM_SSO_LOGIN_URL` (an absolute https address),
   - `PAM_SUPPORT_MAILBOX` (an email address),
   - `PAM_TLS_TERMINATED_BY_PLATFORM=true` or both `PAM_TLS_CERT_PATH` and `PAM_TLS_KEY_PATH`,
   - `PAM_TEST_MODE=true` unless `PAM_DEPLOYMENT_ENVIRONMENT=production`.

3. Never commit `.env`. It is listed in `.gitignore`; only `.env.example` is kept in the repository and it holds placeholders only.

A variable that is already set in the process environment wins over the value in `.env`, so a deployment's own settings are not replaced by the file.

If a required setting is missing or invalid, PAM lists every such problem at once and then stops without starting. Correct the listed settings and start PAM again.

## Run PAM

```sh
npm install
npm run build
npm start
```

`npm start` runs `dist/server.js`, which reads `.env` from the repository root when the file exists. The database file is set by `PAM_DB_PATH` (default `pam.db`) and the port by `PORT` (default 3000).

## Azure

`prepare-pam-data.ps1` makes a clean copy of the real database and uploads it to the private file share `pam-data`. `deploy-pam.ps1` builds the image on this computer with Podman, pushes it to the registry `ncode6023` and deploys the Container App `pam` with Microsoft sign-in (`-Check` changes nothing). Both are safe to run again. The app runs on a local copy of the database, so changes made in PAM are lost when it restarts. Each start also gives 9 open payment requests fresh dates in that copy and makes the PAM administrators (`-AdminEmails`) extra owners of 2 of them, for testing (`PAM_REFRESH_TEST_REQUESTS`).
