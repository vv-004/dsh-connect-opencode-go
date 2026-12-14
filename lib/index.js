/**
 * OpenCode Go connector for DeepSeek Harness.
 *
 * Serves the surfaces `@deepseek-ai/dsh-llm-pi-ai` does not: the key-entry
 * card, the allowance strip and usage panel, the model-selection filter, and
 * durable local token accounting. The `opencode-go` ROUTE itself belongs to
 * pi-ai's installed `opencode-go` provider; this bundle enables that provider
 * in the profile when an upgrade dropped it, folds every settled stream into
 * its totals, and never registers a competing adapter.
 *
 * The adapter class below still carries the wire implementation — the model
 * catalog, the usage reader, and the Chat Completions serializer used when
 * pi-ai is not installed in a profile — but `apply` deliberately leaves it
 * unregistered while pi-ai serves the route.
 *
 * The module deliberately imports nothing from `@deepseek-ai/*`: a bundle is
 * loaded from its own directory, whose `node_modules` need not contain the
 * harness packages, so the adapter implements the `LlmAdapter` contract
 * structurally and reports provider failures as terminal `finish` chunks
 * instead of throwing harness-typed errors.
 *
 * @module dsh-connect-opencode-go
 */

import { readFileSync, writeFileSync } from 'node:fs'

/** Provider route this adapter owns. */
export const PROVIDER = 'opencode-go'

/** Credential reference the API key is resolved from. */
export const DEFAULT_CREDENTIAL_REF = 'OPENCODE_API_KEY'

/** Go gateway root; the per-API paths are appended to it. */
export const DEFAULT_BASE_URL = 'https://opencode.ai/inference/go'

/** Plugin-owned usage route consumed by the browser half. */
export const USAGE_PATH = '/plugins/dsh-connect-opencode-go/usage'

/** Plugin-owned credential route: GET describes, POST stores, DELETE clears. */
export const KEY_PATH = '/plugins/dsh-connect-opencode-go/key'

/** Plugin-owned model-selection route: GET lists, POST saves. */
export const MODELS_PATH = '/plugins/dsh-connect-opencode-go/models'

/** Request header carrying the conversation id Go routes and caches on. */
const SESSION_HEADER = 'x-opencode-session'

/** Default context window when a model carries no advertised limit. */
const DEFAULT_CONTEXT_WINDOW = 262_144

/** Default output cap when a model carries no advertised limit. */
const DEFAULT_MAX_TOKENS = 32_768

/** How long one fetched directory is reused before another fetch. */
const CATALOG_TTL_MS = 5 * 60_000

/** Join path segments with the platform separator, without importing node:path. */
function joinPath(...segments) {
  return segments
    .filter((segment) => typeof segment === 'string' && segment.length > 0)
    .map((segment, index) => (index === 0 ? segment.replace(/[\\/]+$/, '') : segment.replace(/^[\\/]+|[\\/]+$/g, '')))
    .join(process.platform === 'win32' ? '\\' : '/')
}

/**
 * Curated fallback catalog, captured from
 * `GET https://opencode.ai/inference/go/v1/models` on 2026-12-05.
 *
 * The live directory replaces it as soon as one fetch succeeds; it exists so a
 * fresh install can offer models before the first network round trip, and so a
 * keyless install still shows what the plan would serve.
 */
