---
description: CSP check-only update policy and stable release metadata
sources:
  - src/main/services/AppUpdaterService.ts
  - src/main/core/preboot/legacyUpgradeGate.ts
  - resources/csp-release.json
  - electron-builder.yml
---

# CSP Update Checks

CSP checks stable release metadata from the GitHub API for `LishuAndySun/Cherry-Studio-Pro`. Drafts and prereleases are excluded. The client does not download or install updates and does not fall back to upstream binaries. It displays update-specific notes from the matching CSP release.

The build's CSP release version is recorded in `resources/csp-release.json`. When this version is absent or the stable release metadata is unavailable or invalid, availability is unknown. It is not inferred from the upstream Cherry Studio application version. A future stable release must set this field to its CSP version before packaging.

Legacy profile recovery remains available when its existing data location is already known. Automatic legacy bridge installation and upstream installer downloads are disabled. An affected user receives an error while their existing data remains in place.
