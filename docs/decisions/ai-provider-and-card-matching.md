# AI provider and AI card matching (OD-43, Yash, 2026-11-29)

**Status:** decided by Yash on 2026-11-29. Nishita approved option 1 (card matching) in person, and Yash recorded it. She can confirm or change it on the pull request. The decision row is OD-43 in `requirements.md` (number proposed, Yash assigns). It closes OI-6.

## Decision

- **Provider and model:** OpenAI API, model `gpt-6-luna`. Yash's own API account and key. A ChatGPT Plus subscription is not an API key. Amazon Bedrock is not used.
- **Backup:** Claude Haiku 5.5 on the Anthropic API. Same list price. The adapter keeps the switch to one file.
- **Use 1, P0 behind a flag (off by default):** the model only picks an approved scenario card when the keyword matcher finds none. It writes no text the caregiver sees. Requirements R7.16 to R7.18, design "P0 AI card matching", task 4.10.
- **Use 2, stretch:** Nishita's weekly summary (`ai-uses.md`), only if J1 passes on the public URL and it fits before Dec 4. Task 4.9. Otherwise roadmap. Her trend help and planning suggestions stay P1.

## Still open

1. What data the weekly summary may send. Proposed safe default: counts and tags only, no free text.
2. The words around a card match ("closest saved guidance"). Draft until Nishita approves.
3. Whether `gpt-6-luna` can return one short answer without extra reasoning tokens. Check at build time.

## Terms check for HC-9 (read 2026-11-29)

| Item | What the page says | Source |
|---|---|---|
| Training | OpenAI API endpoints listed: data used for training is "No" | https://developers.openai.com/api/docs/guides/your-data |
| Retention | Abuse-monitoring logs kept up to 30 days by default. Zero Data Retention and Modified Abuse Monitoring need OpenAI's approval. | same page |
| Price | `gpt-6-luna` standard: $0.10 input and $0.50 output per 1M tokens | https://developers.openai.com/api/docs/pricing |
| Backup: training | Anthropic does not use commercial API inputs or outputs for training by default. | https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training |
| Backup: retention | API inputs and outputs deleted within 30 days. Flagged violations kept up to 2 years. Covered Models have limited retention and review. Not checked whether Haiku 5.5 is one. | https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data |
| Backup: price | Claude Haiku 5.5: $0.10 input and $0.50 output per 1M tokens (prompts up to 100,000 tokens) | https://platform.claude.com/docs/en/about-claude/pricing |
| Not chosen: Bedrock | Retention depends on the model and mode. Some Claude models need `aws_review`. More setup. | https://docs.aws.amazon.com/bedrock/latest/userguide/data-retention.html |
| Not chosen: Gemini API | Terms say the Services may not be used "in clinical practice, to provide medical advice". The free tier trains on prompts. | https://aistudio.google.com/docs/terms |

Prices are list prices on that date. Check the account's billing page before relying on them. The app sends only fictional demo data, and only when the circle's AI opt-in is on.

## Cost

One card-match call is about 1,500 input tokens and about 30 output tokens, so about $0.0002 (my estimate). About 17 cents per 1,000 calls.