export const FALLBACK_MODELS = Object.freeze([
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', contextWindow: 1_000_000, maxTokens: 384_000, input: ['text', 'image'], reasoning: ['low', 'high', 'max'] },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', contextWindow: 1_000_000, maxTokens: 384_000, input: ['text'], reasoning: ['high', 'max'] },
  { id: 'glm-5.4', name: 'GLM-5.4', contextWindow: 1_000_000, maxTokens: 131_072, input: ['text', 'image'], reasoning: ['low', 'high', 'max'] },
  { id: 'glm-5.3', name: 'GLM-5.3', contextWindow: 1_000_000, maxTokens: 131_072, input: ['text'], reasoning: ['low', 'high', 'max'] },
  { id: 'glm-5.3-flash', name: 'GLM-5.3-Flash', contextWindow: 1_000_000, maxTokens: 131_072, input: ['text', 'image'], reasoning: ['low', 'high', 'max'] },
  { id: 'kimi-k3.1-pro', name: 'Kimi K3.1 Pro', contextWindow: 1_048_576, maxTokens: 1_048_576, input: ['text', 'image'], reasoning: ['low', 'high', 'max'] },
  { id: 'kimi-k3', name: 'Kimi K3', contextWindow: 1_048_576, maxTokens: 1_048_576, input: ['text', 'image'], reasoning: ['max'] },
  { id: 'minimax-m4', name: 'MiniMax M4', contextWindow: 1_000_000, maxTokens: 262_144, input: ['text', 'image'], reasoning: ['low', 'medium', 'high', 'xhigh', 'max'] },
  { id: 'minimax-m3.1-flash', name: 'MiniMax M3.1 Flash', contextWindow: 1_000_000, maxTokens: 524_288, input: ['text', 'image'], reasoning: ['low', 'medium', 'high', 'xhigh', 'max'] },
  { id: 'qwen4-max', name: 'Qwen4 Max', contextWindow: 1_000_000, maxTokens: 262_144, input: ['text', 'image'], reasoning: ['low', 'high', 'xhigh'] },
  { id: 'qwen3.8-max', name: 'Qwen3.8 Max', contextWindow: 1_000_000, maxTokens: 131_072, input: ['text', 'image'], reasoning: ['low', 'medium', 'xhigh'] },
  { id: 'qwen3.8-flash', name: 'Qwen3.8 Flash', contextWindow: 1_000_000, maxTokens: 131_072, input: ['text', 'image'], reasoning: ['low', 'medium', 'xhigh'] },
  { id: 'qwen3.7-plus', name: 'Qwen3.7 Plus', contextWindow: 1_000_000, maxTokens: 65_536, input: ['text', 'image'], reasoning: [] },
  { id: 'mimo-v2.6-pro', name: 'MiMo-V2.6-Pro', contextWindow: 1_048_576, maxTokens: 131_072, input: ['text', 'image'], reasoning: [] },
  { id: 'mimo-v2.6-flash', name: 'MiMo-V2.6-Flash', contextWindow: 1_048_576, maxTokens: 131_072, input: ['text', 'image'], reasoning: [] },
  { id: 'gpt-6-luna', name: 'GPT-6 Luna', contextWindow: 1_050_000, maxTokens: 128_000, input: ['text', 'image'], reasoning: ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'] },
  { id: 'gpt-5.6-luna', name: 'GPT-5.6 Luna', contextWindow: 1_050_000, maxTokens: 128_000, input: ['text', 'image'], reasoning: ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'] },
  { id: 'grok-4.7', name: 'Grok 4.7', contextWindow: 500_000, maxTokens: 500_000, input: ['text', 'image'], reasoning: ['low', 'medium', 'high', 'xhigh'] },
  { id: 'gemini-4-argon', name: 'Gemini 4 Argon', contextWindow: 1_048_576, maxTokens: 65_536, input: ['text', 'image'], reasoning: ['low', 'medium', 'high'] },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', contextWindow: 1_000_000, maxTokens: 128_000, input: ['text', 'image'], reasoning: ['low', 'medium', 'high', 'xhigh', 'max'] },
  { id: 'hy4', name: 'Hy4', contextWindow: 1_048_576, maxTokens: 65_536, input: ['text', 'image'], reasoning: ['high'] },
  { id: 'hy4-flash', name: 'Hy4 flash', contextWindow: 1_048_576, maxTokens: 65_536, input: ['text', 'image'], reasoning: ['high'] },
  { id: 'hy3', name: 'Hy3', contextWindow: 256_000, maxTokens: 128_000, input: ['text'], reasoning: ['low', 'high'] },
  { id: 'longcat-2.5', name: 'LongCat-2.5', contextWindow: 1_000_000, maxTokens: 262_144, input: ['text', 'image'], reasoning: [] },
  { id: 'step-5', name: 'Step 5', contextWindow: 1_000_000, maxTokens: 65_536, input: ['text', 'image'], reasoning: [] },
  { id: 'muse-spark-1.3-contributor', name: 'Muse Spark 1.3 Contributor', contextWindow: 1_048_576, maxTokens: 131_072, input: ['text', 'image'], reasoning: ['minimal', 'low', 'medium', 'high', 'xhigh'] },
  { id: 'beam-contributor', name: 'Beam Contributor', contextWindow: 1_048_576, maxTokens: 131_072, input: ['text'], reasoning: ['low', 'medium', 'high', 'xhigh', 'max'] },
  { id: 'iceman-contributor-free', name: 'Iceman Contributor Free', contextWindow: 262_144, maxTokens: 131_072, input: ['text'], reasoning: [] },
])

/**
 * Read one config field that may arrive as a live `{ get() }` reference.
 *
 * DSH hands volatile-marked fields back as live references rather than values,
 * so a plain property read would see an object instead of the setting.
 *
 * @param value - the raw field, a live reference, or a plain value.
 * @param fallback - the value used when the field is absent.
 * @returns the resolved value.
 */
function readField(value, fallback) {
  if (value === undefined || value === null) return fallback
  if (typeof value === 'object' && typeof value.get === 'function') {
    const resolved = value.get()
    return resolved === undefined || resolved === null ? fallback : resolved
  }
  return value
}

/** Trim a trailing slash so path joins stay single-slashed. */
function trimSlash(url) {
  return url.endsWith('/') ? url.slice(0, -1) : url
}

/** Join a base URL and one API path. */
function joinUrl(base, path) {
  return `${trimSlash(base)}${path}`
}

/**
 * Dollar cost of one call, from the directory's per-million-token prices.
 *
 * Go's `/v1/usage` returns percentages only and the money block on a response
 * is not part of the harness chunk vocabulary, so a call served through another
 * adapter is priced here from the catalog the directory already publishes. The
 * figures are per 1M tokens; cached reads are billed at their own rate.
 *
 * @param model - the catalog entry, carrying `cost`.
 * @param usage - the token usage for the call.
 * @returns the cost in dollars, or `0` when the entry carries no price.
 */
function priceCall(model, usage) {
  const cost = model?.cost
  if (cost === null || typeof cost !== 'object') return 0
  const perMillion = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
  const input = perMillion(cost.input)
  const output = perMillion(cost.output)
  const cacheRead = perMillion(cost.cacheRead)
  const cached = usage.cacheReadTokens ?? 0
  const plainInput = Math.max(0, (usage.inputTokens ?? 0) - cached)
  return (plainInput * input + cached * cacheRead + (usage.outputTokens ?? 0) * output) / 1_000_000
}

/**
 * Build one terminal `finish` chunk for a provider failure.
 *
 * The harness protocol expects exactly one terminal chunk rather than a thrown
 * error, so every provider-side failure becomes this value.
 *
 * @param failure - message, stable code, and optional provider facts.
 * @param aborted - whether the caller cancelled the request.
 * @returns the terminal chunk.
 */
function failureChunk(failure, aborted) {
  const payload = Object.freeze({
    message: failure.message,
    code: failure.code,
    ...(failure.status === undefined ? {} : { status: failure.status }),
    ...(failure.providerRetryAfterMs === undefined ? {} : { providerRetryAfterMs: failure.providerRetryAfterMs }),
  })
  return { type: 'finish', reason: aborted ? { kind: 'aborted', failure: payload } : { kind: 'error', failure: payload } }
}

/**
 * Normalize one Go directory entry into this adapter's catalog shape.
 *
 * Only chat models are kept: the same directory also lists decision and
 * embedding models, which the harness cannot route through a chat stream.
 *
 * @param entry - one entry from `GET /v1/models`.
 * @returns the normalized model, or `undefined` for a non-chat or malformed row.
 */
export function normalizeCatalogEntry(entry) {
  if (entry === null || typeof entry !== 'object') return undefined
  const id = typeof entry.id === 'string' ? entry.id : undefined
  if (id === undefined || id.length === 0) return undefined
  if (entry.type !== undefined && entry.type !== 'chat') return undefined
  const limits = entry.limit !== null && typeof entry.limit === 'object' ? entry.limit : {}
  const contextWindow = Number.isSafeInteger(limits.context) && limits.context > 0 ? limits.context : undefined
  const maxTokens = Number.isSafeInteger(limits.output) && limits.output > 0 ? limits.output : undefined
  const modalities = entry.modalities !== null && typeof entry.modalities === 'object' ? entry.modalities : {}
  const input = []
  if (Array.isArray(modalities.input)) {
    if (modalities.input.includes('text')) input.push('text')
    if (modalities.input.some((value) => typeof value === 'string' && value.startsWith('image/'))) input.push('image')
  }
  const capabilities = entry.capabilities !== null && typeof entry.capabilities === 'object' ? entry.capabilities : {}
  const reasoning = []
  const declared = capabilities.reasoning
  if (declared !== null && typeof declared === 'object' && declared.supported !== false && Array.isArray(declared.effort)) {
    for (const effort of declared.effort) {
      if (typeof effort === 'string' && effort.length > 0 && !reasoning.includes(effort)) reasoning.push(effort)
    }
  }
  /*
   * Per-million-token prices, kept so a call served through another adapter can
   * still be priced here. `cost.text` nests them; `go.monthly_usage` carries the
   * plan's own dollar allowance per model, which is what turns a usage
   * percentage into a real remaining balance.
   */
  const rawCost = entry.cost !== null && typeof entry.cost === 'object' ? entry.cost.text : undefined
  const cost = rawCost !== null && typeof rawCost === 'object'
    ? {
        input: rawCost.input !== null && typeof rawCost.input === 'object' ? rawCost.input.price : rawCost.input,
        output: rawCost.output !== null && typeof rawCost.output === 'object' ? rawCost.output.price : rawCost.output,
        cacheRead: rawCost.input !== null && typeof rawCost.input === 'object' ? rawCost.input.cache?.read : undefined,
      }
    : undefined
  const rawGo = entry.go !== null && typeof entry.go === 'object' ? entry.go.monthly_usage : undefined
  const allowanceUsd = rawGo !== null && typeof rawGo === 'object' && typeof rawGo.go === 'number' ? rawGo.go : undefined

  return {
    id,
    name: typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : id,
    ...(contextWindow === undefined ? {} : { contextWindow }),
    ...(maxTokens === undefined ? {} : { maxTokens }),
    input: input.length === 0 ? ['text'] : input,
    reasoning,
    ...(typeof entry.description === 'string' && entry.description.length > 0 ? { description: entry.description } : {}),
    ...(cost === undefined ? {} : { cost }),
    ...(allowanceUsd === undefined ? {} : { allowanceUsd }),
  }
}

/**
 * Map the Go directory payload into catalog entries.
 *
 * @param payload - the decoded `GET /v1/models` body.
 * @returns chat models in endpoint order, deduplicated by id.
 */
export function parseCatalog(payload) {
  const data = payload !== null && typeof payload === 'object' && Array.isArray(payload.data) ? payload.data : []
  const models = []
  const seen = new Set()
  for (const entry of data) {
    const model = normalizeCatalogEntry(entry)
    if (model === undefined || seen.has(model.id)) continue
    seen.add(model.id)
    models.push(model)
  }
  return models
}

/** Build the harness reasoning metadata for one catalog entry. */
function reasoningInfo(model) {
  if (!Array.isArray(model.reasoning) || model.reasoning.length === 0) return undefined
  return { efforts: model.reasoning.map((id) => ({ id, name: id })) }
}

/**
 * Convert one catalog entry into the LLM service's exact-model metadata.
 *
 * @param provider - the registered route name.
 * @param model - the catalog entry.
 * @returns metadata the runtime validates before dispatch.
 */
function modelInfo(provider, model) {
  const reasoning = reasoningInfo(model)
  return {
    provider,
    id: model.id,
    name: model.name,
    ...(model.description === undefined ? {} : { description: model.description }),
    inputModalities: [...(model.input ?? ['text'])],
    context: { contextWindow: model.contextWindow ?? DEFAULT_CONTEXT_WINDOW },
    defaultMaxTokens: model.maxTokens ?? DEFAULT_MAX_TOKENS,
    ...(reasoning === undefined ? {} : { reasoning }),
  }
}

/** Map an HTTP status to a provider-neutral failure code. */
function failureCode(status) {
  if (status === 401) return 'AUTH'
  if (status === 403) return 'QUOTA'
  if (status === 404) return 'UNKNOWN_MODEL'
  if (status === 408) return 'TIMEOUT'
  if (status === 429) return 'RATE_LIMIT'
  if (status === 400 || status === 413 || status === 422) return 'INVALID_REQUEST'
  if (status >= 500) return 'SERVER'
  return `HTTP_${status}`
}

/** Read one provider error body into a short, non-secret message. */
function errorDetail(text) {
  try {
    const parsed = JSON.parse(text)
    if (parsed !== null && typeof parsed === 'object') {
      const error = parsed.error
      if (error !== null && typeof error === 'object' && typeof error.message === 'string') return error.message
      if (typeof error === 'string') return error
      if (typeof parsed.message === 'string') return parsed.message
    }
  } catch {}
  return text.length > 400 ? `${text.slice(0, 400)}…` : text
}

/** Parse a `Retry-After` header into a delay in milliseconds. */
function retryAfterMs(headers) {
  const raw = headers.get('retry-after')
  if (raw === null) return undefined
  const seconds = Number(raw)
  if (Number.isFinite(seconds) && seconds > 0) return Math.round(seconds * 1000)
  const at = Date.parse(raw)
  if (Number.isFinite(at)) {
    const delta = at - Date.now()
    return delta > 0 ? delta : undefined
  }
  return undefined
}

/** Join the text parts of one serialized content list. */
function textOf(content) {
  return content.filter((part) => part.type === 'text').map((part) => part.text).join('')
}

/**
 * Serialize one harness message into the Chat Completions shape.
 *
 * @param message - a durable or request-only message from the loop.
 * @param images - resolved data URLs keyed by attachment id, for a route that
 *   accepts images; an unresolved image degrades to a handle line.
 * @returns the wire message, or `undefined` when it contributes nothing.
 */
function serializeMessage(message, images) {
  const content = []
  for (const block of message.content ?? []) {
    if (block.type === 'text') {
      if (block.text.length > 0) content.push({ type: 'text', text: block.text })
      continue
    }
    if (block.type === 'reasoning') continue
    if (block.type === 'image') {
      const url = images.get(String(block.attachment.attachmentId))
      if (url !== undefined) content.push({ type: 'image_url', image_url: { url } })
      else content.push({ type: 'text', text: `[image ${block.attachment.attachmentId}]` })
      continue
    }
    if (block.type === 'file') {
      content.push({ type: 'text', text: `[file ${block.attachment.name}]` })
      continue
    }
  }
  if (message.role === 'assistant') {
    const toolCalls = (message.content ?? [])
      .filter((block) => block.type === 'tool-call')
      .map((block) => ({
        id: block.id,
        type: 'function',
        function: { name: block.name, arguments: block.arguments.length === 0 ? '{}' : block.arguments },
      }))
    const text = textOf(content)
    if (text.length === 0 && toolCalls.length === 0) return undefined
    return {
      role: 'assistant',
      content: text.length === 0 ? null : text,
      ...(toolCalls.length === 0 ? {} : { tool_calls: toolCalls }),
    }
  }
  if (message.role === 'tool') {
    return { role: 'tool', tool_call_id: message.toolCallId, content: textOf(content) }
  }
  if (message.role === 'system' || message.role === 'developer') {
    const text = textOf(content)
    return text.length === 0 ? undefined : { role: 'system', content: text }
  }
  const text = textOf(content)
  const picture = content.filter((part) => part.type === 'image_url')
  if (picture.length === 0) {
    return text.length === 0 ? undefined : { role: 'user', content: text }
  }
  return {
    role: 'user',
    content: [...(text.length === 0 ? [] : [{ type: 'text', text }]), ...picture],
  }
}

/** Convert harness tool schemas into OpenAI function declarations. */
function serializeTools(tools) {
  if (!Array.isArray(tools) || tools.length === 0) return undefined
  return tools.map((tool) => ({
    type: 'function',
    function: { name: tool.name, description: tool.description, parameters: tool.parameters },
  }))
}

/** Read one SSE frame's `data:` payload. */
function frameData(frame) {
  const parts = []
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith('data:')) parts.push(line.slice(5).replace(/^ /, ''))
  }
  return parts.length === 0 ? undefined : parts.join('\n')
}

