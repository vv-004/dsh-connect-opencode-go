// Host-side checks for the plugin routes the browser half calls:
// the credential route (GET/POST/DELETE) and the usage document.
import assert from 'node:assert/strict'

const routes = new Map()
const credentials = new Map()

const ctx = {
  logger: { info() {}, debug() {}, warn() {} },
  fiber: { entry: { options: { id: 'dsh-connect-opencode-go' } } },
  get: (name) => (name === 'credentials' ? {
    async resolve(ref) {
      const value = credentials.get(String(ref))
      return value === undefined ? undefined : { value, source: 'stored' }
    },
    async describe(ref) {
      const configured = credentials.has(String(ref))
      return { configured, writable: true, source: configured ? 'stored' : 'none' }
    },
    async set(ref, value) {
      if (value.length === 0) throw new Error('empty')
      credentials.set(String(ref), value)
    },
    async unset(ref) {
      credentials.delete(String(ref))
    },
  } : name === 'webServer' ? {
    register(route) {
      routes.set(route.path + ':' + routes.size, route)
      return () => {}
    },
  } : undefined),
  effect: (body) => {
    const dispose = body()
    return () => {
      if (typeof dispose === 'function') dispose()
    }
  },
  llm: {
    registerConfigurableProviders: () => () => {},
    registerAdapter: () => () => {},
    registerModelDiscovery: () => () => {},
  },
  on: () => () => {},
  // The injected scope carries the resolved service as a property, which is
  // how the plugin reaches it (scope.webServer), not through ctx.get().
  inject: (names, callback) => callback({ ...ctx, webServer: ctx.get('webServer') }),
}

const { apply, USAGE_PATH, KEY_PATH } = await import('../lib/index.js')
apply(ctx, {})

const handlers = [...routes.values()]
const usageRoute = handlers.find((route) => route.path === USAGE_PATH)
const keyRoute = handlers.find((route) => route.path === KEY_PATH)
assert.ok(usageRoute !== undefined, 'the usage route is mounted')
assert.ok(keyRoute !== undefined, 'the key route is mounted')

/*
 * Since DSH 0.3.0 a named route defaults to `required`, which refuses any
 * request without an admitted Peer — the plugin's own UI then receives 401.
 * Every route here serves loopback UI traffic and enforces its own origin
 * check, so all of them must opt into `anonymous`.
 */
for (const route of handlers) {
  assert.equal(route.auth, 'anonymous', `${route.path} must opt out of Peer-required admission`)
}

/** Invoke one route handler with a synthetic request and capture the response. */
async function call(route, { method = 'GET', body, origin } = {}) {
  const chunks = body === undefined ? [] : [Buffer.from(JSON.stringify(body), 'utf8')]
  const req = {
    method,
    headers: origin === undefined ? {} : { origin },
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk
    },
  }
  const headers = {}
  let payload = ''
  const res = {
    statusCode: 200,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value
    },
    end(value) {
      payload = value ?? ''
    },
  }
  await route.handler(req, res)
  return { status: res.statusCode, headers, body: payload === '' ? undefined : JSON.parse(payload) }
}

// --- credential route ------------------------------------------------------

let state = await call(keyRoute)
assert.equal(state.status, 200)
assert.equal(state.body.configured, false, 'nothing is stored yet')
assert.equal(state.body.writable, true)

// A rejected key is reported and not stored.
const originalFetch = globalThis.fetch
globalThis.fetch = async (url, init) => {
  if (String(url).endsWith('/v1/usage')) return new Response('{}', { status: 401 })
  return new Response('{}', { status: 200 })
}
const rejected = await call(keyRoute, { method: 'POST', body: { key: 'oc_sk_bad' } })
assert.equal(rejected.status, 400)
assert.match(rejected.body.error, /401/)
assert.equal(credentials.size, 0, 'a rejected key is never stored')

// A good key is verified and stored.
globalThis.fetch = async (url) => {
  if (String(url).endsWith('/v1/usage')) {
    return new Response(JSON.stringify({ usage: { rolling: { status: 'ok', percent: 12 } } }), { status: 200 })
  }
  return new Response('{}', { status: 200 })
}
const saved = await call(keyRoute, { method: 'POST', body: { key: '  oc_sk_good  ' } })
assert.equal(saved.status, 200)
assert.equal(saved.body.configured, true)
assert.equal(saved.body.verified, true)
assert.equal(credentials.get('OPENCODE_API_KEY'), 'oc_sk_good', 'the key is trimmed before storage')

state = await call(keyRoute)
assert.equal(state.body.configured, true)

// A blank key is refused before any network call.
const blank = await call(keyRoute, { method: 'POST', body: { key: '   ' } })
assert.equal(blank.status, 400)

// A non-header-safe key is refused.
const illegal = await call(keyRoute, { method: 'POST', body: { key: 'oc sk\nwith space' } })
assert.equal(illegal.status, 400)

// A cross-origin write is refused.
const foreign = await call(keyRoute, { method: 'POST', body: { key: 'oc_sk_x' }, origin: 'https://evil.example' })
assert.equal(foreign.status, 403)

// DELETE clears the stored key.
const cleared = await call(keyRoute, { method: 'DELETE' })
assert.equal(cleared.status, 200)
assert.equal(credentials.size, 0)
assert.equal((await call(keyRoute)).body.configured, false)

// --- usage route -----------------------------------------------------------

// With no key, the document reports the missing credential instead of failing.
const noKey = await call(usageRoute)
assert.equal(noKey.status, 200)
assert.equal(noKey.body.code, 'MISSING_CREDENTIAL')
assert.equal(typeof noKey.body.error, 'string')
assert.ok(noKey.body.totals !== undefined, 'totals travel even without a key')

// With a key, the Go document is passed through and totals are attached.
credentials.set('OPENCODE_API_KEY', 'oc_sk_good')
const ready = await call(usageRoute)
assert.equal(ready.status, 200)
assert.equal(ready.body.usage.rolling.percent, 12)
assert.equal(ready.body.provider, 'opencode-go')
assert.ok(ready.body.totals !== undefined)

// A Go refusal keeps the HTTP status and still carries totals.
globalThis.fetch = async () => new Response('{}', { status: 403 })
const refused = await call(usageRoute)
assert.equal(refused.status, 403)
assert.equal(refused.body.code, 'QUOTA')

// A non-GET request is rejected.
globalThis.fetch = originalFetch
const wrongMethod = await call(usageRoute, { method: 'POST' })
assert.equal(wrongMethod.status, 405)

console.log('route checks passed')
