# Agent Note: Disposable macOS test sandbox

Status: proposed

English | [中文](2026-12-23-disposable-macos-sandbox.zh.md)

## Problem

Testing CSP on the host can mix test state with the owner's existing application data. A macOS test environment needs an identifiable baseline and disposable sessions without exposing personal host directories.

## Proposal

Use UTM's Apple Virtualization backend on Apple Silicon. Prepare a clean, stopped golden macOS guest with four vCPUs, 12 GiB RAM, a sparse 32 GiB disk and shared NAT. Disable directory and clipboard sharing and microphone input. Store the golden package outside the repository at the owner-selected location and record its identity and hashes in ignored workspace state. Clone it for each session, start the clone in UTM disposable mode, and delete only a verified managed clone after it stops. Provide explicit start, stop, status, cleanup, capture and integrity checks. Keep source, reports and scripts in the canonical workspace.

## Alternatives considered

- Run tests on the host: mixes test and personal application state.
- Start the golden VM directly in disposable mode: offers less separation from the registered baseline and its metadata.
- Delete by a name prefix alone: risks deleting an unrelated VM or the golden image.

## Acceptance criteria

- AC1 — A clean macOS ARM64 golden VM uses the specified resources and has no host directory or clipboard sharing (verification: manual | unit)
- AC2 — Each session starts as a separately identified disposable clone; normal shutdown removes its session package without modifying the golden image (verification: manual | unit)
- AC3 — Two consecutive real sessions show that application, file, setting and database changes from the first are absent in the second; golden hashes match (verification: manual)
- AC4 — Interrupted shutdown, stale-session recovery, cleanup failures and golden protection are tested; uncertain identities are retained instead of deleted (verification: manual | unit)
- AC5 — Explicit evidence export and scoped documentation explain storage, NAT limits, cleanup recovery and measured disk usage (verification: docs gate | manual)

## Risks

NAT is not a security boundary against all host network services. A stopped watcher or host crash can delay package cleanup; UTM disposable overlays and subsequent recovery must be tested. A 32 GiB guest may not leave enough working space. Never claim isolation or automatic deletion without real guest evidence.