/**
 * Iterate the SSE frames of one response body.
 *
 * @param body - the response body byte stream.
 * @param signal - caller cancellation.
 * @returns complete frames; an unterminated tail is yielded last.
 */
async function* sseFrames(body, signal) {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of body) {
    signal?.throwIfAborted()
    buffer += decoder.decode(chunk, { stream: true })
    let boundary = buffer.indexOf('\n\n')
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      if (frame.trim().length > 0) yield frame
      boundary = buffer.indexOf('\n\n')
    }
  }
  buffer += decoder.decode()
  if (buffer.trim().length > 0) yield buffer
}

/**
 * The OpenCode Go adapter: one provider route over Chat Completions.
 *
 * Implements the `LlmAdapter` contract structurally so the bundle needs no
 * harness package import.
 */
export class OpenCodeGoAdapter {
  /**
   * @param dependencies - configuration snapshot, credential resolver, image
   *   reader, and fetch implementation owned by the mounting plugin.
   */
  constructor(dependencies) {
    this.dependencies = dependencies
    this.catalog = undefined
    this.catalogAt = 0
    /*
     * What this connector knows about traffic, all of it folded from live
     * responses and persisted so a restart does not erase the history.
     *
     * Go's `/v1/usage` answers allowance PERCENTAGES only — there is no balance
     * endpoint. The real money is in every response's `usage.opencode` block:
     * `allowance` is the dollar amount this request actually drew from the plan
     * and `list_cost` is what it would have cost at list price. Summing
     * `allowance` therefore reconstructs the account's real consumption, and the
     * percentage from `/v1/usage` supplies the plan's total, so
     * `spent / percent` yields the allowance and `allowance - spent` the rest.
     */
    this.totals = {
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      reasoningTokens: 0,
      /** Real dollars drawn from the Go plan, summed from `usage.opencode.allowance`. */
      spentUsd: 0,
      /** What the same traffic would have cost at list price. */
      listCostUsd: 0,
      /** First and last recorded request, so the panel can describe the window. */
      firstAt: undefined,
      lastAt: undefined,
      byModel: {},
    }
    this.loadTotals()
  }

  /** Where the durable totals live. */
  totalsPath() {
    return this.dependencies.totalsPath()
  }

  /** Read the persisted totals, tolerating a missing or corrupt file. */
  loadTotals() {
    let path
    try {
      path = this.totalsPath()
    } catch {
      return
    }
    try {
      const raw = this.dependencies.readFile(path)
      if (raw === undefined) return
      const stored = JSON.parse(raw)
      if (stored === null || typeof stored !== 'object') return
      for (const key of ['requests', 'inputTokens', 'outputTokens', 'cacheReadTokens', 'reasoningTokens', 'spentUsd', 'listCostUsd']) {
        const value = stored[key]
        if (typeof value === 'number' && Number.isFinite(value) && value >= 0) this.totals[key] = value
      }
      if (typeof stored.firstAt === 'string') this.totals.firstAt = stored.firstAt
      if (typeof stored.lastAt === 'string') this.totals.lastAt = stored.lastAt
      if (stored.byModel !== null && typeof stored.byModel === 'object') {
        for (const [id, value] of Object.entries(stored.byModel)) {
          if (value === null || typeof value !== 'object') continue
          this.totals.byModel[id] = {
            requests: Number(value.requests) || 0,
            inputTokens: Number(value.inputTokens) || 0,
            outputTokens: Number(value.outputTokens) || 0,
            spentUsd: Number(value.spentUsd) || 0,
          }
        }
      }
    } catch {
      /* A corrupt cache is not worth failing a mount over; start clean. */
    }
  }

  /** Write the totals back, best effort. */
  saveTotals() {
    try {
      this.dependencies.writeFile(this.totalsPath(), JSON.stringify(this.totals))
    } catch {
      /* A failed write only costs history across a restart. */
    }
  }

