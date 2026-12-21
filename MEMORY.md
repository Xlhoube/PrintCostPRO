# PrintCost Pro — Project Memory (`MEMORY.md`)

## Current Context
- **Project:** PrintCost Pro
- **Version:** `v4.2.1`
- **Last Updated:** 2026-12-21
- **Stack:** React 19, TypeScript (`strict: true`), Vite, Tailwind CSS v4, Appwrite (Auth / Databases / Teams / Storage / Functions), Lemon Squeezy, Vercel (web hosting), Tauri v2 (Windows desktop), Capacitor (Android).
- **Local Verification Note:** This workspace sits inside Google Drive (`G:\`), where `npm ci` fails with `TAR_ENTRY_ERROR UNKNOWN: unknown error, write`. Automated verification (`npm ci`, `npm run typecheck`, `npm test`, `npm run build`, and Rule 17 post-build secret scan) was executed against an isolated NTFS scratch copy with all `.env*` files excluded.

## Architecture Decisions & Security Log
- `2026-12-21` | **Ponto 1 Security Audit Hardening (`v4.2.1`)** | Fixed 8 critical/high security findings:
  1. `functions/accounting-bridge`: fixed IPv6-mapped IPv4 SSRF bypass (`[::ffff:7f00:1]`), added DNS lookup check (`assertAllowedTargetUrl`), enforced `redirect: 'manual'`, removed `responsePreview` leak, added mandatory Appwrite JWT / `x-appwrite-user-id` auth, CORS origin allowlist, `event` header validation, and 256 KB payload cap.
  2. `workspaces` / `workspace_billing`: added server-only `workspace_billing` collection (`permissions: []`) to stop client-side plan escalation, restricted delete permissions on `workspaces` and team items to `owner`/`admin`, read authoritative billing doc with graceful fallback when unprovisioned, and enforced `validUntil` on `active`/`past_due` Cloud plans in `src/engine/plans.ts`.
  3. Demo Mode paywall bypass: gated the Demo Plan Simulator behind `import.meta.env.DEV`, defaulted demo plan to `'free'`, stopped regenerating fake 14-day Cloud trials in production, and validated `customerPortalUrl` uses `https:`.
  4. `functions/billing-webhook`: validated `workspaceId` regex + `encodeURIComponent`, added cross-tenant `canApplyBillingUpdate` binding check, made variant/status mapping fail-closed, enforced exact `order_created` cycle durations (90/180/365d), required raw body for HMAC, sanitized portal URLs, and added dual-write to `workspace_billing`.
  5. `functions/public-quote-approval` & `session-watchdog`: added `web-push` dependency, validated push endpoints against SSRF, added GET token validation + CORS allowlist + rate limiting + indexed TOCTOU check, enforced `x-appwrite-trigger` in `session-watchdog`, added Appwrite cursor pagination for `/users`, stripped all PII from watchdog HTTP responses, made Apps Script webhook verification fail-closed in docs, and removed deceptive local approval fallback on server errors/409 in `publicQuoteService.ts` & `PublicQuoteView.tsx`.
  6. Client secret hygiene & isolation: restricted `ErrorBoundary` emergency backup to an explicit non-secret allowlist and added reset confirmation; cleared workspace data, cloud caches, and ERP webhook secrets on `handleLogout`; detected future-dated `lastValidatedAt` tampering in `licenseService.ts`; removed `VITE_SUPPORT_WEBHOOK_URL` from `src/services/appwrite/config.ts` (Rule 16); sanitized `logoDataUrl` and `artworkDataUrl` during backup import/normalization.
  7. CSP & CI/CD: added `Content-Security-Policy`, `Strict-Transport-Security`, and `Permissions-Policy` in `vercel.json`; enabled CSP in `src-tauri/tauri.conf.json`; added `permissions: contents: read`, pinned CLI versions, added missing `VITE_LEMONSQUEEZY_*` env vars, and added signed release APK support (labeling unsigned fallback explicitly) in `.github/workflows/build-native.yml`.
  8. Added regression tests across `accountingBridge.test.ts`, `webhook.test.ts`, `publicQuote.test.ts`, `license.test.ts`, `plans.test.ts`, `securityHardening.test.ts`, and `pwa.test.ts`.
  | **Technical Debt:** `workspace_billing` must be provisioned in Appwrite Cloud and the 3 Appwrite Functions redeployed before pushing to production. `session-watchdog` still shares an API key when embedded inside `public-quote-approval` due to Appwrite Free 2-function limit.
  | **Learning:** Always run `Select-String -CaseSensitive` for AWS `AKIA[0-9A-Z]{16}` post-build checks so base64 lookup tables in `html2canvas` do not trigger false positives.

## Open Issues (From Audit — Pending User Decision)
- **Ponto 2 (Technical Debt & Functional Bugs):**
  - Cloud logo `https://` URLs dropped in `printReport.ts` / `quotePdf.ts` and blocked on `/q/:token` due to team-only bucket permissions.
  - Missing `teams.updateMembershipStatus(...)` acceptance flow for team invitations.
  - React 19 `setState` updater side-effect anti-pattern in `App.tsx` and `usePushNotifications.ts`.
  - Loss of advanced machine fields (`inkChannels`, `printModes`, `category`) and quote metadata on backup restore / update.
  - Cutter machine cost (`b.cutter`) missing from `Summary` / HTML reports; `speedM2PerHour` hidden for manual cut machines.
  - `Query.limit(500)` pagination gaps in `workspaceService.ts`; N+1 `syncCatalogToCloud`.
  - Oversized components (`App.tsx` 2.4k lines, `LineItemEditor.tsx` 1.6k lines, `MachinesSettingsModal.tsx` 1.4k lines).
  - Duplicate `functions/session-watchdog/` and `roundMoney`; hardcoded old versions (`printReport.ts`, `supportService.ts`, `og-card.svg`, `APPWRITE_SETUP.md`).
  - Relative URLs in `sitemap.xml` / `robots.txt` and SVG `og:image`.
  - `devDependencies`: `vitest` upgrade needed to address 3 audit advisories (`tinypool`, `@vitest/mocker`); declare `vite` explicitly.
  - Move repository off Google Drive (`G:\`) to a local NTFS path (e.g. `C:\Projetos\Printcost PRO`).
- **Ponto 3 (UI/UX, Accessibility & Browser Verification):**
  - Re-run live Chrome audit (Desktop `1440x900` & Mobile `390x844`) once remote debugging is enabled.
  - Missing `tabular-nums` in `PublicQuoteView`, `BillingModal`, `LandingPage`, `MaterialsModal`, `ShippingModal`, `ClientsView`, and nesting previews.
  - Dark-mode `--text-muted` contrast below WCAG AA; missing button `:focus-visible`; missing modal ARIA/Escape in `BillingModal` & `TeamModal`; nested interactive controls in `QuoteItemsBar`.
  - Loading/error state polish in `PublicQuoteView`, `TeamModal`, `AuthView`, `ErrorBoundary`, and `LineItemEditor`.
  - Hardcoded i18n strings (`NIF:`, `un.`, `ch.`, ink channel names, English `aria-label`s) and minor PT-PT spelling fixes.
