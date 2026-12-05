/**
 * OpenCode Go provider adapter for DeepSeek Harness.
 *
 * Registers the `opencode-go` provider route on the shared `llm` service and
 * streams OpenAI Chat Completions requests to the OpenCode Go gateway
 * (`https://opencode.ai/inference/go/openai/v1`), authenticated with an
 * OpenCode Console personal API key.
 *
 * Go asks every client to identify itself with a stable per-conversation
 * session id in `x-opencode-session`, so this adapter sends the harness
 * Session id on every request. That is what lets the gateway route a
 * conversation consistently and reuse its prompt cache.
 *
 * The module deliberately imports nothing from `@deepseek-ai/*`: a bundle is
 * loaded from its own directory, whose `node_modules` need not contain the
 * harness packages, so the adapter implements the `LlmAdapter` contract
 * structurally and reports provider failures as terminal `finish` chunks
 * instead of throwing harness-typed errors.
 *
 * @module dsh-connect-opencode-go
 */

/** Provider route this adapter owns. */
export const PROVIDER = 'opencode-go'

/** Credential reference the API key is resolved from. */
export const DEFAULT_CREDENTIAL_REF = 'OPENCODE_API_KEY'

/** Go gateway root; the per-API paths are appended to it. */
export const DEFAULT_BASE_URL = 'https://opencode.ai/inference/go'

/** Plugin-owned usage route consumed by the browser half. */
export const USAGE_PATH = '/plugins/dsh-connect-opencode-go/usage'

/** Request header carrying the conversation id Go routes and caches on. */
const SESSION_HEADER = 'x-opencode-session'

/** Default context window when a model carries no advertised limit. */
const DEFAULT_CONTEXT_WINDOW = 262_144

/** Default output cap when a model carries no advertised limit. */
const DEFAULT_MAX_TOKENS = 32_768

/** How long one fetched directory is reused before another fetch. */
const CATALOG_TTL_MS = 5 * 60_000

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
  return {
    id,
    name: typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : id,
    ...(contextWindow === undefined ? {} : { contextWindow }),
    ...(maxTokens === undefined ? {} : { maxTokens }),
    input: input.length === 0 ? ['text'] : input,
    reasoning,
    ...(typeof entry.description === 'string' && entry.description.length > 0 ? { description: entry.description } : {}),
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

  /** Send each request image at its stored size. */
  imageRequestTarget(_provider, _model, image) {
    return { width: image.width, height: image.height, maxBytes: image.bytes }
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
      yield* this.translate(response.body, signal)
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
  async *translate(body, signal) {
    const blocks = new Map()
    let nextIndex = 0
    let usage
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
    if (usage !== undefined) yield { type: 'usage', usage }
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

  const attributionHeaders = () => ({ 'user-agent': 'dsh-connect-opencode-go/1.0.0' })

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

  const adapter = new OpenCodeGoAdapter({
    options,
    resolveApiKey,
    fallbackCatalog,
    imageDataUrl,
    attributionHeaders,
    fetch: (url, init) => fetch(url, init),
  })

  const settingsNs = ctx.fiber?.entry?.options?.id ?? 'dsh-connect-opencode-go'

  /*
   * Registration is guarded twice, because a route is a process singleton and
   * both registries refuse one that is already declared.
   *
   * `claim` covers the concurrent case: the row can be mounted more than once in
   * one process (an HMR remount, or a row reached through two composed layers),
   * and without a claim both mounts would call in before either commits.
   *
   * The live-registry check covers the leftover case: an earlier activation can
   * have committed its entry and then failed for an unrelated reason, leaving a
   * route whose owner is gone. Re-declaring it would fail this mount for no
   * reason, so an entry that is already live is adopted instead.
   *
   * The checks run inside this effect body — that is activation time, where the
   * earlier commit is visible. The claim is keyed by the service object rather
   * than held in module state because the loader may evaluate this module more
   * than once, and a restarted process must get a fresh claim.
   */
  const CLAIMS = Symbol.for('dsh-connect-opencode-go.claims')
  const claims = globalThis[CLAIMS] ?? (globalThis[CLAIMS] = new WeakSet())

  const liveDirectory = () => {
    try {
      return ctx.llm.listConfigurableProviders().some((entry) => entry.provider === PROVIDER)
    } catch {
      return false
    }
  }

  const liveRoute = () => {
    try {
      return ctx.llm.listProviders().some((entry) => entry.id === PROVIDER)
    } catch {
      return false
    }
  }

  ctx.effect(() => {
    const claimed = claims.has(ctx.llm)
    claims.add(ctx.llm)

    if (liveDirectory()) {
      ctx.logger.debug('dsh-connect-opencode-go: provider already declared on this service; adopting it')
    } else {
      ctx.llm.registerConfigurableProviders([
        {
          provider: PROVIDER,
          displayName: options().displayName,
          settingsNs,
          settingsPath: [],
          defaultBaseURL: DEFAULT_BASE_URL,
          nativeAuth: { env: [DEFAULT_CREDENTIAL_REF], oauth: false },
        },
      ])
    }

    if (!liveRoute()) ctx.llm.registerAdapter([PROVIDER], adapter)
    else ctx.logger.debug('dsh-connect-opencode-go: provider route already registered; adopting it')

    if (!claimed) {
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
    }
    return () => {}
  }, 'dsh-connect-opencode-go: provider route')

  const webServer = ctx.get('webServer')
  if (webServer !== undefined) {
    ctx.effect(() => {
      const dispose = webServer.register({
        kind: 'exact',
        path: USAGE_PATH,
        handler: async (req, res) => {
          const send = (status, value) => {
            res.statusCode = status
            res.setHeader('content-type', 'application/json; charset=utf-8')
            res.setHeader('cache-control', 'no-store')
            res.end(JSON.stringify(value))
          }
          if (req.method !== 'GET') {
            send(405, { error: 'method not allowed' })
            return
          }
          try {
            const key = await resolveApiKey()
            const response = await fetch(joinUrl(options().baseURL, '/v1/usage'), {
              headers: { ...attributionHeaders(), authorization: `Bearer ${key}`, accept: 'application/json' },
              redirect: 'error',
            })
            if (!response.ok) {
              send(response.status, { error: `usage request failed with HTTP ${response.status}` })
              return
            }
            const payload = await response.json()
            send(200, { ...payload, provider: PROVIDER })
          } catch (error) {
            send(500, { error: error instanceof Error ? error.message : String(error) })
          }
        },
      })
      return () => dispose()
    }, 'dsh-connect-opencode-go: usage route')
  }

  ctx.logger.info('dsh-connect-opencode-go: provider route "%s" registered', PROVIDER)
}
