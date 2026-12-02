# JalDrishti Production Deployment Preparation

This document describes a deployment plan; it does not deploy or publish the application. No production credentials should be committed to this repository.

## Recommended architecture

- **Frontend:** Netlify static hosting, publishing `client/`.
- **API:** Render Node.js web service, started with `npm start` from the repository root.
- **Database:** MongoDB Atlas with a dedicated least-privilege application user.
- **Images:** Cloudinary, configured only on the API server.
- **Browser-to-API routing:** Prefer the Netlify `/api/*` proxy in `client/_redirects`. This keeps browser requests on the frontend origin and avoids third-party-cookie restrictions. The API also supports a direct HTTPS origin through `client/runtime-config.json`; direct cross-origin cookies require `SameSite=None; Secure` and can still be blocked by browser privacy settings.

The active redirects intentionally point to the reserved `.invalid` domain. Replace that target in all three rules with the exact Render service origin before publishing. Do not deploy while the placeholder remains.

## Production environment variables

Set these in Render's secret/environment settings, not in source files:

| Variable                                                               | Requirement                                                                                                                                                          |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                             | Required: `production`                                                                                                                                               |
| `PORT`                                                                 | Let Render assign this value; do not hardcode a local port                                                                                                           |
| `CLIENT_ORIGIN`                                                        | Required: exact HTTPS frontend origin, such as `https://your-site.netlify.app`; no path/query                                                                        |
| `COOKIE_SECURE`                                                        | Required: `true`                                                                                                                                                     |
| `MONGODB_URI`                                                          | Required: Atlas connection URI for the intended database                                                                                                             |
| `JWT_SECRET`                                                           | Required: unique, randomly generated secret of at least 32 characters; never reuse a test or example secret                                                          |
| `JWT_EXPIRES_IN`                                                       | Optional; defaults to `24h`                                                                                                                                          |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional as a complete set. If set, all three must be real values. With none configured, image uploads remain unavailable and return a service-unavailable response. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                                        | Bootstrap only; set together temporarily for the one-time admin seed. The production password must be at least 16 characters. Remove both after seeding.             |
| `CITY_BBOX`                                                            | Optional pilot-city bounds in `west,south,east,north` format                                                                                                         |

Never put `JWT_SECRET`, Atlas credentials, or the Cloudinary API secret in `client/runtime-config.json`, Netlify settings exposed to browser code, HTML, or JavaScript. `runtime-config.json` contains only the public API origin:

- Proxy deployment: keep `apiOrigin` empty.
- Direct API deployment: set `apiOrigin` to the exact HTTPS API origin, with no path or credentials. Add that same origin to the static host's `Content-Security-Policy` `connect-src` directive.

## Backend: Render

1. Create a Node.js web service from the repository.
2. Set the root directory to the repository root, build command to `npm ci`, and start command to `npm start`.
3. Use a supported Node.js LTS release (Node.js 20.19+ or newer).
4. Set the environment variables above. `CLIENT_ORIGIN` must match the browser-visible frontend origin exactly, including any custom domain.
5. Set the health-check path to `/readyz`. `/healthz` is a liveness endpoint; `/readyz` returns HTTP 503 unless MongoDB is connected.
6. Confirm the service listens on Render's injected `PORT`; do not change MongoDB or Cloudinary credentials to solve host configuration issues.
7. For admin bootstrap, run the `seed:admin` command once using temporary `ADMIN_EMAIL` and `ADMIN_PASSWORD` values in a protected one-off environment, then remove those variables. Do not run `seed:demo` in production; the script refuses production mode.
8. Run `seed:wards` only if the intended production database needs the idempotent pilot ward records. Review the ward data and target database first.

Production logging omits query strings and does not print error stacks or error messages that may contain connection details. API 5xx responses are generic.

Public registration creates citizen accounts only; admin access must be bootstrapped explicitly with the protected seed command. Rate limits currently use the default in-memory store (300 API requests and 10 authentication attempts per IP per 15 minutes). They reset on restart and are per instance; deployments with multiple instances need an edge limiter or shared store for global enforcement. No Redis/shared store is configured by this preparation.

## Frontend: Netlify or equivalent

1. Publish the `client/` directory as a static site; there is no frontend build step.
2. Replace `replace-with-your-render-service.invalid` in `client/_redirects` with the exact Render service origin. The rules proxy `/api/*`, `/healthz`, and `/readyz`.
3. Keep `client/runtime-config.json` set to `{"apiOrigin":""}` when using the proxy.
4. Preserve the supplied `client/_headers` security headers. If using a direct API origin instead of the proxy, add only that exact HTTPS origin to `connect-src`.
5. Add the chosen Netlify domain (and any custom frontend domain actually in use) to the API's `CLIENT_ORIGIN`. A domain change requires updating the API setting.
6. Enable HTTPS and verify that the static host applies `_headers`, `_redirects`, and `Cache-Control: no-store` for `/runtime-config.json`.

Equivalent static hosts must provide the same HTTPS, security-header, API-proxy (or direct-origin), and no-store behavior.

## MongoDB Atlas

1. Use a dedicated database user for JalDrishti with read/write access only to the application database; do not use an Atlas owner account.
2. Add the service's approved outbound IP addresses to the Atlas network access list. If the hosting plan cannot provide stable egress addresses, evaluate the provider's documented networking options before opening access; do not leave broad `0.0.0.0/0` access as a permanent setting.
3. Use the existing intended database and URI; validate the database name and network access without resetting or migrating data.
4. Store the URI only in Render's protected environment settings. Verify `/readyz` reports a connected database after startup.

## Cloudinary

1. Use a dedicated Cloudinary project/account for the deployment environment.
2. Store the cloud name, API key, and API secret only in Render's protected environment settings.
3. Never expose the API secret to the browser. Confirm signed-upload and metadata-verification flows using a staging image before enabling real production uploads.
4. If valid staging credentials are unavailable, image uploads have not been verified and remain a deployment blocker for that feature.

## Staging verification checklist

Use staging accounts and a staging database only. Do not use real citizen accounts or destructive operations.

- [ ] Frontend loads over HTTPS; static security headers are present.
- [ ] `/healthz` reports liveness and `/readyz` reports database readiness.
- [ ] API requests work through the proxy, or through the configured direct HTTPS API origin.
- [ ] Allowed frontend origin succeeds with credentials; an unrelated origin is rejected.
- [ ] Citizen and admin login/logout work; cookies are HttpOnly, Secure, and `SameSite=None`.
- [ ] Refresh retains authentication, and unauthorized/admin-only requests return the expected status.
- [ ] Citizen complaint submission, admin status change, analytics, and map APIs work with staging records.
- [ ] Upload validation rejects invalid metadata; verify actual Cloudinary uploads only with valid staging credentials.
- [ ] Rate limits and CSRF/origin protection behave as expected.
- [ ] Restart the Render service and confirm it returns to ready without manual data changes.
- [ ] Confirm application logs contain no secrets, request query values, or production stack traces.

No Atlas connection, production-cookie browser test, or real Cloudinary upload is claimed as verified by this preparation work.

## Rollback

1. Stop promotion and preserve the current environment settings; do not print or copy secrets into tickets or logs.
2. Use the hosting provider's dashboard to restore the previous known-good Render deployment and Netlify deployment.
3. If only configuration changed, restore the previous values from the organization's secret manager and redeploy; never put the old values in source control.
4. Do not roll back by deleting or resetting Atlas data. No destructive migration is part of this deployment plan.
5. Re-run health/readiness and the staging smoke checks before accepting traffic.
