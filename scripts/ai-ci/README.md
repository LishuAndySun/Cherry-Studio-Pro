# Repository AI batch

The only model credential is supplied to the scheduled job in [ai-batch.yml](../../.github/workflows/ai-batch.yml). AI automation is off unless `AI_CI_ENABLED=true`. CI and desktop QA never need that secret.

Add the `ai:pending` label to an open issue for triage or to a PR for a patch review. Add `ai:advanced` for a decision card on an issue, or `ai:translate` for an English translation of the title and body. The queue uses GitHub labels, so it survives runner restarts. The oldest five items share one JSON request. PR reviews include at most 20 files and 12,000 patch characters. Answers and usage are available as data in the job summary. A task stays pending if it changed during processing, validation failed, or the summary could not be written.

The UTC schedules are 23:00 and 13:00 (08:00 and 22:00 in Japan). Only a first-attempt scheduled run on main during the matching JST hour may send. A delayed run outside that hour fails closed. Each nonempty batch first creates a durable `refs/tags/ai-ci-reservations/YYYY-MM-DD-HHMM` tag pointing to the workflow commit. The two possible tags are the daily counter. Do not delete or move them. A duplicate, permission error, timeout or ambiguous reservation cannot authorize another send. A provider failure consumes its slot. There are no retries, redirects, catch-up requests or fallback providers.

`ai-batch.yml` is the repository automation's sole model API caller. Pro Bot's maintenance operation only validates its GitHub App identity and repository read access; CI and desktop QA do not call a model. Reservation keys use the Japan calendar date, so the 08:00 and 22:00 slots are independent and a delayed run cannot roll into a later hour or date. The scheduler is separate from `ci.yml`; ordinary CI runs on its existing triggers without waiting for either AI batch.

The configured model is `openai/gpt-6-luna`. The only accepted provider is `openai` and `AI_CI_FALLBACK_ENABLED` must be false. Changing a quota variable cannot raise the two-slot limit. Use `OPENAI_API_KEY` only as an Actions secret. The repository does not estimate monetary costs.

Run the offline checks with `node --test scripts/ai-ci/*.test.mjs .github/scripts/pro-bot-provider-client.test.mjs`.