  /**
   * Fold one settled call into the totals.
   *
   * @param model - the model id the request named.
   * @param usage - the harness token usage from the stream's `usage` chunk.
   * @param money - the provider's own billing block when the response carried
   *   one; absent when another adapter served the route, in which case the call
   *   is priced from the catalog instead.
   */
  recordUsage(model, usage, money) {
    const totals = this.totals
    const entry = totals.byModel[model] ?? (totals.byModel[model] = {
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      spentUsd: 0,
    })
    const priced = this.catalog?.find((candidate) => candidate.id === model)
    const reported = typeof money?.allowance === 'number' && Number.isFinite(money.allowance)
      ? money.allowance
      : undefined
    const spent = reported ?? priceCall(priced, usage)
    const listCost = typeof money?.listCost === 'number' && Number.isFinite(money.listCost) ? money.listCost : spent
    const at = new Date().toISOString()

    totals.requests += 1
    totals.inputTokens += usage.inputTokens ?? 0
    totals.outputTokens += usage.outputTokens ?? 0
    totals.cacheReadTokens += usage.cacheReadTokens ?? 0
    totals.reasoningTokens += usage.reasoningTokens ?? 0
    totals.spentUsd += spent
    totals.listCostUsd += listCost
    totals.firstAt ??= at
    totals.lastAt = at

    entry.requests += 1
    entry.inputTokens += usage.inputTokens ?? 0
    entry.outputTokens += usage.outputTokens ?? 0
    entry.spentUsd += spent

    this.saveTotals()
  }

  /**
   * The plan's monthly dollar allowance, estimated from the catalog.
   *
   * `go.monthly_usage.go` is a PER-MODEL figure — the dollars that model's
   * share of the plan is worth — not the account total, so no single value here
   * is the plan allowance. It is only used before any traffic exists, when the
   * percentage cannot be divided by a spend figure; the largest value is the
   * closest available lower bound and is reported as an estimate.
   *
   * @returns the estimated allowance in dollars, or `undefined`.
   */
  async planAllowance() {
    const models = await this.refreshCatalog(undefined)
    let best
    for (const model of models) {
      if (typeof model.allowanceUsd !== 'number' || !Number.isFinite(model.allowanceUsd)) continue
      best = best === undefined ? model.allowanceUsd : Math.max(best, model.allowanceUsd)
    }
    return best
  }

  /** A detached copy of the totals. */
  snapshotTotals() {
    const totals = this.totals
    return {
      requests: totals.requests,
      inputTokens: totals.inputTokens,
      outputTokens: totals.outputTokens,
      cacheReadTokens: totals.cacheReadTokens,
      reasoningTokens: totals.reasoningTokens,
      spentUsd: totals.spentUsd,
      listCostUsd: totals.listCostUsd,
      ...(totals.firstAt === undefined ? {} : { firstAt: totals.firstAt }),
      ...(totals.lastAt === undefined ? {} : { lastAt: totals.lastAt }),
      byModel: Object.fromEntries(Object.entries(totals.byModel).map(([id, value]) => [id, { ...value }])),
    }
  }

  /** Describe the route for selectors. */
  providerInfo(provider) {
    return { id: provider, name: this.dependencies.options().displayName }
  }

  /** Use the harness default retry policy. */
  providerRetryPolicy() {
    return undefined
  }

  /** This route declares no provider-side image pricing. */
  imageRequestPricing() {
    return undefined
  }

  /** Send each request image at its stored size (the harness `ImageRequestTarget` shape). */
  imageRequestTarget(_provider, _model, image) {
    return { width: image.width, height: image.height, maxImageBytes: image.bytes, imageTargetBytes: image.bytes }
  }

  /**
   * Refresh the live directory, keeping the last good one on any failure.
   *
   * @param signal - optional cancellation for the directory fetch.
   * @returns the catalog this route serves.
   */
  async refreshCatalog(signal) {
    if (this.catalog !== undefined && Date.now() - this.catalogAt < CATALOG_TTL_MS) return this.catalog
    let key
    try {
      key = await this.dependencies.resolveApiKey()
    } catch {
      return this.catalog ?? this.dependencies.fallbackCatalog()
    }
    try {
      const response = await this.dependencies.fetch(joinUrl(this.dependencies.options().baseURL, '/v1/models'), {
        headers: {
          ...this.dependencies.attributionHeaders(),
          authorization: `Bearer ${key}`,
          accept: 'application/json',
        },
        signal,
        redirect: 'error',
      })
      if (!response.ok) return this.catalog ?? this.dependencies.fallbackCatalog()
      const models = parseCatalog(await response.json())
      if (models.length === 0) return this.catalog ?? this.dependencies.fallbackCatalog()
      this.catalog = models
      this.catalogAt = Date.now()
      return models
    } catch {
      return this.catalog ?? this.dependencies.fallbackCatalog()
    }
  }

  /** Advertise the models this route serves. */
  async listModels(provider) {
    const allowed = this.dependencies.options().models
    const filter = allowed.length === 0 ? undefined : new Set(allowed)
    const models = await this.refreshCatalog(undefined)
    return models
      .filter((model) => filter === undefined || filter.has(model.id))
      .map((model) => {
        const info = modelInfo(provider, model)
        return {
          provider,
          id: info.id,
          name: info.name,
          ...(info.description === undefined ? {} : { description: info.description }),
          inputModalities: info.inputModalities,
        }
      })
  }

  /** Resolve one exact model's capability metadata. */
  async resolveModel(provider, model, signal) {
    const models = await this.refreshCatalog(signal)
    const entry = models.find((candidate) => candidate.id === model)
    if (entry === undefined) {
      return {
        provider,
        id: model,
        name: model,
        context: { contextWindow: DEFAULT_CONTEXT_WINDOW },
        defaultMaxTokens: DEFAULT_MAX_TOKENS,
      }
    }
    return modelInfo(provider, entry)
  }

  /** Bind one adapter generation to the metadata and config it will dispatch with. */
  async prepareCall(provider, model, signal) {
    const info = await this.resolveModel(provider, model, signal)
    const config = this.dependencies.options()
    return {
      model: info,
      stream: (options) => this.generate(options, info, config),
    }
  }

  /** Stream one call under the current configuration snapshot. */
  stream(options) {
    const adapter = this
    return (async function* current() {
      const info = await adapter.resolveModel(options.provider, options.model, options.signal)
      yield* adapter.generate(options, info, adapter.dependencies.options())
    })()
  }

  /**
   * Resolve the image occurrences one request carries.
   *
   * @param messages - the request history.
   * @param allowed - whether this route accepts images at all.
   * @returns data URLs keyed by attachment id.
   */
  async resolveImages(messages, allowed) {
    const images = new Map()
    if (!allowed) return images
    for (const message of messages) {
      for (const block of message.content ?? []) {
        if (block.type !== 'image') continue
        const id = String(block.attachment.attachmentId)
        if (images.has(id)) continue
        const url = await this.dependencies.imageDataUrl(block.attachment).catch(() => undefined)
        if (url !== undefined) images.set(id, url)
      }
    }
    return images
  }

