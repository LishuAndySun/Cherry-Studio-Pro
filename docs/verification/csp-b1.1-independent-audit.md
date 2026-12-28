# CSP B1.1 independent audit

## Scope and verdict

Audited fetched default branch `origin/main` at `3f7b4eaab1ab5d82223a7226f2c17c8480151d20`. Working checkout is `codex/macos-disposable-sandbox-implementation` at `d04306c426`, with pre-existing `.gitignore`, `electron-builder.yml`, sandbox documentation and untracked sandbox scripts. Its source tree derives from this main commit; those user modifications were preserved. Verdict: **PARTIAL**. Core redirects, new tabs, final-tab fallback and updater code are present. Live Mini App controls still advertise Launchpad, and old E2E paths expect the removed UI. Startup selects the first visible sidebar app when present rather than always Chat. No manual E2E was performed.

## Merge and CI

- PASS: PR [#40](https://github.com/LishuAndySun/Cherry-Studio-Pro/pull/40) merged as `68a0dfba5d95dd1261a18a8eb7e41d719d5da4b7`; its CI Gate succeeded; several unselected jobs were skipped.
- PASS: PR [#41](https://github.com/LishuAndySun/Cherry-Studio-Pro/pull/41) merged as `1f16893c18747e400c3fc0bf8146576db9075ae8`, an ancestor of current `origin/main`; its CI Gate and affected test passed. Unselected matrix jobs were skipped. GitHub reports implementation commit `c884dbbb7e` verified.
- Historical screenshots and their descriptions are in `docs/verification/csp-b1.1/`; they are historical evidence, not fresh independent UI testing.

## Acceptance criteria

1. **PARTIAL** — Routes no longer serve the Launchpad page (`src/renderer/routes/app/launchpad.tsx`), but Mini App pin controls still say “Add to Launchpad” and “Remove from Launchpad” (`src/renderer/components/MiniApp/MiniApp.tsx:139`, `src/renderer/pages/miniApps/components/MinimalToolbar.tsx:319`); users can still change the hidden Launchpad pin state. Decide whether to relabel, remove the controls or offer a replacement.
2. **PASS** — `src/renderer/components/layout/AppShellTabBar.tsx:822` opens `/app/chat` with `forceNew`. The `data-launchpad-button` attribute at line 1172 is a misleading legacy selector for this plus button, not evidence of Launchpad navigation.
3. **PARTIAL** — `src/renderer/components/layout/TabsProvider.tsx:29` defaults to Chat, but `src/renderer/windows/main/MainApp.tsx:126` first chooses `getSidebarDefaultLandingUrl`; `src/renderer/utils/sidebar.ts:301` selects the first visible sidebar app. It falls back to Chat only when that lookup returns empty. Verify intended startup behavior for customized sidebar orders; change it only if always-Chat is required.
4. **PASS** — `TabsProvider.tsx:535` constructs `createChatFallbackTab` when no normal tab remains. Tests exercise close and persistence behavior; pinned/detached variants merit explicit acceptance review.
5. **PASS** — `src/renderer/routes/app/launchpad.tsx` throws a replace redirect to Chat. `src/renderer/routes/app/__tests__/legacy-routes.test.ts` covers redirect options; generated `src/renderer/routeTree.gen.ts` retains route as needed for compatibility.
6. **PASS** — `src/renderer/routes/app/release-notes.tsx` redirects to Chat and shares the legacy route test. Generated route remains intentionally for compatibility.
7. **PARTIAL** — Sidebar and Help menu primary entries were removed; `src/renderer/components/layout/__tests__/HelpMenu.test.tsx:154` checks release notes absence. Mini App pin commands still expose Launchpad text, so the broader user-facing surface is not fully removed.
8. **PASS** — `scripts/generate-cherry-assistant-knowledge/generators/manifest.ts:120` excludes both legacy routes; `resources/builtin-agents/cherry-assistant/product-manifest.json` contains Chat and no deprecated route. Manifest test exists at `scripts/generate-cherry-assistant-knowledge/__tests__/manifest.test.ts` (not run in this audit).
9. **PARTIAL** — The obsolete navigation hint was removed in commit `30d935fd62`; `src/renderer/i18n/locales/en-us.json` still has `title.launchpad`, `launchpad.*`, and Mini App Launchpad labels. Some labels are live; others support retained pages/tests. Review each consumer before removal and synchronize all locales.
10. **PASS (code/unit scope)** — `src/renderer/pages/settings/AboutSettings/AboutSettings.tsx`, `src/main/services/AppUpdaterService.ts`, and `src/main/ipc/handlers/app.ts` preserve update/release information. Focused updater tests passed; no live update download or update-dialog end-to-end test was performed.
11. **PARTIAL** — Launchpad/release-notes paths are retained as redirects; `TabsProvider.tsx` restores caches and does not introduce a Launchpad-specific destructive migration. Existing unrelated `migratePinnedTabs` handles library/OpenClaw and transient mini apps. Existing persistence tests pass, but they do not prove all historical user data and route/tab-title combinations; add explicit saved legacy-tab restoration coverage.

## Remaining references and risks

- **FAIL (test maintenance)** — `tests/e2e/regression/helpers/navigation.ts:90`, `tests/e2e/regression/phases/system.test.ts:59`, and `tests/e2e/smoke/launchpadApiGateway.test.ts:41` still expect the removed Launchpad destination. These are stale/incompatible scenarios by inspection, not a claim that an E2E run was performed. Update navigation and assertions to current flows.
- **PARTIAL (retained code)** — `src/renderer/pages/launchpad/LaunchpadPage.tsx` and `src/renderer/pages/releaseNotes/ReleaseNotesPage.tsx` remain along with their unit tests; their old routes import redirect modules instead. Treat as deprecation candidates, not automatically safe to delete: check consumers and shared services first.
- **PARTIAL (visible obsolete action)** — Mini App toolbar and card continue exposing Launchpad pin actions. `src/shared/data/preference/preferenceSchemas.ts` retains `ui.launchpad.app_order`; preserve stored data until an explicit migration policy is approved.
- **PASS (compatibility)** — `src/renderer/routeTree.gen.ts` and `src/main/services/mainWindowNavigation.ts` references to `/launchpad` can support old links and should not be removed merely as a text cleanup.
- **PARTIAL (coverage)** — Legacy redirect tests invoke route handlers; they do not establish full browser history, rendered restored legacy tabs, platform-specific navigation, or actual updater installation behavior. Add focused integration tests and run updated E2E in an approved environment.

## Local verification

- `pnpm test:renderer src/renderer/components/layout/__tests__/TabsProvider.test.tsx src/renderer/components/layout/__tests__/TabsProvider.persist.test.tsx src/renderer/components/layout/__tests__/AppShellTabBar.test.tsx src/renderer/components/layout/__tests__/HelpMenu.test.tsx src/renderer/components/app/__tests__/Sidebar.test.tsx src/renderer/routes/app/__tests__/legacy-routes.test.ts`: **6 files, 137 tests passed**.
- `pnpm test:main src/main/services/__tests__/AppUpdaterService.test.ts src/main/services/__tests__/AppUpdaterService.scheduler.test.ts`: **2 files, 48 tests passed**.
- `pnpm typecheck:web`: exit 0. This command returned unusually quickly; no independent full typecheck is claimed. Vitest printed existing route-generator/Vite configuration warnings.
- Static inspection included route tree, UI, translations, persistence, generator, updater IPC and Git ancestry. Main checkout status was not altered deliberately; user changes remain. No commit, push, merge, paid API call or manual E2E.

## Recommended priorities

1. Resolve live Mini App Launchpad actions and stale regression navigation with owner-approved behavior.
2. Decide whether startup should always land on Chat or honor sidebar order; add corresponding tests.
3. Add integration coverage for persisted legacy tabs, including titles and navigation history; verify updater behavior end to end.
4. Inventory retained pages, localization and preferences for a later approved cleanup; preserve shared updater and user data.

## Follow-up: disposable macOS VM verification

- UTM displayed `CSP-Golden-Fresh-48GiB – Disposable Mode`. The guest ran Cherry Studio 2.2.6. Its `/Applications/Cherry Studio.app/Contents/Resources/app.asar` SHA-256 was `64d6d3d0405253caf96ae70cad59831ed5532ffed6a455401e3b5543ba8bc606`, matching the `app.asar` in the local `artifacts/macos-arm64/Alpha-0.0.1/Cherry-Studio-2.2.6-mac-arm64.zip`. This identifies the packaged core, but does not establish which Git commit built that archive. No claim is made that every file of the installed application matches the archive.
- PASS (observed VM behavior): the plus button opened a Chat tab; closing the only Translate tab recovered to Chat; after quitting and reopening the app, the ordinary Translate and Chat tabs were restored. This does not establish restoration of historical Launchpad or Release Notes tabs.
- PASS (observed VM behavior): the update dialog displayed version 2.2.8 release information and an Install button. Installation was not attempted. The dialog advertises Cherry Studio release information; check the update feed and product ownership before accepting updates in a CSP installation.
- PARTIAL: direct historical URL redirection was not exercised in the guest. The route-handler tests passed, but do not substitute for rendered legacy URLs, external deep links or historical saved-tab restoration. Guest keyboard input did not reliably transmit punctuation or modifier shortcuts in the attempted terminal-based deep-link check, so no malformed command was executed. These scenarios remain open.
- Re-ran `pnpm test:renderer` for `TabsProvider.test.tsx`, `TabsProvider.persist.test.tsx`, and `legacy-routes.test.ts`: **3 files, 53 tests passed**, with Vite configuration and route-generator warnings. `pnpm typecheck:web` exited 0; its unusually quick execution still limits confidence in broad type coverage. `pnpm docs:check` passed before this follow-up was appended.
- Overall verdict remains **PARTIAL**: the observed core flows work, but the existing Mini App Launchpad actions, stale E2E expectations, startup ambiguity, legacy-tab integration gap, package-to-commit provenance, and update-feed ownership require follow-up.

## Follow-up cleanup in progress

The owner-authorized cleanup removes the obsolete pages, Mini App Launchpad controls and official announcement polling in the working tree, while preserving legacy redirects and stored preferences. These changes have not completed the full acceptance gate: the old E2E navigation scenarios still require updates, the upstream merge has not begun, and no new build or VM acceptance test has been performed. The previous packaged-VM observations above apply to the old build, not these uncommitted changes.

## Check-only updater follow-up

The working tree uses the CSP releases API for stable version checks and removes the standalone release-history fetch, official announcement polling, and native upstream releases menu. In-app download and installation are disabled, including the automatic legacy migration bridge. `resources/csp-release.json` currently has no CSP stable version, so the application reports availability as unknown rather than comparing against the upstream application version. Focused updater and migration tests, renderer update tests, full type checks and documentation checks passed. Updated E2E, upstream integration, packaging and VM acceptance remain unverified; earlier audit findings describe the earlier build.

## Upstream integration follow-up in progress

The local upstream integration removes the newly introduced minimal-mode Launchpad dialog and redirects a legacy saved Launchpad shortcut to Chat. The check-only update flow resets stale availability on metadata errors and cannot initiate a download or install. CSP sandbox diagnostics and their translations were restored after upstream removed them. Focused post-integration renderer tests, including the new-tab, legacy-route and sidebar cases, passed; further acceptance and E2E validation remain required. See [the synchronization report](./csp-upstream-synchronization.md) for migration preservation, intermediate-build provenance, security review and workspace incidents. The integration is not yet a committed merge.
