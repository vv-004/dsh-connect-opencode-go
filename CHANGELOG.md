# Changelog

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
- Proxies `GET /v1/usage` through a plugin-owned Host route and renders the
  5-hour, weekly, and monthly meters under the composer while a Go model is
  selected.
