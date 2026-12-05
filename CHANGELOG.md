# Changelog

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
