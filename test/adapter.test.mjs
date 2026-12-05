// Offline harness for the adapter: real plugin code, no harness packages.
import assert from 'node:assert/strict'
import { OpenCodeGoAdapter, parseCatalog, normalizeCatalogEntry } from '../lib/index.js'

const provider = 'opencode-go'
const headers = () => ({ 'user-agent': 'dsh-connect-opencode-go/1.0.0 (test)' })

// --- catalog parsing -------------------------------------------------------

const directory = {
  object: 'list',
  data: [
    {
      id: 'glm-5.3',
      object: 'model',
      type: 'chat',
      name: 'GLM-5.3',
      modalities: { input: ['text'], output: ['text'] },
      capabilities: { tools: { supported: true }, reasoning: { supported: true, effort: ['low', 'high', 'max'] } },
      limit: { context: 1000000, output: 131072 },
    },
    {
      id: 'kimi-k3',
      object: 'model',
      type: 'chat',
      name: 'Kimi K3',
      modalities: { input: ['text', 'image/png', 'video/mp4'], output: ['text'] },
      capabilities: { reasoning: { supported: true, effort: ['max'] } },
      limit: { context: 1048576, output: 1048576 },
    },
    { id: 'jev-1.14', type: 'decision', name: 'Jev 1.14' },
    { id: 'text-embedding-3-small', type: 'embedding', name: 'embedding' },
    { id: 'glm-5.3', type: 'chat', name: 'duplicate' },
    { id: '', type: 'chat' },
  ],
}

const catalog = parseCatalog(directory)
assert.deepEqual(catalog.map((model) => model.id), ['glm-5.3', 'kimi-k3'])
assert.deepEqual(catalog[1].input, ['text', 'image'])
assert.deepEqual(catalog[0].reasoning, ['low', 'high', 'max'])
assert.equal(normalizeCatalogEntry({ id: 'x', type: 'decision' }), undefined)
assert.deepEqual(parseCatalog({ data: 'nonsense' }), [])

// --- adapter behavior ------------------------------------------------------

const requests = []
const respond = () => {
  const frames = [
    { id: 'c1', choices: [{ index: 0, delta: { role: 'assistant', reasoning_content: 'think ' } }] },
    { id: 'c1', choices: [{ index: 0, delta: { reasoning_content: 'hard' } }] },
    { id: 'c1', choices: [{ index: 0, delta: { content: 'Hello' } }] },
    { id: 'c1', choices: [{ index: 0, delta: { content: ' world' } }] },
    {
      id: 'c1',
      choices: [{
        index: 0,
        delta: {
          tool_calls: [{ index: 0, id: 'call_a', type: 'function', function: { name: 'read', arguments: '{"pa' } }],
        },
      }],
    },
    {
      id: 'c1',
      choices: [{
        index: 0,
        delta: {
          tool_calls: [{ index: 0, function: { arguments: 'th":"a.txt"}' } }],
        },
      }],
    },
    {
      id: 'c1',
      choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }],
      usage: { prompt_tokens: 12, completion_tokens: 7, total_tokens: 19 },
    },
  ]
  const body = frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join('') + 'data: [DONE]\n\n'
  const bytes = new TextEncoder().encode(body)
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, 17))
        controller.enqueue(bytes.slice(17))
        controller.close()
      },
    }),
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  )
}

const adapter = new OpenCodeGoAdapter({
  options: () => ({
    apiKeyEnv: 'OPENCODE_API_KEY',
    displayName: 'OpenCode Go',
    baseURL: 'https://opencode.ai/inference/go',
    models: [],
    reasoning: true,
    sessionHeader: true,
  }),
  resolveApiKey: async () => 'oc_sk_test',
  fallbackCatalog: () => [{ id: 'fallback', name: 'Fallback', input: ['text'], reasoning: [] }],
  imageDataUrl: async () => undefined,
  attributionHeaders: headers,
  fetch: async (url, init) => {
    requests.push({ url, init })
    if (url.endsWith('/v1/models')) return new Response(JSON.stringify(directory), { status: 200 })
    return respond()
  },
})

const models = await adapter.listModels(provider)
assert.deepEqual(models.map((model) => model.id), ['glm-5.3', 'kimi-k3'])
assert.equal(requests[0].url, 'https://opencode.ai/inference/go/v1/models')
assert.equal(requests[0].init.headers.authorization, 'Bearer oc_sk_test')
assert.match(requests[0].init.headers['user-agent'], /dsh-connect-opencode-go/)

const info = await adapter.resolveModel(provider, 'glm-5.3')
assert.equal(info.context.contextWindow, 1000000)
assert.deepEqual(info.reasoning.efforts.map((effort) => effort.id), ['low', 'high', 'max'])
assert.equal(info.inputModalities.includes('image'), false)

const unknown = await adapter.resolveModel(provider, 'not-a-model')
assert.equal(unknown.id, 'not-a-model')
assert.ok(unknown.context.contextWindow > 0)

const chunks = []
for await (const chunk of adapter.stream({
  provider,
  model: 'glm-5.3',
  system: 'You are a harness.',
  messages: [
    { role: 'user', content: [{ type: 'text', text: 'hi' }] },
    {
      role: 'assistant',
      content: [
        { type: 'reasoning', text: 'earlier' },
        { type: 'text', text: 'calling' },
        { type: 'tool-call', id: 'call_prev', name: 'read', arguments: '{"path":"b.txt"}' },
      ],
    },
    { role: 'tool', toolCallId: 'call_prev', content: [{ type: 'text', text: 'contents' }] },
  ],
  tools: [{ name: 'read', description: 'Read a file', parameters: { type: 'object' } }],
  reasoningEffort: 'high',
  sessionId: 'session-1',
})) chunks.push(chunk)