  /**
   * Stream one Chat Completions call.
   *
   * Provider failures become one terminal `finish` chunk rather than a throw,
   * because the harness stream protocol expects that shape.
   *
   * @param options - the harness request.
   * @param info - the model metadata resolved for this dispatch.
   * @param config - the configuration snapshot captured for this dispatch.
   */
  async *generate(options, info, config) {
    const signal = options.signal
    let key
    try {
      key = await this.dependencies.resolveApiKey()
    } catch (error) {
      yield failureChunk({ message: error instanceof Error ? error.message : String(error), code: 'MISSING_CREDENTIAL' }, false)
      return
    }

    const supportsImages = (info.inputModalities ?? ['text']).includes('image')
    const images = await this.resolveImages(options.messages, supportsImages)

    const messages = []
    if (typeof options.system === 'string' && options.system.length > 0) {
      messages.push({ role: 'system', content: options.system })
    }
    for (const message of options.messages) {
      const wire = serializeMessage(message, images)
      if (wire !== undefined) messages.push(wire)
    }

    const tools = serializeTools(options.tools)
    const body = {
      model: options.model,
      messages,
      stream: true,
      stream_options: { include_usage: true },
      ...(tools === undefined ? {} : { tools }),
      ...(options.temperature === undefined ? {} : { temperature: options.temperature }),
      ...(options.maxTokens === undefined ? {} : { max_tokens: options.maxTokens }),
      ...(options.reasoningEffort === undefined || !config.reasoning
        ? {}
        : { reasoning_effort: String(options.reasoningEffort) }),
    }

    const headers = {
      ...this.dependencies.attributionHeaders(),
      'content-type': 'application/json',
      accept: 'text/event-stream',
      authorization: `Bearer ${key}`,
      ...(config.sessionHeader && options.sessionId !== undefined
        ? { [SESSION_HEADER]: String(options.sessionId) }
        : {}),
    }

    let response
    try {
      response = await this.dependencies.fetch(joinUrl(config.baseURL, '/openai/v1/chat/completions'), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal,
        redirect: 'error',
      })
    } catch (error) {
      const aborted = signal?.aborted === true
      yield failureChunk(
        { message: aborted ? 'OpenCode Go request aborted' : 'OpenCode Go transport failed', code: aborted ? 'ABORTED' : 'TRANSPORT' },
        aborted,
      )
      return
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      yield failureChunk(
        {
          message: `OpenCode Go rejected the request: ${errorDetail(text)}`,
          code: failureCode(response.status),
          status: response.status,
          providerRetryAfterMs: retryAfterMs(response.headers),
        },
        false,
      )
      return
    }
    if (response.body === null) {
      yield failureChunk({ message: 'OpenCode Go returned no response body', code: 'EMPTY_RESPONSE' }, false)
      return
    }

    try {
      yield* this.translate(response.body, signal, options.model)
    } catch (error) {
      if (signal?.aborted === true) {
        yield failureChunk({ message: 'OpenCode Go request aborted', code: 'ABORTED' }, true)
        return
      }
      yield failureChunk(
        {
          message: error instanceof Error ? error.message : String(error),
          code: typeof error?.code === 'string' ? error.code : 'MALFORMED_RESPONSE',
        },
        false,
      )
    }
  }

  /**
   * Translate Go SSE frames into the harness stream protocol.
   *
   * Blocks open on their first delta and close before usage and the terminal
   * finish, so the chunk order the protocol requires always holds.
   *
   * @param body - the response body byte stream.
   * @param signal - caller cancellation.
   */
  async *translate(body, signal, model) {
    const blocks = new Map()
    let nextIndex = 0
    let usage
    let money
    let finishReason

    const open = (key, blockType) => {
      const block = { index: nextIndex, blockType, text: '', id: undefined, name: '', args: '' }
      nextIndex += 1
      blocks.set(key, block)
      return block
    }

    for await (const frame of sseFrames(body, signal)) {
      const data = frameData(frame)
      if (data === undefined || data.length === 0) continue
      if (data === '[DONE]') break
      let event
      try {
        event = JSON.parse(data)
      } catch {
        throw codedError('OpenCode Go stream contains invalid JSON', 'MALFORMED_RESPONSE')
      }
      if (event !== null && typeof event === 'object' && event.error !== undefined && event.error !== null) {
        throw codedError(`OpenCode Go stream error: ${errorDetail(JSON.stringify(event))}`, 'SERVER')
      }
      if (event.usage !== undefined && event.usage !== null) {
        const prompt = Number(event.usage.prompt_tokens)
        const completion = Number(event.usage.completion_tokens)
        const total = Number(event.usage.total_tokens)
        const cached = Number(event.usage.prompt_tokens_details?.cached_tokens)
        const reasoning = Number(event.usage.completion_tokens_details?.reasoning_tokens)
        usage = {
          inputTokens: Number.isFinite(prompt) ? prompt : 0,
          outputTokens: Number.isFinite(completion) ? completion : 0,
          ...(Number.isFinite(total) ? { totalTokens: total } : {}),
          ...(Number.isFinite(cached) ? { cacheReadTokens: cached } : {}),
          ...(Number.isFinite(reasoning) ? { reasoningTokens: reasoning } : {}),
        }
        /*
         * The provider's own billing block. `allowance` is the real dollar
         * amount this request drew from the plan; summing it is how the panel
         * reports actual consumption rather than an estimate.
         */
        const billing = event.usage.opencode
        if (billing !== null && typeof billing === 'object') {
          const allowance = Number(billing.allowance)
          const listCost = Number(billing.list_cost)
          money = {
            ...(Number.isFinite(allowance) ? { allowance } : {}),
            ...(Number.isFinite(listCost) ? { listCost } : {}),
          }
        }
      }
      const choice = Array.isArray(event.choices) ? event.choices[0] : undefined
      if (choice === undefined || choice === null) continue
      const delta = choice.delta !== null && typeof choice.delta === 'object' ? choice.delta : {}

      if (typeof delta.reasoning_content === 'string' && delta.reasoning_content.length > 0) {
        let block = blocks.get('reasoning')
        if (block === undefined) {
          block = open('reasoning', 'reasoning')
          yield { type: 'block-start', index: block.index, blockType: 'reasoning' }
        }
        block.text += delta.reasoning_content
        yield { type: 'reasoning-delta', index: block.index, text: delta.reasoning_content }
      }

      if (typeof delta.content === 'string' && delta.content.length > 0) {
        let block = blocks.get('text')
        if (block === undefined) {
          block = open('text', 'text')
          yield { type: 'block-start', index: block.index, blockType: 'text' }
        }
        block.text += delta.content
        yield { type: 'text-delta', index: block.index, text: delta.content }
      }

      if (Array.isArray(delta.tool_calls)) {
        for (const call of delta.tool_calls) {
          const slot = Number.isSafeInteger(call.index) ? call.index : 0
          const key = `tool-${slot}`
          let block = blocks.get(key)
          const id = typeof call.id === 'string' && call.id.length > 0 ? call.id : undefined
          const name = call.function?.name
          if (block === undefined) {
            block = open(key, 'tool-call')
            block.id = id ?? `call_${slot}`
            block.name = typeof name === 'string' ? name : ''
            yield { type: 'block-start', index: block.index, blockType: 'tool-call' }
            yield { type: 'tool-call-delta', index: block.index, id: block.id, name: block.name, argumentsDelta: '' }
          } else {
            if (id !== undefined) block.id = id
            if (typeof name === 'string' && name.length > 0) block.name = name
          }
          const args = call.function?.arguments
          if (typeof args === 'string' && args.length > 0) {
            block.args += args
            yield { type: 'tool-call-delta', index: block.index, id: block.id, argumentsDelta: args }
          }
        }
      }

      if (typeof choice.finish_reason === 'string' && choice.finish_reason.length > 0) finishReason = choice.finish_reason
    }

    if (blocks.size === 0) throw codedError('OpenCode Go returned no content', 'EMPTY_RESPONSE')
    for (const block of [...blocks.values()].sort((left, right) => left.index - right.index)) {
      if (block.blockType === 'text') {
        yield { type: 'block-end', index: block.index, block: { type: 'text', text: block.text } }
      } else if (block.blockType === 'reasoning') {
        yield { type: 'block-end', index: block.index, block: { type: 'reasoning', text: block.text } }
      } else {
        yield {
          type: 'block-end',
          index: block.index,
          block: { type: 'tool-call', id: block.id, name: block.name, arguments: block.args.length === 0 ? '{}' : block.args },
        }
      }
    }
    if (usage !== undefined) {
      this.recordUsage(model, usage, money)
      yield { type: 'usage', usage }
    }
    const hasToolCall = [...blocks.values()].some((block) => block.blockType === 'tool-call')
    yield {
      type: 'finish',
      reason:
        finishReason === 'length'
          ? { kind: 'max-tokens' }
          : hasToolCall
            ? { kind: 'tool-calls' }
            : { kind: 'stop' },
    }
  }
}

/** Build one error carrying a provider-neutral code. */
function codedError(message, code) {
  const error = new Error(message)
  error.code = code
  return error
}

/** Send one JSON response with no caching. */
function sendJson(res, status, value) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(value))
}

