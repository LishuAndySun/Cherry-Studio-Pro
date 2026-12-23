# Agent Note: Deprecate the Launchpad surface

Status: proposed

English | [中文](2026-12-23-launchpad-deprecation.zh.md)

## Problem

Launchpad is the default landing surface and a separate route, while app discovery and navigation now live in the sidebar. Standalone release notes duplicate release information already shown by the application updater. Existing tabs and direct URLs may still refer to these routes.

## Proposal

Deprecate the Launchpad page and standalone release-notes route. Open Chat for new tabs, empty-tab recovery and initial landing fallback. Keep both old routes as safe replacement redirects so saved tabs and external links continue to work without destructive preference or tab migrations. Remove user-facing Launchpad and standalone release-notes navigation. Keep release information in update flows and retain the updater. Defer announcement-service removal to B3.2.

## Alternatives considered

- Delete routes and migrate saved tabs: risks losing compatibility and rewrites persisted state.
- Keep Launchpad as fallback: retains a deprecated user-facing entry surface.
- Remove release history entirely: discards useful information attached to application updates.

## Acceptance criteria

- AC1 — New tabs, initial app landing and last-tab closure open Chat (verification: renderer)
- AC2 — Persisted Launchpad tabs and legacy Launchpad/release-note URLs safely redirect to Chat without destructive migration (verification: renderer)
- AC3 — Navigation and builtin assistant route catalog omit deprecated standalone entries while other routes remain available (verification: renderer | unit)
- AC4 — Application update checks, install flow and update-associated release information remain available (verification: renderer | unit)
- AC5 — Scoped tests, lint, type checks and generated assistant manifest checks pass; CI results are reported (verification: unit | docs gate)

## Risks

Saved tabs may hold stale titles and route URLs until opened; redirect must replace history safely. Launchpad preference values remain in storage and must not be interpreted as active navigation. Removing one release-notes entry must not remove updater content or shared announcement infrastructure. This Spec does not authorize removal of the announcement service.
