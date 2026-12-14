/** Provider route this adapter owns. */
export declare const PROVIDER: 'opencode-go'

/** Credential reference the API key is resolved from. */
export declare const DEFAULT_CREDENTIAL_REF: 'OPENCODE_API_KEY'

/** Go gateway root; the per-API paths are appended to it. */
export declare const DEFAULT_BASE_URL: 'https://opencode.ai/inference/go'

/** Plugin-owned usage route consumed by the browser half. */
export declare const USAGE_PATH: '/plugins/dsh-connect-opencode-go/usage'

/** One catalog entry this adapter serves. */
export interface GoCatalogModel {
  id: string
  name: string
  contextWindow?: number
  maxTokens?: number
  input: ('text' | 'image')[]
  reasoning: string[]
  description?: string
}

/** The curated fallback catalog. */
export declare const FALLBACK_MODELS: readonly GoCatalogModel[]

/** Normalize one Go directory entry, or `undefined` for a non-chat row. */
export declare function normalizeCatalogEntry(entry: unknown): GoCatalogModel | undefined

/** Map the Go directory payload into catalog entries. */
export declare function parseCatalog(payload: unknown): GoCatalogModel[]

/**
 * Structural `LlmAdapter` implementation for the OpenCode Go route.
 *
 * The class deliberately extends nothing so the bundle needs no harness
 * package import; `ctx.llm.registerAdapter` accepts it structurally.
 */
export declare class OpenCodeGoAdapter {
  constructor(dependencies: OpenCodeGoDependencies)
  providerInfo(provider: string): { id: string; name: string }
  providerRetryPolicy(): undefined
  imageRequestPricing(): undefined
  imageRequestTarget(_provider: string, _model: string, image: { width: number; height: number; bytes: number }): { width: number; height: number; maxImageBytes: number; imageTargetBytes: number }
  refreshCatalog(signal?: AbortSignal): Promise<GoCatalogModel[]>
  listModels(provider: string): Promise<{ provider: string; id: string; name: string; description?: string; inputModalities: ('text' | 'image')[] }[]>
  resolveModel(provider: string, model: string, signal?: AbortSignal): Promise<Record<string, unknown>>
  prepareCall(provider: string, model: string, signal?: AbortSignal): Promise<{ model: Record<string, unknown>; stream(options: unknown): AsyncIterable<unknown> }>
  stream(options: unknown): AsyncIterable<unknown>
}

/** Dependencies the mounting plugin supplies. */
export interface OpenCodeGoDependencies {
  options(): {
    apiKeyEnv: string
    displayName: string
    baseURL: string
    models: string[]
    reasoning: boolean
    sessionHeader: boolean
  }
  resolveApiKey(): Promise<string>
  fallbackCatalog(): GoCatalogModel[]
  imageDataUrl(attachment: unknown): Promise<string | undefined>
  attributionHeaders(): Record<string, string>
  fetch(url: string, init: RequestInit): Promise<Response>
}

/** This plugin needs the LLM registry. */
export declare const inject: string[]

/** Mount the connector's surfaces: totals, discovery, route self-check and Host routes. */
export declare function apply(ctx: unknown, config: unknown): void
