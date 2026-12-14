# dsh-connect-opencode-go

English | [中文](README.md)

Use your **OpenCode Go** subscription inside DeepSeek Harness.

The `opencode-go` route itself is served by upstream
`@deepseek-ai/dsh-llm-pi-ai`. This plugin is its surfaces and its ledger: paste the
Console API key in Settings, watch the 5-hour, weekly, and monthly allowance under
the composer, open the usage panel, and keep every settled stream's usage in a
local ledger. Every Go chat model appears in the harness model picker.

Go is a fixed-price subscription ($10/month for **Go**, $40/month for
**Go Plus**), not a per-token balance. Once the monthly allowance is spent, Go
either blocks the request or falls back to Console credit when **Extra Usage**
is enabled — this plugin reports what happened rather than hiding it.

## What you get

- **Every Go model.** The model directory is fetched from `GET /v1/models` and
  refreshed every five minutes; a captured fallback catalog keeps the picker
  populated before the first fetch, offline, or while signed out. Decision and
  embedding models are filtered out because the harness routes chat streams only,
  and a model this route cannot resolve is reported with its reason instead of
  being offered.
- **A settings card that stores the key.** Paste the Console API key under
  **Settings → Models → OpenCode Go**. It is verified against the Go gateway
  before storage — a 401 is refused on the spot instead of being saved — and can
  be removed from the same card.
- **An allowance strip under the composer** while a Go model is selected.
- **Click the strip for the full panel:** large meters with reset times and a
  note per window, plus a "local ledger" block counting requests and
  input/output/cached/reasoning tokens, broken down by model. Go's `/v1/usage`
  reports percentages only, so token volume is folded locally as each stream
  settles and stored in `DSH_HOME/opencode-go-totals.json`, which survives a
  restart.
- **The route comes from pi-ai.** The four protocols, the required
  `x-opencode-session` header, reasoning efforts and image input are implemented
  by pi-ai's `opencode-go` provider; this plugin adds what it lacks: the key card,
  the allowance strip, the usage panel, local token accounting, and the model
  filter.

## Install

```sh
# from a checkout of this repository
dsh plugin install ./dsh-connect-opencode-go
```

or point the Plugin Manager at the package directory.

**One more step** after installing: enable the route in the profile's
`llm-pi-ai` configuration, or the Settings row will not appear. In the profile's
`cordis.patch.yml`:

```yaml
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  config:
    providers:
      opencode-go:
        apiKeyEnv: OPENCODE_API_KEY
```

Why: upstream `@deepseek-ai/dsh-llm-pi-ai` already ships a complete
`opencode-go` provider (four protocols, the required `x-opencode-session`
header, and a model directory with context windows, output caps, reasoning
levels and per-token cost), but it activates **only when the profile configures
it**. The Settings page lists configured providers only, so a dormant catalog
entry is never shown. Add the row and restart the harness.

This bundle deliberately does not declare the route itself — doing so makes the
two plugins refuse each other with `DUPLICATE_DIRECTORY`. If an upgrade rewrites
the profile and drops that row, the plugin writes the minimal configuration back
through `configEditor` at startup and logs what it did; when it cannot, the
models page reports that the route is not served.

## Get an API key

1. Open the [OpenCode Console](https://opencode.ai/console) and subscribe to Go,
   Go Plus, or Go Teams.
2. Under **Account → Personal API keys**, click **Add API key**, choose the
   workspace that holds the Go subscription, and copy the key (`oc_sk_…`).
3. Store it in the harness — any one of:

   - **Settings page** (recommended): paste it into **Settings → Models →
     OpenCode Go**. The plugin verifies it against the Go gateway first and
     refuses a 401; a good key is written to the credentials service, so it never
     enters a configuration file.
   - **Models page**: write `OPENCODE_API_KEY` through the credentials service.
   - export `OPENCODE_API_KEY` in the environment that launches the harness.

Then pick a Go model in the model selector. The route is `opencode-go`; while it
is selected, the allowance strip appears under the composer.

## Surfaces

| Where | What |
|---|---|
| Settings → Models → OpenCode Go | Enter, reveal or remove the Console API key; shows whether it is configured and whether it came from storage or the environment |
| Under the composer (Go model selected) | `Go · 5h 12% · Week 30% · Month 5%`; click to open the panel |
| The panel | Large meters per window with reset times and notes; the local ledger's request and token counts; per-model breakdown |

The panel closes on Escape or by clicking the backdrop.

## Configure

The Loader row accepts:

| Field | Default | Meaning |
|---|---|---|
| `apiKeyEnv` | `OPENCODE_API_KEY` | Credential reference the key is resolved from, per request |
| `displayName` | `OpenCode Go` | Label shown by selector surfaces |
| `baseURL` | `https://opencode.ai/inference/go` | Gateway root; the API path is appended |
| `models` | `[]` (all) | Narrow the route to these model ids |
| `reasoning` | `true` | Forward the selected reasoning effort |
| `sessionHeader` | `true` | Send `x-opencode-session` with the harness Session id |
| `retryPolicy` | normal, 5 retries | Retry policy executed by `dsh-llm-retry` |

While pi-ai serves the route, this bundle uses only `apiKeyEnv`, `displayName` and
`baseURL` (catalog reads and key verification); `models` is written into pi-ai's
row by the model panel, and `reasoning`, `sessionHeader` and `retryPolicy` belong
to the built-in adapter, which has no effect while pi-ai serves the route.

```yaml
- id: dsh-connect-opencode-go
  name: 'dsh-connect-opencode-go'
  config:
    apiKeyEnv: OPENCODE_API_KEY
    models: [glm-5.3, kimi-k3, deepseek-v4.1-flash]
```

## Failure codes

These codes come from the built-in adapter's gateway implementation. While pi-ai
serves the route, gateway errors come from pi-ai's own implementation and these
codes do not appear.

| Situation | Code |
|---|---|
| No key resolved | `MISSING_CREDENTIAL` |
| Key rejected (HTTP 401) | `AUTH` |
| Workspace has no active Go subscription (HTTP 403) | `QUOTA` |
| Allowance exhausted (HTTP 429) | `RATE_LIMIT` |
| Unknown model (HTTP 404) | `UNKNOWN_MODEL` |
| Gateway failure (HTTP 5xx) | `SERVER` |
| Stream ended with nothing usable | `EMPTY_RESPONSE` |

## Notes and limits

- **A Go key is not an OpenCode sign-in.** This plugin authenticates with a
  Console API key; it does not perform the TUI's `/connect` browser flow.
- **The directory row comes from `llm-pi-ai`.** Upstream
  `@deepseek-ai/dsh-llm-pi-ai` already declares an `opencode-go` route in its
  installed catalog (same `OPENCODE_API_KEY`), so this bundle contributes no
  directory entry and registers no adapter — only the surfaces, the accounting
  and the model filter. If your profile also configures `opencode-go` under
  `llm-pi-ai`'s `providers`, that adapter is adopted instead.
- **Free-tier chat models stay unavailable.** Console returns HTTP 403 for them
  outside OpenCode itself; a Go subscription or pay-as-you-go credit is required.
- **The allowance readout needs the Host route.** Without the `webServer`
  service the provider still works; only the readout is absent.
- **Token counts are local.** Go reports allowance percentages only, so the
  plugin folds each stream's `usage` into `DSH_HOME/opencode-go-totals.json`; it
  is kept per harness home, not per session or workspace.
- **Usage is billed to your workspace.** Requests made here count against the
  same Go allowance as the OpenCode app.

## License

MIT.
