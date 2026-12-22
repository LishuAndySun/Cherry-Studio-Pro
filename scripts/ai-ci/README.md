# Model Switch v0.1

AI-assisted CI is disabled by default. Resolve configuration with `resolveModelSwitch` before constructing or sending a provider request.

Configure these GitHub Repository Variables to switch it manually:

- `AI_CI_ENABLED`: `false` by default; set `true` to permit requests.
- `AI_CI_PROVIDER`: only `openai` is accepted. DeepSeek remains disabled pending explicit approval.
- `AI_CI_MODEL`: must be `openai/gpt-6-luna` when OpenAI is enabled.
- `AI_CI_FALLBACK_ENABLED`: `false` by default. Setting it to `true` is rejected before a request because alternate provider/model fallback is unsupported.

Do not put API keys in variables or logs. The actual Pro Bot request path reads `OPENAI_API_KEY` only from a GitHub Actions Secret and passes it to the OpenAI adapter. Spending limits are managed by the OpenAI API platform; this module adds no monetary or daily request quotas. Claude is excluded.
