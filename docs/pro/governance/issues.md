# Issue Governance

This policy applies to Cherry Studio Pro. Upstream Cherry Studio retains its own governance.

## Intake and triage

Use the appropriate issue form: Bug Report, Feature Request, Development Task, or Infrastructure Task. Search for duplicates first. Never disclose credentials or private data in public issues; report security vulnerabilities privately.

Maintainers review new issues marked `status: triage`, clarify scope and acceptance criteria, and assign labels.

## Classification

- Type: choose one primary `type:` label.
- Priority: choose one `priority:` label after triage.
- Status: use at most one `status:` label.
- Scope: apply `scope: pro` or `scope: upstream` as appropriate; both may apply.
- Assignee: assign an owner when work begins.

| Priority | Meaning |
| --- | --- |
| P0 | Critical failure, security concern, or complete development blocker |
| P1 | Important work for the current development cycle |
| P2 | Normal planned work |
| P3 | Low-priority improvements or longer-term suggestions |

## Lifecycle

1. Created: submit a clear issue using the relevant form.
2. Triage: clarify requirements, scope, priority, and acceptance criteria.
3. In progress: assign an owner and replace the triage label with `status: in-progress`.
4. Blocked: replace the current status with `status: blocked` and document the blocker. Restore the appropriate status when resolved.
5. Review and verification: link the pull request, review changes, and verify acceptance criteria. Use the PR review state rather than a separate review label.
6. Closed: close after acceptance, remove active status labels, and record the outcome. For duplicates or declined work, record the reason and use the relevant existing label.

## Pull request linkage

Reference the issue in the PR description (for example, `Refs #10`). Use `Closes #10` when the PR is intended to resolve the issue. GitHub automatic closing normally occurs when the change reaches the default branch, main.

Development PRs target develop. After integration into develop and successful acceptance checks, maintainers may close the issue manually and record that the change is not yet released. Stable changes reach main through a pull request.

## Completion criteria

- Agreed acceptance criteria are met.
- Relevant tests or verification checks are recorded.
- Related PRs and dependencies are linked.
- Remaining work is documented separately.
- Release status is not confused with development completion.

Keep roadmap and daily planning separate from concrete GitHub issues.
