/**
 * Browser half of the OpenCode Go connector.
 *
 * Three surfaces, one source of truth (`GET /plugins/.../usage`):
 *
 *  - a settings card on the provider row where the Console API key is entered,
 *    verified and cleared (`/plugins/.../key`);
 *  - an allowance strip in the composer dock, visible while a Go model is
 *    selected;
 *  - a modal opened by clicking that strip, drawing the 5-hour, weekly and
 *    monthly meters plus the token volume this process has actually sent.
 *
 * @module dsh-connect-opencode-go/client
 */

window.__ModuleLoader__.load({
  id: 'dsh-connect-opencode-go',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement

    /** Locale namespace this half registers its copy under. */
    const NS = 'settings.opencode-go'

    /** Provider route this connector owns. */
    const PROVIDER = 'opencode-go'

    /**
     * Settings namespaces that dispatch the provider-card slot for this route.
     *
     * The row belongs to whichever plugin serves the route. `llm-pi-ai` ships a
     * complete `opencode-go` provider and declares every catalog provider under
     * its own namespace, so that is the namespace a configured row carries. The
     * bundle's own row id is registered too, for a profile that points the
     * route at this bundle instead.
     */
    const CARD_KEYS = ['llm-pi-ai', 'dsh-connect-opencode-go']

    /** Host routes. */
    const USAGE_PATH = '/plugins/dsh-connect-opencode-go/usage'
    const KEY_PATH = '/plugins/dsh-connect-opencode-go/key'

    /** How often the strip refreshes while mounted. */
    const REFRESH_MS = 5 * 60_000

    /** The three Go allowance windows, in display order. */
    const WINDOWS = [
      { id: 'rolling', label: 'usage.rolling', hint: 'usage.rollingHint' },
      { id: 'weekly', label: 'usage.weekly', hint: 'usage.weeklyHint' },
      { id: 'monthly', label: 'usage.monthly', hint: 'usage.monthlyHint' },
    ]

    const copy = {
      en: {
        'meta.title': 'OpenCode Go',
        'meta.description': 'Route DeepSeek Harness through an OpenCode Go subscription: store the Console API key here and watch the 5-hour, weekly and monthly allowance under the composer.',
        'usage.label': 'Go',
        'usage.rolling': '5h',
        'usage.weekly': 'Week',
        'usage.monthly': 'Month',
        'usage.rollingHint': '20% of the monthly allowance, measured from your first request in the window.',
        'usage.weeklyHint': '50% of the monthly allowance, resetting Monday 00:00 UTC.',
        'usage.monthlyHint': 'The whole plan allowance, resetting when the paid period renews.',
        'usage.loading': 'Reading allowance…',
        'usage.unavailable': 'Allowance unavailable',
        'usage.noKey': 'No API key stored',
        'usage.open': 'Open the OpenCode Go allowance panel',
        'usage.close': 'Close',
        'usage.title': 'OpenCode Go allowance',
        'usage.subtitle': 'Shared across every Go model in this workspace.',
        'usage.resets': 'Resets {when}',
        'usage.used': '{percent}% used',
        'usage.rateLimited': 'Limit reached',
        'usage.ok': 'Available',
        'usage.sessionTitle': 'This process',
        'usage.sessionHint': 'Tokens sent and received since the harness started. Go reports percentages only, so this is counted locally.',
        'usage.requests': 'Requests',
        'usage.input': 'Input tokens',
        'usage.output': 'Output tokens',
        'usage.cached': 'Cached reads',
        'usage.reasoning': 'Reasoning tokens',
        'usage.byModel': 'By model',
        'usage.noRequests': 'No Go request has run yet in this process.',
        'usage.refresh': 'Refresh',
        'usage.refreshing': 'Refreshing…',
        'usage.updated': 'Updated {when}',
        'key.title': 'Console API key',
        'key.hint': 'Paste an OpenCode Console personal API key (oc_sk_…) from the workspace that holds the Go subscription. It is verified before it is stored.',
        'key.placeholder': 'oc_sk_…',
        'key.save': 'Save key',
        'key.saving': 'Checking…',
        'key.clear': 'Remove',
        'key.clearing': 'Removing…',
        'key.stored': 'A key is stored for {ref}.',
        'key.notStored': 'No key stored for {ref}.',
        'key.envSource': 'Resolved from the environment ({source}), not from this page.',
        'key.readOnly': 'This profile stores credentials elsewhere, so the key cannot be written here.',
        'key.show': 'Show',
        'key.hide': 'Hide',
        'key.saved': 'Key stored and verified.',
        'key.savedUnverified': 'Key stored. The usage probe did not confirm it, so check the plan status above.',
        'key.cleared': 'Key removed.',
        'key.failed': 'Could not save the key: {message}',
        'key.clearFailed': 'Could not remove the key: {message}',
        'key.empty': 'Enter a key first.',
        'key.unavailable': 'The key status could not be read: {message}',
        'key.stepTitle': 'Connect your Go subscription',
        'key.stepHint': 'Without a key, Go models answer 401 and this connector cannot read your allowance.',
      },
      zh: {
        'meta.title': 'OpenCode Go',
        'meta.description': '把 DeepSeek Harness 接到 OpenCode Go 订阅上：在这里填入 Console API Key，并在输入框下方查看 5 小时 / 每周 / 每月额度。',
        'usage.label': 'Go',
        'usage.rolling': '5 小时',
        'usage.weekly': '本周',
        'usage.monthly': '本月',
        'usage.rollingHint': '月度额度的 20%，从窗口内第一次请求开始计时。',
        'usage.weeklyHint': '月度额度的 50%，每周一 00:00 UTC 重置。',
        'usage.monthlyHint': '整个套餐额度，付费周期续订时重置。',
        'usage.loading': '正在读取额度…',
        'usage.unavailable': '额度暂不可用',
        'usage.noKey': '未保存 API Key',
        'usage.open': '打开 OpenCode Go 额度面板',
        'usage.close': '关闭',
        'usage.title': 'OpenCode Go 额度',
        'usage.subtitle': '本工作区内所有 Go 模型共用这一份额度。',
        'usage.resets': '{when} 重置',
        'usage.used': '已用 {percent}%',
        'usage.rateLimited': '已达上限',
        'usage.ok': '可用',
        'usage.sessionTitle': '本次进程',
        'usage.sessionHint': 'harness 启动以来收发过的 token。Go 只返回百分比，所以这里在本地统计。',
        'usage.requests': '请求数',
        'usage.input': '输入 token',
        'usage.output': '输出 token',
        'usage.cached': '缓存读取',
        'usage.reasoning': '推理 token',
        'usage.byModel': '按模型',
        'usage.noRequests': '本次进程还没有发出过 Go 请求。',
        'usage.refresh': '刷新',
        'usage.refreshing': '正在刷新…',
        'usage.updated': '{when} 更新',
        'key.title': 'Console API Key',
        'key.hint': '粘贴持有 Go 订阅的 workspace 下的 OpenCode Console 个人 API Key（oc_sk_…）。保存前会先校验一次。',
        'key.placeholder': 'oc_sk_…',
        'key.save': '保存 Key',
        'key.saving': '校验中…',
        'key.clear': '移除',
        'key.clearing': '正在移除…',
        'key.stored': '已为 {ref} 保存 Key。',
        'key.notStored': '尚未为 {ref} 保存 Key。',
        'key.envSource': '来自环境变量（{source}），不是本页面保存的。',
        'key.readOnly': '本 profile 的凭据存储位置不同，无法在这里写入。',
        'key.show': '显示',
        'key.hide': '隐藏',
        'key.saved': 'Key 已保存并通过校验。',
        'key.savedUnverified': 'Key 已保存，但额度探测没有确认它，请查看上方套餐状态。',
        'key.cleared': 'Key 已移除。',
        'key.failed': '保存失败：{message}',
        'key.clearFailed': '移除失败：{message}',
        'key.empty': '请先填入 Key。',
        'key.unavailable': '无法读取 Key 状态：{message}',
        'key.stepTitle': '连接你的 Go 订阅',
        'key.stepHint': '没有 Key 时 Go 模型会返回 401，本插件也无法读取额度。',
      },
    }

    // --- shared helpers ----------------------------------------------------

    /** Fill `{name}` placeholders in one translated line. */
    function fmt(text, values) {
      return String(text).replace(/\{(\w+)\}/g, (match, key) =>
        values !== undefined && values[key] !== undefined ? String(values[key]) : match,
      )
    }

    /** Format one timestamp for a tooltip or a line of copy. */
    function when(value) {
      if (typeof value !== 'string') return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    }

    /** Group a count with locale separators. */
    function count(value) {
      return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : '0'
    }

    /** Colour one meter by how much of the window it has consumed. */
    function meterColor(percent, status) {
      if (status === 'rate-limited' || percent >= 90) return 'var(--dsw-alias-state-error-primary)'
      if (percent >= 70) return 'var(--dsw-alias-state-warn-primary)'
      return 'var(--dsw-alias-brand-primary)'
    }

    /** Read the provider of the session's selected model. */
    function selectedProvider(projection) {
      const provider = (projection?.next ?? projection?.lastUsed)?.provider
      return typeof provider === 'string' && provider.length > 0 ? provider : undefined
    }

    /** One GET of the allowance document. */
    async function loadUsage(signal) {
      const response = await fetch(USAGE_PATH, { headers: { accept: 'application/json' }, signal })
      const body = await response.json().catch(() => ({}))
      if (body?.usage !== undefined) {
        return { status: 'ready', usage: body.usage, totals: body.totals ?? {}, displayName: body.displayName }
      }
      if (body?.code === 'MISSING_CREDENTIAL') return { status: 'nokey', totals: body.totals ?? {} }
      return { status: 'error', message: body?.error, totals: body?.totals ?? {} }
    }

    /**
     * Subscribe to the allowance document.
     *
     * @param enabled - whether polling should run at all.
     * @returns the current state plus a manual refresh.
     */
    function useUsage(enabled) {
      const [state, setState] = React.useState({ status: 'loading' })
      const [nonce, setNonce] = React.useState(0)
      const [busy, setBusy] = React.useState(false)

      React.useEffect(() => {
        if (!enabled) return undefined
        const controller = new AbortController()
        let live = true
        const run = async (manual) => {
          if (manual) setBusy(true)
          try {
            const next = await loadUsage(controller.signal)
            if (live) setState(next)
          } catch (error) {
            if (live && error?.name !== 'AbortError') setState({ status: 'error', message: String(error) })
          } finally {
            if (live && manual) setBusy(false)
          }
        }
        run(false)
        const timer = setInterval(() => run(false), REFRESH_MS)
        if (nonce > 0) run(true)
        return () => {
          live = false
          controller.abort()
          clearInterval(timer)
        }
      }, [enabled, nonce])

      return { state, busy, refresh: () => setNonce((value) => value + 1) }
    }

    // --- composer-dock strip ----------------------------------------------

    /** The compact strip in the composer dock. */
    function GoStrip(props) {
      const { t, useProjection } = props
      const projection = typeof useProjection === 'function' ? useProjection('modelSelection') : undefined
      const active = selectedProvider(projection) === PROVIDER
      const { state, refresh } = useUsage(active)
      const [open, setOpen] = React.useState(false)

      if (!active) return null

      const windows = WINDOWS.map((window) => ({
        ...window,
        meter: state.usage?.[window.id],
      }))

      return h(
        React.Fragment,
        null,
        h(
          'button',
          {
            type: 'button',
            onClick: () => setOpen(true),
            title: t('usage.open'),
            'aria-label': t('usage.open'),
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              gap: '12px',
              padding: '3px 10px',
              border: '1px solid var(--dsw-alias-border-l1)',
              borderRadius: '999px',
              background: 'var(--dsw-alias-bg-layer-1)',
              color: 'var(--dsw-alias-label-secondary)',
              font: 'inherit',
              fontSize: '11px',
              cursor: 'pointer',
              lineHeight: 1.4,
            },
          },
          h('span', { style: { color: 'var(--dsw-alias-label-primary)', fontWeight: 600 } }, t('usage.label')),
          state.status === 'loading'
            ? h('span', null, t('usage.loading'))
            : state.status === 'nokey'
              ? h('span', { style: { color: 'var(--dsw-alias-state-warn-primary)' } }, t('usage.noKey'))
              : state.status === 'error'
                ? h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, t('usage.unavailable'))
                : windows.map((window) => {
                    const percent = typeof window.meter?.percent === 'number'
                      ? Math.max(0, Math.min(100, window.meter.percent))
                      : 0
                    return h(
                      'span',
                      {
                        key: window.id,
                        style: { display: 'inline-flex', alignItems: 'center', gap: '5px' },
                        title: fmt(t(window.hint), {}) + (window.meter?.resetsAt ? ` · ${fmt(t('usage.resets'), { when: when(window.meter.resetsAt) })}` : ''),
                      },
                      h('span', null, t(window.label)),
                      h(
                        'span',
                        {
                          style: {
                            position: 'relative',
                            display: 'inline-block',
                            width: '34px',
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
                            background: meterColor(percent, window.meter?.status),
                          },
                        }),
                      ),
                      h('span', { style: { fontVariantNumeric: 'tabular-nums' } }, `${percent}%`),
                    )
                  }),
        ),
        open
          ? ReactDOM.createPortal(
              h(AllowanceModal, {
                t,
                state,
                refresh,
                onClose: () => setOpen(false),
              }),
              document.body,
            )
          : null,
      )
    }

    // --- modal ------------------------------------------------------------

    /** One large meter in the modal. */
    function MeterCard(props) {
      const { t, window, meter } = props
      const percent = typeof meter?.percent === 'number' ? Math.max(0, Math.min(100, meter.percent)) : 0
      const color = meterColor(percent, meter?.status)
      const limited = meter?.status === 'rate-limited'
      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: '14px',
            border: '1px solid var(--dsw-alias-border-l1)',
            borderRadius: '10px',
            background: 'var(--dsw-alias-bg-layer-1)',
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' } },
          h('span', { style: { fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, t(window.label)),
          h(
            'span',
            {
              style: {
                fontSize: '11px',
                color: limited ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-secondary)',
              },
            },
            limited ? t('usage.rateLimited') : t('usage.ok'),
          ),
        ),
        h(
          'div',
          {
            role: 'progressbar',
            'aria-valuenow': percent,
            'aria-valuemin': 0,
            'aria-valuemax': 100,
            'aria-label': t(window.label),
            style: {
              position: 'relative',
              height: '8px',
              borderRadius: '4px',
              background: 'var(--dsw-alias-bg-layer-2)',
              overflow: 'hidden',
            },
          },
          h('span', {
            style: { position: 'absolute', inset: '0 auto 0 0', width: `${percent}%`, background: color, borderRadius: '4px' },
          }),
        ),
        h(
          'div',
          { style: { display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } },
          h('span', { style: { fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-primary)' } }, fmt(t('usage.used'), { percent })),
          h('span', null, meter?.resetsAt ? fmt(t('usage.resets'), { when: when(meter.resetsAt) }) : ''),
        ),
        h('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 } }, t(window.hint)),
      )
    }

    /** One labelled figure in the token block. */
    function Figure(props) {
      const { t, label, value } = props
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
        h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, t(label)),
        h(
          'span',
          { style: { fontSize: '16px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums' } },
          count(value),
        ),
      )
    }

    /** The modal opened by the strip. */
    function AllowanceModal(props) {
      const { t, state, refresh, onClose } = props
      const closeRef = React.useRef(null)

      React.useEffect(() => {
        closeRef.current?.focus()
        const onKey = (event) => {
          if (event.key === 'Escape') onClose()
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [onClose])

      const totals = state.totals ?? {}
      const byModel = Object.entries(totals.byModel ?? {}).sort((left, right) => right[1].requests - left[1].requests)
      const updated = when(new Date().toISOString())

      return h(
        'div',
        {
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': t('usage.title'),
          onClick: (event) => {
            if (event.target === event.currentTarget) onClose()
          },
          style: {
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            background: 'color-mix(in srgb, #000 45%, transparent)',
          },
        },
        h(
          'div',
          {
            style: {
              width: 'min(640px, 100%)',
              maxHeight: 'calc(100vh - 48px)',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              padding: '18px',
              borderRadius: '14px',
              border: '1px solid var(--dsw-alias-border-l2)',
              background: 'var(--dsw-alias-bg-overlay)',
              boxShadow: '0 18px 48px rgba(0, 0, 0, 0.32)',
              color: 'var(--dsw-alias-label-primary)',
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' } },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
              h('strong', { style: { fontSize: '15px' } }, t('usage.title')),
              h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, t('usage.subtitle')),
            ),
            h(
              'button',
              {
                type: 'button',
                ref: closeRef,
                onClick: onClose,
                'aria-label': t('usage.close'),
                style: {
                  border: '1px solid var(--dsw-alias-border-l1)',
                  background: 'var(--dsw-alias-bg-layer-1)',
                  color: 'var(--dsw-alias-label-secondary)',
                  borderRadius: '8px',
                  padding: '4px 10px',
                  font: 'inherit',
                  fontSize: '11px',
                  cursor: 'pointer',
                },
              },
              t('usage.close'),
            ),
          ),

          state.status === 'ready'
            ? h(
                'div',
                { style: { display: 'grid', gap: '10px', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' } },
                WINDOWS.map((window) => h(MeterCard, { key: window.id, t, window, meter: state.usage?.[window.id] })),
              )
            : h(
                'div',
                {
                  style: {
                    padding: '12px',
                    borderRadius: '10px',
                    border: '1px solid var(--dsw-alias-border-l1)',
                    background: 'var(--dsw-alias-bg-layer-1)',
                    fontSize: '12px',
                    color: state.status === 'error' ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-secondary)',
                  },
                },
                state.status === 'loading'
                  ? t('usage.loading')
                  : state.status === 'nokey'
                    ? t('usage.noKey')
                    : `${t('usage.unavailable')}${state.message ? ` — ${state.message}` : ''}`,
              ),

          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
            h('div', { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' } },
              h('strong', { style: { fontSize: '13px' } }, t('usage.sessionTitle')),
              h(
                'button',
                {
                  type: 'button',
                  onClick: refresh,
                  style: {
                    border: '1px solid var(--dsw-alias-border-l1)',
                    background: 'var(--dsw-alias-bg-layer-1)',
                    color: 'var(--dsw-alias-label-secondary)',
                    borderRadius: '8px',
                    padding: '3px 9px',
                    font: 'inherit',
                    fontSize: '11px',
                    cursor: 'pointer',
                  },
                },
                t('usage.refresh'),
              ),
            ),
            h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 } }, t('usage.sessionHint')),
            h(
              'div',
              {
                style: {
                  display: 'grid',
                  gap: '12px',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1px solid var(--dsw-alias-border-l1)',
                  background: 'var(--dsw-alias-bg-layer-1)',
                },
              },
              h(Figure, { t, label: 'usage.requests', value: totals.requests ?? 0 }),
              h(Figure, { t, label: 'usage.input', value: totals.inputTokens ?? 0 }),
              h(Figure, { t, label: 'usage.output', value: totals.outputTokens ?? 0 }),
              h(Figure, { t, label: 'usage.cached', value: totals.cacheReadTokens ?? 0 }),
              h(Figure, { t, label: 'usage.reasoning', value: totals.reasoningTokens ?? 0 }),
            ),
            byModel.length === 0
              ? h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, t('usage.noRequests'))
              : h(
                  'div',
                  { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
                  h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' } }, t('usage.byModel')),
                  ...byModel.map(([id, value]) =>
                    h(
                      'div',
                      {
                        key: id,
                        style: {
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '10px',
                          fontSize: '11px',
                          padding: '4px 0',
                          borderTop: '1px solid var(--dsw-alias-border-l1)',
                        },
                      },
                      h('span', { style: { color: 'var(--dsw-alias-label-primary)' } }, id),
                      h(
                        'span',
                        { style: { color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums' } },
                        `${count(value.requests)} · ${count(value.inputTokens)} in · ${count(value.outputTokens)} out`,
                      ),
                    ),
                  ),
                ),
          ),
          h('span', { style: { fontSize: '10px', color: 'var(--dsw-alias-label-secondary)' } }, fmt(t('usage.updated'), { when: updated })),
        ),
      )
    }

    // --- settings card ----------------------------------------------------

    /** The key entry card shown on the provider row. */
    function KeyCard(props) {
      const { t } = props
      const [info, setInfo] = React.useState({ status: 'loading' })
      const [draft, setDraft] = React.useState('')
      const [reveal, setReveal] = React.useState(false)
      const [busy, setBusy] = React.useState(undefined)
      const [notice, setNotice] = React.useState(undefined)

      const describe = React.useCallback(async () => {
        try {
          const response = await fetch(KEY_PATH, { headers: { accept: 'application/json' } })
          const body = await response.json().catch(() => ({}))
          if (!response.ok) {
            setInfo({ status: 'error', message: body?.error ?? `HTTP ${response.status}` })
            return
          }
          setInfo({ status: 'ready', ...body })
        } catch (error) {
          setInfo({ status: 'error', message: String(error) })
        }
      }, [])

      React.useEffect(() => {
        describe()
      }, [describe])

      const save = async () => {
        if (draft.trim().length === 0) {
          setNotice({ tone: 'error', text: t('key.empty') })
          return
        }
        setBusy('save')
        setNotice(undefined)
        try {
          const response = await fetch(KEY_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ key: draft.trim() }),
          })
          const body = await response.json().catch(() => ({}))
          if (!response.ok) {
            setNotice({ tone: 'error', text: fmt(t('key.failed'), { message: body?.error ?? `HTTP ${response.status}` }) })
            return
          }
          setDraft('')
          setReveal(false)
          setNotice({ tone: 'ok', text: body?.verified === true ? t('key.saved') : t('key.savedUnverified') })
          await describe()
        } catch (error) {
          setNotice({ tone: 'error', text: fmt(t('key.failed'), { message: String(error) }) })
        } finally {
          setBusy(undefined)
        }
      }

      const clear = async () => {
        setBusy('clear')
        setNotice(undefined)
        try {
          const response = await fetch(KEY_PATH, { method: 'DELETE' })
          const body = await response.json().catch(() => ({}))
          if (!response.ok) {
            setNotice({ tone: 'error', text: fmt(t('key.clearFailed'), { message: body?.error ?? `HTTP ${response.status}` }) })
            return
          }
          setNotice({ tone: 'ok', text: t('key.cleared') })
          await describe()
        } catch (error) {
          setNotice({ tone: 'error', text: fmt(t('key.clearFailed'), { message: String(error) }) })
        } finally {
          setBusy(undefined)
        }
      }

      const configured = info.status === 'ready' && info.configured === true
      const writable = info.status === 'ready' && info.writable === true
      const fromEnv = configured && typeof info.source === 'string' && info.source !== 'stored' && info.source !== 'none'

      const field = {
        flex: '1 1 auto',
        minWidth: 0,
        padding: '6px 9px',
        borderRadius: '8px',
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-base)',
        color: 'var(--dsw-alias-label-primary)',
        font: 'inherit',
        fontSize: '12px',
      }
      const button = (disabled) => ({
        padding: '6px 11px',
        borderRadius: '8px',
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-2)',
        color: 'var(--dsw-alias-label-primary)',
        font: 'inherit',
        fontSize: '12px',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.55 : 1,
      })

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            marginTop: '8px',
            padding: '12px',
            borderRadius: '10px',
            border: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-1)',
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' } },
          h('strong', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-primary)' } }, t('key.title')),
          h(
            'span',
            {
              style: {
                fontSize: '11px',
                color: configured ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-warn-primary)',
              },
            },
            configured ? '● ' + t('usage.ok') : '○ ' + t('usage.noKey'),
          ),
        ),
        h(
          'span',
          { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 } },
          info.status === 'error'
            ? fmt(t('key.unavailable'), { message: info.message ?? '' })
            : configured
              ? fromEnv
                ? fmt(t('key.envSource'), { source: info.source })
                : fmt(t('key.stored'), { ref: info.ref ?? 'OPENCODE_API_KEY' })
              : fmt(t('key.notStored'), { ref: info.ref ?? 'OPENCODE_API_KEY' }),
        ),
        h(
          'span',
          { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 } },
          t('key.hint'),
        ),
        writable
          ? h(
              'div',
              { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' } },
              h('input', {
                type: reveal ? 'text' : 'password',
                value: draft,
                placeholder: t('key.placeholder'),
                spellCheck: false,
                autoComplete: 'off',
                onChange: (event) => setDraft(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === 'Enter') save()
                },
                style: field,
              }),
              h(
                'button',
                {
                  type: 'button',
                  onClick: () => setReveal((value) => !value),
                  style: button(false),
                  'aria-pressed': reveal,
                },
                reveal ? t('key.hide') : t('key.show'),
              ),
              h(
                'button',
                { type: 'button', onClick: save, disabled: busy !== undefined, style: button(busy !== undefined) },
                busy === 'save' ? t('key.saving') : t('key.save'),
              ),
              configured
                ? h(
                    'button',
                    { type: 'button', onClick: clear, disabled: busy !== undefined, style: button(busy !== undefined) },
                    busy === 'clear' ? t('key.clearing') : t('key.clear'),
                  )
                : null,
            )
          : info.status === 'ready'
            ? h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-state-warn-primary)' } }, t('key.readOnly'))
            : null,
        notice !== undefined
          ? h(
              'span',
              {
                role: 'status',
                style: {
                  fontSize: '11px',
                  lineHeight: 1.5,
                  color: notice.tone === 'error' ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-state-success-primary)',
                },
              },
              notice.text,
            )
          : null,
      )
    }

    /** Gate: draw the key card only for this connector's provider row. */
    function ProviderCardExtras(props) {
      const { t, provider } = props
      /*
       * The owner dispatches this slot with `entryKey = settingsNs`, which is
       * the namespace of the plugin that OWNS the row, not of this bundle — the
       * `opencode-go` route belongs to `llm-pi-ai`. So the row's own identity is
       * what decides: only the `opencode-go` provider gets a key card here, and
       * every other card on the page (xiaomi, Trae, …) is left untouched.
       */
      const route = provider?.provider ?? provider?.id
      if (route !== PROVIDER) return null
      return h(KeyCard, { t })
    }

    // --- registration -----------------------------------------------------

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, copy), 'dsh-connect-opencode-go: copy')
        const t = ctx.locale.bind(NS)

        const register = (name, options, component) => {
          try {
            ctx.slots.inject(name, () => ctx.slots.register({ name, ...options, locale: NS, inject: () => ({ t }) }, component))
          } catch (error) {
            console.error(`[dsh-connect-opencode-go] slot "${name}" failed to register:`, error)
          }
        }

        register('conversation.composer.dock', { id: 'dsh-connect-opencode-go-usage', order: 12 }, GoStrip)
        /*
         * Register under every namespace that may own the row. A keyed slot
         * renders only where its key is dispatched, so an unused registration
         * draws nothing; registering both keeps the card attached whether the
         * route is served by `llm-pi-ai` or by this bundle.
         */
        for (const key of CARD_KEYS) register('settings.models.provider-card', { key }, ProviderCardExtras)
      },
    }
  },
})
