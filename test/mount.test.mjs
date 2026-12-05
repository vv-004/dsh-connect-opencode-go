// Repeated activation of one row: the route must be claimed once per LLM
// service instance, because both registries refuse an already-declared route.
import assert from 'node:assert/strict'

function makeService() {
  const directory = new Map()
  const routes = new Map()
  const discoveries = new Set()
  const fail = (code, message) => {
    const error = new Error(message)
    error.code = code
    return error
  }
  return {
    directory,
    routes,
    discoveries,
    llm: {
      listConfigurableProviders: () => [...directory.values()],
      listProviders: () => [...routes.values()],
      registerConfigurableProviders(entries) {
        for (const entry of entries) {
          if (directory.has(entry.provider)) throw fail('DUPLICATE_DIRECTORY', `configurable provider "${entry.provider}" is already declared`)
          directory.set(entry.provider, entry)
        }
        return () => {}
      },
      registerAdapter(providers) {
        for (const provider of providers) {
          if (routes.has(provider)) throw fail('DUPLICATE_ADAPTER', `an adapter for provider "${provider}" is already registered`)
          routes.set(provider, { id: provider, name: provider })
        }
        return () => {}
      },
      registerModelDiscovery(namespace) {
        if (discoveries.has(namespace)) throw fail('DUPLICATE_DISCOVERY', 'duplicate discovery')
        discoveries.add(namespace)
        return () => {}
      },
    },
  }
}

const { apply } = await import('../lib/index.js')

const logger = { info() {}, debug() {}, warn() {} }

function makeCtx(service) {
  return {
    llm: service.llm,
    logger,
    get: () => undefined,
    on: () => () => {},
    effect: (body) => {
      const dispose = body()
      return () => {
        if (typeof dispose === 'function') dispose()
      }
    },
    fiber: { entry: { options: { id: 'dsh-connect-opencode-go' } } },
  }
}

const resetClaims = () => {
  delete globalThis[Symbol.for('dsh-connect-opencode-go.claims')]
}

// A fresh service registers exactly once.
resetClaims()
const service = makeService()
apply(makeCtx(service), {})
assert.equal(service.directory.size, 1, 'the provider is declared')
assert.equal(service.routes.size, 1, 'the route is registered')
assert.equal(service.discoveries.size, 1, 'model discovery is registered')

// Re-mounting the same row on the same service must not throw or duplicate.
resetClaims()
const remount = makeService()
apply(makeCtx(remount), {})
apply(makeCtx(remount), {})
apply(makeCtx(remount), {})
assert.equal(remount.directory.size, 1, 'three mounts declare the provider once')
assert.equal(remount.routes.size, 1, 'three mounts register the route once')
assert.equal(remount.discoveries.size, 1, 'three mounts register discovery once')

// A second service in the same process is an independent registry and gets its
// own registration, which is what a profile reload with a fresh service needs.
const second = makeService()
apply(makeCtx(second), {})
assert.equal(second.routes.size, 1, 'a second service gets its own route')

console.log('mount checks passed')