/** Whether a browser request comes from this machine. */
function loopbackOrigin(req) {
  const origin = req.headers.origin
  if (origin === undefined) return true
  try {
    const { hostname } = new URL(origin)
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1'
  } catch {
    return false
  }
}

/** Read one bounded JSON object body. */
async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.byteLength
    if (size > 1_048_576) throw new Error('request body too large')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') return {}
  const parsed = JSON.parse(text)
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('body must be a JSON object')
  return parsed
}

/**
 * Name one credential reference.
 *
 * `@deepseek-ai/dsh-credentials` owns the branding helper, but importing it
 * would make this bundle depend on a harness package that its own directory
 * cannot resolve, so the grammar is checked here and the string passed through.
 */
function credentialRefOf(value) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
    throw new Error(`credential ref "${value}" must be a shell identifier such as OPENCODE_API_KEY`)
  }
  return value
}

/** This plugin needs the LLM registry. */
export const inject = ['llm']

/**
 * Mount the provider route, its model discovery, and its usage route.
 *
 * @param ctx - plugin context with `llm` injected.
 * @param config - the Loader row's configuration.
 */
export function apply(ctx, config) {
  const options = () => {
    const raw = readField(config, {})
    const models = readField(raw.models, [])
    return {
      apiKeyEnv: readField(raw.apiKeyEnv, DEFAULT_CREDENTIAL_REF),
      displayName: readField(raw.displayName, 'OpenCode Go'),
      baseURL: readField(raw.baseURL, DEFAULT_BASE_URL),
      models: Array.isArray(models) ? models.filter((id) => typeof id === 'string' && id.length > 0) : [],
      reasoning: readField(raw.reasoning, true) !== false,
      sessionHeader: readField(raw.sessionHeader, true) !== false,
    }
  }

  /*
   * The User-Agent keeps two requests apart in the gateway's logs, and the
   * version is read from the package that is actually installed instead of a
   * constant that goes stale at the next release.
   */
  let reportedVersion
  const pluginVersion = () => {
    if (reportedVersion === undefined) {
      try {
        const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
        reportedVersion = typeof manifest?.version === 'string' ? manifest.version : '0.0.0'
      } catch {
        reportedVersion = '0.0.0'
      }
    }
    return reportedVersion
  }
  const attributionHeaders = () => ({ 'user-agent': `dsh-connect-opencode-go/${pluginVersion()}` })

  const resolveApiKey = async () => {
    const ref = options().apiKeyEnv
    const credentials = ctx.get('credentials')
    if (credentials !== undefined) {
      const hit = await credentials.resolve(ref)
      if (hit !== undefined && hit.value.length > 0) return hit.value.trim()
    }
    const ambient = process.env[ref]
    if (typeof ambient === 'string' && ambient.trim().length > 0) return ambient.trim()
    throw new Error(
      `dsh-connect-opencode-go: no API key for provider route "${PROVIDER}"; store ${ref} through the credentials service (the web Models page writes it), or export ${ref} in the launching environment`,
    )
  }

  const fallbackCatalog = () =>
    FALLBACK_MODELS.map((model) => ({ ...model, input: [...model.input], reasoning: [...model.reasoning] }))

  const imageDataUrl = async (attachment) => {
    const attachments = ctx.get('attachments')
    if (attachments === undefined) return undefined
    const stored = await attachments.readImage(attachment)
    return `data:${stored.ref.mediaType};base64,${Buffer.from(stored.data).toString('base64')}`
  }

  /**
   * Where the durable totals live.
   *
   * `DSH_HOME` is the harness home the launcher exports; without it the
   * conventional per-user location is used. Keeping the file beside the harness
   * home means it survives profile reloads and plugin reinstalls.
   */
  const totalsPath = () => {
    const base = process.env.DSH_HOME ?? joinPath(process.env.USERPROFILE ?? process.env.HOME ?? '.', '.dsh')
    return joinPath(base, 'opencode-go-totals.json')
  }

  const adapter = new OpenCodeGoAdapter({
    options,
    resolveApiKey,
    fallbackCatalog,
    imageDataUrl,
    attributionHeaders,
    fetch: (url, init) => fetch(url, init),
    totalsPath,
    readFile: (path) => {
      try {
        return readFileSync(path, 'utf8')
      } catch {
        return undefined
      }
    },
    writeFile: (path, text) => {
      try {
        writeFileSync(path, text, 'utf8')
      } catch {
        /* A failed write only costs history across a restart. */
      }
    },
  })

  /*
   * The model selection lives in `llm-pi-ai`'s own row, because that plugin
   * serves the route: its `providers["opencode-go"].models` list replaces the
   * route's catalog wholesale and is declared volatile, so writing it is
   * reconciled in place. This connector therefore edits ANOTHER row, which is
   * why every path below is defensive: the row may be absent, owned by a
   * different layer, or replaced while the write is in flight.
   */
  /*
   * The row is identified by `options.id` — the Loader entry id, such as
   * `include:llm-pi-ai` — and by the module name it loads. `options.name` is the
   * patch-layer name, which is absent for a row a bundle inserts, so matching on
   * it silently finds nothing and every write becomes a no-op.
   */
  const PI_AI_MODULE = '@deepseek-ai/dsh-llm-pi-ai'
  const piAiEntry = () => {
    const editor = ctx.get('configEditor')
    if (editor === undefined) return undefined
    const rows = editor.entries()
    return rows.find((entry) => {
      const options = entry?.options
      if (options === undefined || options === null) return false
      const name = typeof options.name === 'string' ? options.name : undefined
      const id = typeof options.id === 'string' ? options.id : undefined
      return name === PI_AI_MODULE || id === 'llm-pi-ai' || id === 'include:llm-pi-ai'
    })
  }

  const canEditModels = () => piAiEntry() !== undefined

  /** Whether some plugin currently serves the route. */
  const routeServed = () => {
    try {
      return ctx.llm.listProviders().some((entry) => entry.id === PROVIDER)
    } catch {
      return false
    }
  }

  /**
   * Make sure `llm-pi-ai` configures this route at all.
   *
   * A DSH upgrade can rewrite the profile patch and drop the row that enabled
   * the provider, which leaves the route unregistered and every model
   * unresolvable. The route's own settings live in pi-ai's row, so restoring it
   * means writing the minimum profile — the credential reference — and letting
   * pi-ai register the route with its whole installed catalog.
   *
   * `editRow` is used rather than `edit` because the row belongs to the bundle
   * layer and may not be listed by an `insert` item of the profile patch.
   *
   * @returns whether the route is served afterwards.
   */
  const ensureRouteConfigured = async () => {
    if (routeServed()) return true
    const editor = ctx.get('configEditor')
    const entry = piAiEntry()
    if (editor === undefined) {
      ctx.logger.warn('dsh-connect-opencode-go: no configEditor in this profile, so the route cannot be restored')
      return false
    }
    if (entry === undefined) {
      let ids = []
      try {
        ids = editor.entries().map((row) => row?.options?.id ?? '?')
      } catch {
        ids = []
      }
      ctx.logger.warn(
        'dsh-connect-opencode-go: no %s row is addressable (rows: %s)',
        PI_AI_MODULE,
        ids.join(', ') || 'none',
      )
      return false
    }
    try {
      const write = async (current) => {
        const providers = current.providers !== null && typeof current.providers === 'object' ? current.providers : {}
        const profile = providers[PROVIDER] !== null && typeof providers[PROVIDER] === 'object' ? providers[PROVIDER] : {}
        return {
          ...current,
          providers: {
            ...providers,
            [PROVIDER]: { apiKeyEnv: options().apiKeyEnv, ...profile },
          },
        }
      }
      if (typeof editor.editRow === 'function') await editor.editRow(entry, write)
      else await editor.edit(entry, write)
      ctx.logger.info('dsh-connect-opencode-go: restored the "%s" route configuration', PROVIDER)
    } catch (error) {
      ctx.logger.warn('dsh-connect-opencode-go: could not restore the route configuration: %s', error instanceof Error ? error.message : String(error))
      return false
    }
    return routeServed()
  }

  /** The ids currently selected for this route; an empty list means "all". */
  const selectedModels = () => {
    const editor = ctx.get('configEditor')
    const entry = piAiEntry()
    if (editor === undefined || entry === undefined) return []
    try {
      const row = editor.configuration().find((candidate) => candidate.entry === entry)
      const providers = row?.override?.providers ?? row?.inherited?.providers
      const profile = providers?.[PROVIDER]
      const models = profile?.models
      if (!Array.isArray(models)) return []
      /* Each entry is a model profile object, not a bare id. */
      return models
        .map((model) => (typeof model === 'string' ? model : typeof model?.id === 'string' ? model.id : undefined))
        .filter((id) => typeof id === 'string')
    } catch {
      return []
    }
  }

  /**
   * Replace this route's model selection.
   *
   * `llm-pi-ai`'s schema types each entry as a model profile object, and it
   * resolves a model's wire protocol from `request.api`, the catalog base, or
   * the route's shared catalog protocol — never from the entry itself. So a
   * model whose endpoint speaks a different protocol than this route cannot be
   * listed here at all, and the only honest behaviour is to refuse it with a
   * message that says which ones those are.
   *
   * @param ids - model ids to expose; empty means "every model".
   * @returns the accepted ids and the ones this route cannot serve.
   */
  const writeSelectedModels = async (ids) => {
    const editor = ctx.get('configEditor')
    const entry = piAiEntry()
    if (editor === undefined || entry === undefined) {
      throw new Error('This profile cannot edit the llm-pi-ai row, so the model selection cannot be saved here.')
    }
    const catalog = await adapter.refreshCatalog(undefined).catch(() => [])
    const byId = new Map(catalog.map((model) => [model.id, model]))
    const models = ids.map((id) => {
      const model = byId.get(id)
      return {
        id,
        ...(model?.name === undefined ? {} : { name: model.name }),
        ...(model?.contextWindow === undefined ? {} : { contextWindow: model.contextWindow }),
        ...(model?.maxTokens === undefined ? {} : { maxTokens: model.maxTokens }),
        ...(model?.input === undefined ? {} : { input: [...model.input] }),
      }
    })
    await editor.edit(entry, (current) => {
      const providers = current.providers !== null && typeof current.providers === 'object' ? current.providers : {}
      const profile = providers[PROVIDER] !== null && typeof providers[PROVIDER] === 'object' ? providers[PROVIDER] : {}
      return {
        ...current,
        providers: {
          ...providers,
          [PROVIDER]: { ...profile, models },
        },
      }
    })
  }

  /**
   * Which catalog models this route can actually serve, and why not.
   *
   * `llm-pi-ai` resolves a model's wire protocol from the route, never from the
   * entry, so a model its installed catalog does not describe has no protocol
   * and cannot be listed. The authoritative test is the LLM service's own
   * resolution path, so each id is resolved through it; the refusal message it
   * raises is exactly what a user needs to understand the limitation, so it is
   * reported rather than reduced to a boolean.
   *
   * @param ids - candidate model ids.
   * @returns the ids this route serves, and the rejected ones with reasons.
   */
  const classifyModels = async (ids) => {
    const usable = []
    const unusable = []
    for (const id of ids) {
      try {
        await ctx.llm.resolveModelInfo(PROVIDER, id)
        usable.push(id)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        unusable.push({ id, reason: message })
      }
    }
    return { usable, unusable }
  }

  const settingsNs = ctx.fiber?.entry?.options?.id ?? 'dsh-connect-opencode-go'

  /*
   * This connector is the SURFACE for the route, never its wire implementation.
   *
   * `@deepseek-ai/dsh-llm-pi-ai` ships a complete `opencode-go` provider in its
   * installed catalog: four protocols, the required `x-opencode-session`
   * header, and a model directory carrying context windows, output caps,
   * reasoning levels and per-token cost. That provider activates when the
   * profile configures it, and pi-ai then registers the route together with
   * every other configured provider in ONE registration.
   *
   * So this bundle must never register an adapter for the route, not even a
   * fallback. pi-ai commits its whole route set atomically, so a route already
   * taken fails the ENTIRE plugin — every other provider it serves (xiaomi,
   * and whatever else the profile configured) disappears from Settings with it.
   * The profile enables the provider instead:
   *
   *     - id: llm-pi-ai
   *       config:
   *         providers:
   *           opencode-go:
   *             apiKeyEnv: OPENCODE_API_KEY
   *
   * What this bundle adds is everything pi-ai does not have: the key entry
   * card, the allowance strip and its panel, and local token accounting.
   */

  /*
   * Fold every settled `opencode-go` stream into the totals.
   *
   * This sits on the service rather than in an adapter, so it counts traffic
   * whichever plugin actually serves the route. It reads the token usage from
   * the harness `usage` chunk; the provider's own `opencode` billing block is
   * not part of that vocabulary, so when pi-ai serves the route the money comes
   * from the adapter's own capture and this listener only adds tokens.
   */
  ctx.on('llm/stream', (options, next) => {
    const stream = next()
    if (options?.provider !== PROVIDER) return stream
    const model = String(options.model ?? '')
    return (async function* counted() {
      for await (const chunk of stream) {
        if (chunk?.type === 'usage' && chunk.usage !== undefined) adapter.recordUsage(model, chunk.usage, undefined)
        yield chunk
      }
    })()
  })

  /*
   * Discovery is offered for the settings namespace this bundle owns, which
   * only the add-provider draft uses; the saved row's discovery comes from
   * pi-ai, which owns that namespace.
   */
  ctx.llm.registerModelDiscovery(settingsNs, async () => {
    const models = await adapter.refreshCatalog(undefined)
    return models.map((model) => ({
      id: model.id,
      name: model.name,
      ...(model.contextWindow === undefined ? {} : { contextWindow: model.contextWindow }),
      ...(model.maxTokens === undefined ? {} : { maxTokens: model.maxTokens }),
      inputModalities: [...model.input],
    }))
  })

  /*
   * `webServer` is optional: a headless profile has no HTTP carrier, and the
   * provider plus the model picker still work there. Registration therefore
   * happens inside `ctx.inject`, which runs once the service actually exists —
   * a plain `ctx.get('webServer')` at `apply` time can read `undefined` because
   * Cordis has not resolved the injection yet, which silently leaves every
   * route unregistered and every request answered by the SPA fallback.
   */
  ctx.inject(['webServer'], (scope) => {
    /*
     * Restore the route if an upgrade dropped its configuration, so the plugin
     * recovers on its own instead of needing the profile edited by hand.
     *
     * `configEditor` is a separate service, so this runs under its own
     * injection: waiting for it here is what makes the restore happen at all.
     * The restore is also retried from the models route, because the editor can
     * still be settling when the first request arrives.
     */
    ctx.inject(['configEditor'], () => {
      ctx.effect(() => {
        let live = true
        ensureRouteConfigured().then((ok) => {
          if (!ok && live) {
            ctx.logger.warn('dsh-connect-opencode-go: provider route "%s" is not served; enable it in llm-pi-ai', PROVIDER)
          }
        })
        return () => {
          live = false
        }
      }, 'dsh-connect-opencode-go: route self-check')
    })

    scope.effect(() => {
      const disposeUsage = scope.webServer.register({
        kind: 'exact',
        path: USAGE_PATH,
        /*
         * `anonymous` is deliberate: since DSH 0.3.0 a named route defaults to
         * `required`, which refuses any request without an admitted Peer. These
         * routes serve the plugin's own UI over loopback and enforce their own
         * origin check, so they ask for no session credential — the same
         * posture `dsh-connect-workbuddy` takes for its read routes.
         */
        auth: 'anonymous',
        handler: async (req, res) => {
          if (req.method !== 'GET') {
            sendJson(res, 405, { error: 'method not allowed' })
            return
          }
          try {
            const key = await resolveApiKey()
            const response = await fetch(joinUrl(options().baseURL, '/v1/usage'), {
              headers: { ...attributionHeaders(), authorization: `Bearer ${key}`, accept: 'application/json' },
              redirect: 'error',
            })
            if (!response.ok) {
              sendJson(res, response.status, {
                error: `usage request failed with HTTP ${response.status}`,
                code: response.status === 401 ? 'AUTH' : response.status === 403 ? 'QUOTA' : 'HTTP',
                totals: adapter.snapshotTotals(),
              })
              return
            }
            const payload = await response.json()
            const totals = adapter.snapshotTotals()
            /*
             * Reconstruct the real balance.
             *
             * Go reports a percentage of the plan's allowance, never a balance.
             * The allowance itself is derivable: the catalog publishes each
             * model's monthly dollar allowance, and `spent / (percent / 100)`
             * agrees with it once there is traffic. The percentage is therefore
             * reported alongside the dollars this connector has actually
             * charged, and the two are reconciled into `remaining` here so the
             * UI never has to guess.
             */
            const monthly = payload?.usage?.monthly
            const percent = typeof monthly?.percent === 'number' ? monthly.percent : undefined
            const spentUsd = totals.spentUsd
            /*
             * `derived` is true only when the allowance came from dividing this
             * connector's own spend by the reported percentage: that is an
             * estimate, because it trusts the local ledger to be complete. With
             * no traffic the catalog's per-model figure is the best available
             * bound and is likewise an estimate, never a measured total.
             */
            const derived = percent !== undefined && percent > 0 && spentUsd > 0
            const allowanceUsd = derived ? spentUsd / (percent / 100) : await adapter.planAllowance()
            const balance = allowanceUsd === undefined
              ? undefined
              : {
                  allowanceUsd,
                  spentUsd,
                  remainingUsd: Math.max(0, allowanceUsd - spentUsd),
                  percent: percent ?? 0,
                  estimated: true,
                }
            sendJson(res, 200, {
              ...payload,
              provider: PROVIDER,
              displayName: options().displayName,
              baseURL: options().baseURL,
              ...(balance === undefined ? {} : { balance }),
              totals,
            })
          } catch (error) {
            sendJson(res, 200, {
              usage: undefined,
              error: error instanceof Error ? error.message : String(error),
              code: 'MISSING_CREDENTIAL',
              totals: adapter.snapshotTotals(),
            })
          }
        },
      })

      /*
       * One route serves the whole credential surface: GET describes, POST
       * stores, DELETE clears. Registering three routes on one path would let
       * whichever registration the server keys last shadow the others, so the
       * method is dispatched here instead.
       */
      const disposeKey = scope.webServer.register({
        kind: 'exact',
        path: KEY_PATH,
        auth: 'anonymous',
        handler: async (req, res) => {
          const credentials = ctx.get('credentials')
          const ref = credentialRefOf(options().apiKeyEnv)

          if (req.method === 'GET') {
            try {
              if (credentials === undefined) {
                sendJson(res, 200, { ref: String(ref), configured: false, writable: false, source: 'none' })
                return
              }
              const info = await credentials.describe(ref)
              sendJson(res, 200, {
                ref: String(ref),
                configured: info.configured === true,
                writable: info.writable === true,
                source: typeof info.source === 'string' ? info.source : 'none',
              })
            } catch (error) {
              sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
            }
            return
          }

          if (req.method !== 'POST' && req.method !== 'DELETE') {
            sendJson(res, 405, { error: 'method not allowed' })
            return
          }
          if (!loopbackOrigin(req)) {
            sendJson(res, 403, { error: 'origin-not-trusted' })
            return
          }
          if (credentials === undefined) {
            sendJson(res, 503, { error: 'This profile has no credentials service, so the key cannot be stored.' })
            return
          }

          try {
            if (req.method === 'DELETE') {
              await credentials.unset(ref)
              sendJson(res, 200, { ref: String(ref), configured: false })
              return
            }
            const body = await readJsonBody(req)
            const value = typeof body.key === 'string' ? body.key.trim() : ''
            if (value.length === 0) {
              sendJson(res, 400, { error: 'Enter an API key first.' })
              return
            }
            if (!/^[\x21-\x7e]+$/.test(value)) {
              sendJson(res, 400, { error: 'The key contains characters an HTTP header cannot carry.' })
              return
            }
            /* Prove the key before storing it, so a typo is reported instead of saved. */
            const probe = await fetch(joinUrl(options().baseURL, '/v1/usage'), {
              headers: { ...attributionHeaders(), authorization: `Bearer ${value}`, accept: 'application/json' },
              redirect: 'error',
            })
            if (probe.status === 401) {
              sendJson(res, 400, { error: 'OpenCode rejected this key (HTTP 401). Check it and try again.' })
              return
            }
            await credentials.set(ref, value)
            sendJson(res, 200, { ref: String(ref), configured: true, verified: probe.ok })
          } catch (error) {
            sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
          }
        },
      })

      /*
       * Which Go models reach the model picker.
       *
       * `llm-pi-ai` serves the route, so its `providers["opencode-go"].models`
       * list is the only supported way to narrow the catalog: the field replaces
       * the route's model set wholesale and is declared volatile, so an edit is
       * reconciled in place without restarting the plugin. GET reports the full
       * directory joined with the current selection; POST writes the selection
       * back through the config editor.
       */
      const disposeModels = scope.webServer.register({
        kind: 'exact',
        path: MODELS_PATH,
        auth: 'anonymous',
        handler: async (req, res) => {
          if (req.method !== 'GET' && req.method !== 'POST') {
            sendJson(res, 405, { error: 'method not allowed' })
            return
          }

          const catalog = await adapter.refreshCatalog(undefined).catch(() => [])
          const selected = selectedModels()

          if (req.method === 'GET') {
            /* A dropped configuration leaves every model unresolvable; restore
               the route first so the picker reflects the real capability. */
            await ensureRouteConfigured()
            const { usable, unusable } = await classifyModels(catalog.map((model) => model.id))
            const usableSet = new Set(usable)
            const reasonOf = new Map(unusable.map((entry) => [entry.id, entry.reason]))
            sendJson(res, 200, {
              models: catalog.map((model) => ({
                id: model.id,
                name: model.name,
                ...(model.contextWindow === undefined ? {} : { contextWindow: model.contextWindow }),
                ...(model.maxTokens === undefined ? {} : { maxTokens: model.maxTokens }),
                input: [...model.input],
                ...(model.allowanceUsd === undefined ? {} : { allowanceUsd: model.allowanceUsd }),
                /* A model this route cannot resolve cannot be listed for it. */
                selectable: usableSet.has(model.id),
                ...(reasonOf.has(model.id) ? { reason: reasonOf.get(model.id) } : {}),
              })),
              selected,
              writable: canEditModels(),
              /* Reported so the UI can distinguish "cannot resolve" from
                 "the route is not configured at all". */
              routeServed: routeServed(),
            })
            return
          }

          if (!loopbackOrigin(req)) {
            sendJson(res, 403, { error: 'origin-not-trusted' })
            return
          }

          try {
            const body = await readJsonBody(req)
            const wanted = Array.isArray(body.models)
              ? body.models.filter((id) => typeof id === 'string' && id.length > 0)
              : undefined
            if (wanted === undefined) {
              sendJson(res, 400, { error: 'Send a "models" array of model ids.' })
              return
            }
            const known = new Set(catalog.map((model) => model.id))
            const unknown = wanted.filter((id) => !known.has(id))
            if (unknown.length > 0) {
              sendJson(res, 400, { error: `Unknown model id(s): ${unknown.join(', ')}` })
              return
            }
            /*
             * Refuse a model this route cannot serve, naming it. pi-ai derives a
             * model's protocol from the route rather than the entry, so such a
             * model has no protocol here and would fail every request.
             */
            if (wanted.length > 0) {
              const { unusable } = await classifyModels(wanted)
              if (unusable.length > 0) {
                sendJson(res, 400, {
                  error: `These models cannot be served by the opencode-go route: ${unusable.map((entry) => entry.id).join(', ')}`,
                  unusable,
                })
                return
              }
            }
            await writeSelectedModels(wanted)
            sendJson(res, 200, { selected: wanted })
          } catch (error) {
            sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
          }
        },
      })

      return () => {
        disposeUsage()
        disposeKey()
        disposeModels()
      }
    }, 'dsh-connect-opencode-go: plugin routes')
  })

  ctx.logger.info('dsh-connect-opencode-go: connector mounted for provider route "%s"', PROVIDER)
}
