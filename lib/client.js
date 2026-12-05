/**
 * Browser half: an OpenCode Go allowance readout in the composer dock.
 *
 * The readout is provider-scoped on purpose: it renders only while the
 * session's selected model belongs to the `opencode-go` route, so it never
 * competes with another connector's row for the same seat.
 *
 * @module dsh-connect-opencode-go/client
 */

window.__ModuleLoader__.load({
  id: 'dsh-connect-opencode-go',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Locale namespace this half registers its copy under. */
    const NS = 'settings.opencode-go'

    /** Host route serving the Go allowance snapshot. */
    const USAGE_PATH = '/plugins/dsh-connect-opencode-go/usage'

    /** How often the readout refreshes while mounted. */
    const REFRESH_MS = 5 * 60_000

    const copy = {
      en: {
        'meta.title': 'OpenCode Go',
        'meta.description': 'Route DeepSeek Harness through an OpenCode Go subscription and see the 5-hour, weekly, and monthly allowance in the composer dock.',
        'usage.label': 'Go',
        'usage.rolling': '5h',
        'usage.weekly': 'Week',
        'usage.monthly': 'Month',
        'usage.loading': 'Reading OpenCode Go allowance…',
        'usage.unavailable': 'OpenCode Go allowance unavailable',
        'usage.noKey': 'Store an OpenCode Console API key (OPENCODE_API_KEY) to use Go models.',
      },
      zh: {
        'meta.title': 'OpenCode Go',
        'meta.description': '把 DeepSeek Harness 接到 OpenCode Go 订阅上，并在输入框下方显示 5 小时 / 每周 / 每月额度用量。',
        'usage.label': 'Go',
        'usage.rolling': '5 小时',
        'usage.weekly': '本周',
        'usage.monthly': '本月',
        'usage.loading': '正在读取 OpenCode Go 额度…',
        'usage.unavailable': 'OpenCode Go 额度暂不可用',
        'usage.noKey': '先保存 OpenCode Console API Key（OPENCODE_API_KEY）才能使用 Go 模型。',
      },
    }

    /** Read the provider of the session's selected model. */
    function selectedProvider(projection) {
      const provider = (projection?.next ?? projection?.lastUsed)?.provider
      return typeof provider === 'string' && provider.length > 0 ? provider : undefined
    }

    /** Colour one meter by how much of the limit it has consumed. */
    function meterColor(percent, status) {
      if (status === 'rate-limited' || percent >= 90) return 'var(--dsw-alias-state-error-primary)'
      if (percent >= 70) return 'var(--dsw-alias-state-warn-primary)'
      return 'var(--dsw-alias-brand-primary)'
    }

    /** One labelled meter row. */
    function Meter(props) {
      const { t, name, meter } = props
      const percent = typeof meter?.percent === 'number' ? Math.max(0, Math.min(100, meter.percent)) : 0
      const reset = typeof meter?.resetsAt === 'string' ? new Date(meter.resetsAt) : undefined
      const resetText = reset !== undefined && !Number.isNaN(reset.getTime())
        ? `${reset.toLocaleDateString()} ${reset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : ''
      return h(
        'span',
        {
          style: { display: 'inline-flex', alignItems: 'center', gap: '6px' },
          title: resetText.length === 0 ? `${percent}%` : `${percent}% · resets ${resetText}`,
        },
        h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, t(name)),
        h(
          'span',
          {
            style: {
              position: 'relative',
              display: 'inline-block',
              width: '40px',
              height: '4px',
              borderRadius: '2px',
              background: 'var(--dsw-alias-bg-layer-2)',
              overflow: 'hidden',
            },
          },
          h('span', {
            style: {
              position: 'absolute',
              inset: '0 auto 0 0',
              width: `${percent}%`,
              background: meterColor(percent, meter?.status),
            },
          }),
        ),
        h('span', { style: { fontVariantNumeric: 'tabular-nums' } }, `${percent}%`),
      )
    }

    /** The composer-dock readout, gated on the selected provider. */
    function GoUsage(props) {
      const { t, useProjection } = props
      const projection = typeof useProjection === 'function' ? useProjection('modelSelection') : undefined
      const [state, setState] = React.useState({ status: 'loading' })

      React.useEffect(() => {
        let live = true
        let timer
        const load = async () => {
          try {
            const response = await fetch(USAGE_PATH, { headers: { accept: 'application/json' } })
            const body = await response.json().catch(() => ({}))
            if (!live) return
            if (!response.ok || body?.usage === undefined) {
              setState({ status: 'error', message: body?.error })
            } else {
              setState({ status: 'ready', usage: body.usage })
            }
          } catch (error) {
            if (live) setState({ status: 'error', message: String(error) })
          }
        }
        load()
        timer = setInterval(load, REFRESH_MS)
        return () => {
          live = false
          clearInterval(timer)
        }
      }, [])

      if (selectedProvider(projection) !== 'opencode-go') return null

      const rows = ['rolling', 'weekly', 'monthly']
      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '12px',
            padding: '2px 10px',
            fontSize: '11px',
            color: 'var(--dsw-alias-label-secondary)',
          },
          role: 'status',
          'aria-live': 'polite',
        },
        h('span', { style: { color: 'var(--dsw-alias-label-primary)', fontWeight: 600 } }, t('usage.label')),
        state.status === 'loading' ? h('span', null, t('usage.loading')) : null,
        state.status === 'error'
          ? h('span', { title: state.message ?? '' }, t('usage.unavailable'))
          : null,
        state.status === 'ready'
          ? rows.map((name) => h(Meter, { key: name, t, name: `usage.${name}`, meter: state.usage?.[name] }))
          : null,
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, copy), 'dsh-connect-opencode-go: copy')
        const t = ctx.locale.bind(NS)
        try {
          ctx.slots.inject('conversation.composer.dock', () =>
            ctx.slots.register(
              {
                name: 'conversation.composer.dock',
                id: 'dsh-connect-opencode-go-usage',
                order: 12,
                locale: NS,
                inject: () => ({ t }),
              },
              GoUsage,
            ),
          )
        } catch (error) {
          console.error('[dsh-connect-opencode-go] usage readout failed to register:', error)
        }
      },
    }
  },
})
