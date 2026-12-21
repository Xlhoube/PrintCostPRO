# PrintCost Pro — Project Memory (`MEMORY.md`)

## Current Context
- **Project:** PrintCost Pro
- **Version:** `v4.2.2`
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

- `2026-12-21` | **Ponto 2 Functional Bugs & Tech Debt (`v4.2.2`)** | Fixed cloud logo compatibility, team invitations, React 19 state updater sync, backup fidelity, cutter reporting, CRM multi-currency, duplicate finishings, cloud pagination/diffing, and stale versions/SEO URLs:
  1. Cloud company logos: `compressLogoFile` now outputs strictly PNG/JPEG (no WebP fallback), `CompanyProfileModal` keeps the compressed raster `dataUrl` for PDF/`/q/:token` reliability, `printReport.ts` accepts safe non-SVG `https://` logos, and `uploadLogoToAppwriteStorage` grants public read (`Role.any()`) with owner/admin write/delete.
  2. Team invitations: added `acceptTeamInvitation` (`teams.updateMembershipStatus`) in `workspaceService.ts` and automatic query-param acceptance flow with i18n banners/toasts in `AuthView.tsx`.
  3. React 19 determinism: refactored `handlePublicQuoteDecisionSync`, `handleSyncQuoteToAccounting`, `handleQuoteStatusChange` (`App.tsx`) and `usePushNotifications.ts` to compute updates outside `setState` updaters and persist notifications via `useEffect`.
  4. Backup & quote fidelity: `normalizeMachineList` preserves `category`, `inkTechnology`, `inkChannels`, `printModes`, `defaultRollMarginMm`; `parseAndMigrateBackup` preserves `publicToken`, `approvedAt`, `approvedByName`, `clientComment`, `accountingSync*`; `handleSaveQuote` preserves `clientComment` & `accountingSync*`; `handlePublishPublicQuote` passes `existingClientComment`; `handleRestoreFileChange` uses restored `payload.preferences.unit`.
  5. Cutter/CNC & reporting: `Summary.tsx` and `printReport.ts` render separate printer and cutter rows (`b.machine` & `b.cutter`, including production sheet); removed `console.error` in `Summary.tsx`; `MachinesSettingsModal.tsx` exposes `speedM2PerHour` for cut machines and cut modes.
  6. CRM, Analytics, Finishings & hooks: `ClientsView.tsx` aggregates won revenue per currency (`tabular-nums`); `AnalyticsDashboard.tsx` syncs `currencyFilter` with global currency unless `'all'`; `calculator.ts` adds `inputIndex` to `FinishingBreakdownItem` so duplicate finishings map accurately in `LineItemEditor.tsx`; artwork upload errors show toast; `useLocalStorage.ts` stores `initialValue` in a ref to stop re-registering `storage` listeners on every render.
  7. Cloud scalability & provisioning: `workspaceService.ts` adds cursor pagination (`listAllDocuments`), serialized per-workspace `syncCatalogToCloud` with payload diffing (`catalogPayloadHashes`), and query fallback for `deleteClientInCloud`/`deleteQuoteInCloud`; `scripts/setup-appwrite.mjs` polls attributes until `available` instead of blind `setTimeout(1500)`.
  8. Tech debt & SEO: replaced stale hardcoded versions (`printReport.ts`, `supportService.ts`, `og-card.svg`, `APPWRITE_SETUP.md`), deduplicated `roundMoney`, updated `sitemap.xml`/`robots.txt` to absolute URLs, bumped version to `v4.2.2`, and added regression tests (`calculator.test.ts`, `migration.test.ts`, `printReport.test.ts`, `support.test.ts`, `pwa.test.ts`).
  | **Technical Debt:** Large components (`App.tsx`, `LineItemEditor.tsx`, `MachinesSettingsModal.tsx`), duplicate standalone `functions/session-watchdog/`, `vitest` major upgrade for devDependencies advisories, and explicit `vite` devDependency remain backlog items.
  | **Learning:** Reusing the isolated NTFS scratch copy keeps `npm ci`, Vitest, and Vite builds fast and reliable while the repository remains on Google Drive.

## Open Issues (From Audit — Pending User Decision)
- **Ponto 3 (UI/UX, Accessibility & Browser Verification):**
  - Re-run live Chrome audit (Desktop `1440x900` & Mobile `390x844`) once remote debugging is enabled.
  - Missing `tabular-nums` in `PublicQuoteView`, `BillingModal`, `LandingPage`, `MaterialsModal`, `ShippingModal`, and nesting previews.
  - Dark-mode `--text-muted` contrast below WCAG AA; missing button `:focus-visible`; missing modal ARIA/Escape in `BillingModal` & `TeamModal`; nested interactive controls in `QuoteItemsBar`.
  - Loading/error state polish in `PublicQuoteView`, `TeamModal`, `AuthView`, `ErrorBoundary`, and `LineItemEditor`.
  - Hardcoded i18n strings (`NIF:`, `un.`, `ch.`, ink channel names, English `aria-label`s) and minor PT-PT spelling fixes.
- **Backlog (Optional Structural Debt):**
  - Split oversized components (`App.tsx`, `LineItemEditor.tsx`, `MachinesSettingsModal.tsx`).
  - Remove/consolidate duplicate standalone `functions/session-watchdog/` once plan tier allows.
  - Upgrade `vitest` to address 3 devDependency advisories (`tinypool`, `@vitest/mocker`) and declare `vite` explicitly.
  - Replace `/og-card.svg` social preview image with PNG/JPG for crawler compatibility.
  - Move repository off Google Drive (`G:\`) to a local NTFS path (e.g. `C:\Projetos\Printcost PRO`).
