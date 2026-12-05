# dsh-connect-opencode-go

English | [中文](README.md)

Use your **OpenCode Go** subscription inside DeepSeek Harness.

The plugin registers the `opencode-go` provider route on the harness LLM service
and streams Chat Completions requests to the Go gateway
(`https://opencode.ai/inference/go`). Every Go chat model then appears in the
harness model picker, and a small allowance readout under the composer shows how
much of the 5-hour, weekly, and monthly limits the plan has consumed.

Go is a fixed-price subscription ($10/month for **Go**, $40/month for
**Go Plus**), not a per-token balance. Once the monthly allowance is spent, Go
either blocks the request or falls back to Console credit when **Extra Usage**
is enabled — this plugin reports what happened rather than hiding it.

## What you get

- **One provider route, every Go model.** The model directory is fetched from
  `GET /v1/models` and refreshed every five minutes; a captured fallback catalog
  keeps the picker populated before the first fetch, offline, or while signed
  out. Decision and embedding models are filtered out because the harness routes
  chat streams only.
- **Correct session identity.** Go asks every client to send a stable
  conversation id in `x-opencode-session` so requests route consistently and the
  prompt cache is reused. The adapter sends the harness Session id on every
  request.
- **Allowance readout.** `GET /v1/usage` is proxied through the plugin's own
  Host route and rendered in `conversation.composer.dock` — only while the
  session's selected model belongs to this route.
- **Reasoning levels.** The efforts each model advertises (`low`, `high`, `max`,
  …) become selectable harness reasoning efforts, and are forwarded as
  `reasoning_effort`.
- **Images.** Models that advertise image input receive the request images the
  harness already stored; text-only models get a stable handle line instead.

## Install

```sh
# from a checkout of this repository
dsh plugin install ./dsh-connect-opencode-go
```

or point the Plugin Manager at the package directory.

## Get an API key

1. Open the [OpenCode Console](https://opencode.ai/console) and subscribe to Go,
   Go Plus, or Go Teams.
2. Under **Account → Personal API keys**, click **Add API key**, choose the
   workspace that holds the Go subscription, and copy the key (`oc_sk_…`).
3. Store it in the harness:

   - **Models page** — write `OPENCODE_API_KEY` through the credentials service
     (the recommended path: the key never enters a configuration file), or
   - export `OPENCODE_API_KEY` in the environment that launches the harness.

Then pick a Go model in the model selector. The route is `opencode-go`.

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

```yaml
- id: dsh-connect-opencode-go
  name: 'dsh-connect-opencode-go'
  config:
    apiKeyEnv: OPENCODE_API_KEY
    models: [glm-5.3, kimi-k3, deepseek-v4.1-flash]
```

## Failure codes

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
- **Free-tier chat models stay unavailable.** Console returns HTTP 403 for them
  outside OpenCode itself; a Go subscription or pay-as-you-go credit is required.
- **The allowance readout needs the Host route.** Without the `webServer`
  service the provider still works; only the readout is absent.
- **Usage is billed to your workspace.** Requests made here count against the
  same Go allowance as the OpenCode app.

## License

MIT.
