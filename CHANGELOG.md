# Changelog

## 1.1.1

Make the connector a surface for pi-ai's route instead of a second adapter.

- **The Settings row now appears.** `@deepseek-ai/dsh-llm-pi-ai` ships a
  complete `opencode-go` provider (four protocols, the required
  `x-opencode-session` header, and a model directory with context windows,
  output caps, reasoning levels and per-token cost), but that provider only
  activates when the profile configures it. The Settings page lists
  configured providers only, so a dormant catalog entry never appeared there.
  The documented fix is one row in the profile:

  ```yaml
  - id: llm-pi-ai
    name: "@deepseek-ai/dsh-llm-pi-ai"
    config:
      providers:
        opencode-go:
          apiKeyEnv: OPENCODE_API_KEY
  ```

- **The adapter is now a fallback.** It is registered only when no other plugin
  serves the route, so the connector still works in a profile that has not
  enabled pi-ai's provider, and never collides with it when both are present.
- **Token accounting moved to `llm/stream`.** The connector folds every settled
  `opencode-go` stream into its totals regardless of which adapter served it, so
  the panel counts pi-ai's traffic too.

## 1.1.0

The connector now has a settings card, an allowance strip and a detail panel.

- **Settings card** on the provider row: enter, reveal and remove the Console
  API key. The key is verified against the Go gateway before storage, so a 401
  is refused instead of saved.
- **Allowance strip** under the composer, visible while a Go model is selected,
  showing the 5-hour, weekly and monthly percentages at a glance.
- **Detail panel** opened by clicking the strip: large meters with reset times
  and per-window notes, plus this process's request count and
  input/output/cached/reasoning token volume, broken down by model.
- **Local token accounting.** Go's `/v1/usage` reports percentages only, so each
  settled stream's `usage` is folded into process totals.
- **No duplicate directory declaration.** `@deepseek-ai/dsh-llm-pi-ai` already
  ships an `opencode-go` catalog route, so this bundle now contributes only the
  adapter and its surfaces; declaring the route again made the two plugins
  refuse each other with `DUPLICATE_DIRECTORY`.

## 1.0.0

First release.

- Registers the `opencode-go` provider route on the harness LLM service and
  streams Chat Completions requests to the OpenCode Go gateway.
- Sends `x-opencode-session` with the harness Session id on every request, as Go
  asks every client to.
- Fetches the live model directory from `GET /v1/models` with a five-minute
  cache and a captured fallback catalog, filtering decision and embedding rows.
- Exposes each model's advertised reasoning efforts as selectable harness
  efforts and forwards the chosen one as `reasoning_effort`.
- Projects harness images into the request for models that advertise image
  input, and a handle line for those that do not.
- Proxies `GET /v1/usage` through a plugin-owned Host route.
