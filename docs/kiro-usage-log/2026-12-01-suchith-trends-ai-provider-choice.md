### 2026-12-01 · suchith · Trends AI provider choice
- Asked Kiro whether the trends AI could run on Kiro itself, Kiro CLI on the server, Amazon Ergo (SageMaker or Bedrock) or a self-hosted Ollama model. Kiro used web search to check each one against current docs and terms.
- Web search changed the answer: it found that Kiro CLI has an official headless mode, and that Amazon Ergo launched on Dec 1 with zero data retention on Bedrock. Neither was in Kiro's earlier answers.
- Kiro is not usable as the app's runtime AI. It has no model API for apps, and headless CLI is meant for CI and coding work. We recorded this as a Kiro limit for our use.
- Decision: keep OD-43 (OpenAI API). The comparison is in `docs/decisions/progress-screens-highlights-and-ai-slot.md`.