const kinds = chunks.map((chunk) => chunk.type)
assert.deepEqual(kinds.slice(-2), ['usage', 'finish'])
assert.equal(chunks[chunks.length - 1].reason.kind, 'tool-calls')
const text = chunks.filter((chunk) => chunk.type === 'text-delta').map((chunk) => chunk.text).join('')
assert.equal(text, 'Hello world')
const reasoning = chunks.filter((chunk) => chunk.type === 'reasoning-delta').map((chunk) => chunk.text).join('')
assert.equal(reasoning, 'think hard')
const ends = chunks.filter((chunk) => chunk.type === 'block-end').map((chunk) => chunk.block)
assert.deepEqual(
  ends.find((block) => block.type === 'tool-call'),
  { type: 'tool-call', id: 'call_a', name: 'read', arguments: '{"path":"a.txt"}' },
)
assert.equal(ends.filter((block) => block.type === 'text')[0].text, 'Hello world')

const call = requests[1]
assert.equal(call.url, 'https://opencode.ai/inference/go/openai/v1/chat/completions')
assert.equal(call.init.headers['x-opencode-session'], 'session-1')
assert.equal(call.init.headers.authorization, 'Bearer oc_sk_test')
const body = JSON.parse(call.init.body)
assert.equal(body.model, 'glm-5.3')
assert.equal(body.stream, true)
assert.equal(body.reasoning_effort, 'high')
assert.equal(body.messages[0].role, 'system')
assert.equal(body.messages[1].content, 'hi')
assert.equal(body.messages[2].role, 'assistant')
assert.equal(body.messages[2].tool_calls[0].id, 'call_prev')
assert.equal(body.messages[3].role, 'tool')
assert.equal(body.messages[3].tool_call_id, 'call_prev')
assert.equal(body.tools[0].function.name, 'read')

// --- failure mapping -------------------------------------------------------

const failing = new OpenCodeGoAdapter({
  options: () => ({
    apiKeyEnv: 'OPENCODE_API_KEY',
    displayName: 'Go',
    baseURL: 'https://opencode.ai/inference/go',
    models: [],
    reasoning: true,
    sessionHeader: false,
  }),
  resolveApiKey: async () => 'oc_sk_test',
  fallbackCatalog: () => [],
  imageDataUrl: async () => undefined,
  attributionHeaders: headers,
  fetch: async (url) => {
    if (url.endsWith('/v1/models')) return new Response('{}', { status: 500 })
    return new Response(
      JSON.stringify({ type: 'error', error: { type: 'EntitlementError', message: 'OpenCode Go subscription required.' } }),
      { status: 403, headers: { 'retry-after': '2' } },
    )
  },
})

// A failed directory read degrades to the fallback rather than throwing.
assert.deepEqual(await failing.listModels(provider), [])

const failed = []
for await (const chunk of failing.stream({ provider, model: 'glm-5.3', messages: [], sessionId: 's' })) failed.push(chunk)
assert.equal(failed.length, 1)
assert.equal(failed[0].type, 'finish')
assert.equal(failed[0].reason.kind, 'error')
assert.equal(failed[0].reason.failure.code, 'QUOTA')
assert.equal(failed[0].reason.failure.status, 403)
assert.equal(failed[0].reason.failure.providerRetryAfterMs, 2000)
assert.match(failed[0].reason.failure.message, /subscription required/)

// A missing key is reported, not thrown.
const keyless = new OpenCodeGoAdapter({
  options: () => ({ apiKeyEnv: 'OPENCODE_API_KEY', displayName: 'Go', baseURL: 'https://opencode.ai/inference/go', models: [], reasoning: true, sessionHeader: true }),
  resolveApiKey: async () => {
    throw new Error('no API key')
  },
  fallbackCatalog: () => [{ id: 'fallback', name: 'Fallback', input: ['text'], reasoning: [] }],
  imageDataUrl: async () => undefined,
  attributionHeaders: headers,
  fetch: async () => {
    throw new Error('must not fetch')
  },
})
const keylessChunks = []
for await (const chunk of keyless.stream({ provider, model: 'glm-5.3', messages: [] })) keylessChunks.push(chunk)
assert.equal(keylessChunks[0].reason.failure.code, 'MISSING_CREDENTIAL')
assert.deepEqual((await keyless.listModels(provider)).map((model) => model.id), ['fallback'])

// An abort surfaces as an aborted finish rather than an error finish.
const controller = new AbortController()
const aborting = new OpenCodeGoAdapter({
  options: () => ({ apiKeyEnv: 'OPENCODE_API_KEY', displayName: 'Go', baseURL: 'https://opencode.ai/inference/go', models: [], reasoning: true, sessionHeader: true }),
  resolveApiKey: async () => 'oc_sk_test',
  fallbackCatalog: () => [],
  imageDataUrl: async () => undefined,
  attributionHeaders: headers,
  fetch: async () => {
    controller.abort()
    throw new DOMException('aborted', 'AbortError')
  },
})
const aborted = []
for await (const chunk of aborting.stream({ provider, model: 'glm-5.3', messages: [], signal: controller.signal })) aborted.push(chunk)
assert.equal(aborted[0].reason.kind, 'aborted')
assert.equal(aborted[0].reason.failure.code, 'ABORTED')

console.log('all adapter checks passed')
