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
    const MODELS_PATH = '/plugins/dsh-connect-opencode-go/models'

    /** How often the allowance and totals refresh while mounted. */
    const REFRESH_MS = 60_000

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
        'models.title': 'Models in the picker',
        'models.hint': 'Uncheck a model to keep it out of the model picker. The provider still serves the route; this only changes what is offered here.',
        'models.count': '{on} of {total} shown',
        'models.search': 'Filter by name or id…',
        'models.all': 'Select all',
        'models.reset': 'Show all',
        'models.save': 'Save selection',
        'models.saving': 'Saving…',
        'models.saved': 'Selection saved. The model picker updates now.',
        'models.failed': 'Could not save the selection: {message}',
        'models.loadFailed': 'Could not read the model list: {message}',
        'models.readOnly': 'This profile cannot edit the llm-pi-ai row, so the selection is read-only here.',
        'models.unavailable': 'unavailable',
        'models.unavailableHint': "llm-pi-ai derives a model's wire protocol from the route, and its installed catalog does not describe one for this model, so this route cannot serve it.",
        'usage.remaining': 'Remaining',
        'usage.allowanceOf': 'allowance',
        'usage.estimated': 'est.',
        'usage.spent': 'Spent',
        'usage.usedPct': 'used',
        'usage.listCost': 'At list price',
        'usage.sessionTitle': 'Local ledger',
        'usage.sessionHint': 'Every Go request this harness has folded, kept across restarts.',
        'usage.requests': 'Requests',
        'usage.input': 'Input tokens',
        'usage.output': 'Output tokens',
        'usage.cached': 'Cached reads',
        'usage.reasoning': 'Reasoning tokens',
        'usage.byModel': 'By model',
        'usage.noRequests': 'This workspace has not made a Go request yet.',
        'usage.refresh': 'Refresh',
        'usage.refreshing': 'Refreshing…',
        'usage.autoRefresh': 'Refreshes every minute',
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
        'models.title': '模型选择器里显示的模型',
        'models.hint': '取消勾选即可把该模型从模型选择器中隐藏。路由本身不受影响，只是不再列出它。',
        'models.count': '已显示 {on} / {total}',
        'models.search': '按名称或 id 筛选…',
        'models.all': '全选',
        'models.reset': '全部显示',
        'models.save': '保存选择',
        'models.saving': '正在保存…',
        'models.saved': '已保存，模型选择器已更新。',
        'models.failed': '保存失败：{message}',
        'models.loadFailed': '读取模型列表失败：{message}',
        'models.readOnly': '当前 profile 无法编辑 llm-pi-ai 行，这里只能查看。',
        'models.unavailable': '不可用',
        'models.unavailableHint': 'llm-pi-ai 的协议是按路由决定的，而它已安装的目录里没有这个模型的协议信息，所以本路由无法使用它。',
        'usage.remaining': '剩余',
        'usage.allowanceOf': '总额度',
        'usage.estimated': '估算',
        'usage.spent': '已花费',
        'usage.usedPct': '已用',
        'usage.listCost': '按牌价',
        'usage.sessionTitle': '本地账本',
        'usage.sessionHint': '这个 harness 记录到的全部 Go 请求，重启后保留。',
        'usage.requests': '请求数',
        'usage.input': '输入 token',
        'usage.output': '输出 token',
        'usage.cached': '缓存读取',
        'usage.reasoning': '推理 token',
        'usage.byModel': '按模型',
        'usage.noRequests': '本工作区还没有发出过 Go 请求。',
        'usage.refresh': '刷新',
        'usage.refreshing': '正在刷新…',
        'usage.autoRefresh': '每分钟自动刷新',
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

    /**
     * Design tokens for these surfaces.
     *
     * Every value is a host theme alias, so these surfaces inherit the desktop
     * palette and follow light/dark switching exactly as the rest of the app
     * does. Nothing here introduces a colour of its own; the only derived
     * values are `color-mix` washes of those aliases.
     */
    const T = {
      surface: 'var(--dsw-alias-bg-layer-1)',
      raised: 'var(--dsw-alias-bg-layer-2)',
      overlay: 'var(--dsw-alias-bg-overlay)',
      border: 'var(--dsw-alias-border-l1)',
      borderStrong: 'var(--dsw-alias-border-l2)',
      primary: 'var(--dsw-alias-label-primary)',
      secondary: 'var(--dsw-alias-label-secondary)',
      brand: 'var(--dsw-alias-brand-primary)',
      success: 'var(--dsw-alias-state-success-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
      radius: 'var(--dsw-radius-xl, 12px)',
      radiusSm: 'var(--dsw-radius-l, 8px)',
      radiusPill: '999px',
      shadow: '0 12px 32px color-mix(in srgb, #000 22%, transparent)',
      mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    }

    /** A wash of one theme alias, for card tints and status pills. */
    function tint(color, strength) {
      return `color-mix(in srgb, ${color} ${strength}%, transparent)`
    }

    /** One-click button shared by the panel and the key form. */
    function buttonStyle(kind, disabled) {
      const base = {
        padding: '5px 12px',
        borderRadius: T.radiusSm,
        border: `1px solid ${T.border}`,
        background: kind === 'primary' ? T.brand : T.raised,
        color: kind === 'primary' ? 'var(--dsw-alias-bg-base)' : T.primary,
        font: 'inherit',
        fontSize: '12px',
        fontWeight: 500,
        lineHeight: 1.5,
        cursor: disabled === true ? 'default' : 'pointer',
        opacity: disabled === true ? 0.55 : 1,
        transition: 'background 120ms ease, opacity 120ms ease',
        whiteSpace: 'nowrap',
      }
      if (kind === 'ghost') {
        return { ...base, background: 'transparent', color: T.secondary }
      }
      return base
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
        return {
          status: 'ready',
          usage: body.usage,
          balance: body.balance,
          totals: body.totals ?? {},
          displayName: body.displayName,
        }
      }
      if (body?.code === 'MISSING_CREDENTIAL') return { status: 'nokey', totals: body.totals ?? {} }
      return { status: 'error', message: body?.error, totals: body?.totals ?? {} }
    }

    /** Render a dollar figure with the precision its magnitude deserves. */
    function usd(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      if (value === 0) return '$0'
      if (Math.abs(value) < 0.01) return `$${value.toFixed(4)}`
      if (Math.abs(value) < 1) return `$${value.toFixed(3)}`
      return `$${value.toFixed(2)}`
    }

    /**
     * Subscribe to the allowance document, refreshing once a minute.
     *
     * A refresh never clears what is already on screen: the previous figures
     * stay visible while the next read is in flight, so the panel and the strip
     * do not blink every minute. Polling pauses while the page is hidden and
     * reads immediately when it becomes visible again, so a background tab does
     * not keep hitting the gateway.
     *
     * @param enabled - whether polling should run at all.
     * @returns the current state, a manual refresh, and the last read time.
     */
    function useUsage(enabled) {
      const [state, setState] = React.useState({ status: 'loading' })
      const [updatedAt, setUpdatedAt] = React.useState(undefined)
      const [busy, setBusy] = React.useState(false)

      const read = React.useCallback(async (signal, manual) => {
        if (manual) setBusy(true)
        try {
          const next = await loadUsage(signal)
          setState(next)
          setUpdatedAt(new Date())
        } catch (error) {
          if (error?.name !== 'AbortError') {
            setState((previous) =>
              previous.status === 'ready' ? { ...previous, stale: true } : { status: 'error', message: String(error) },
            )
          }
        } finally {
          if (manual) setBusy(false)
        }
      }, [])

      React.useEffect(() => {
        if (!enabled) return undefined
        const controller = new AbortController()
        let timer

        const tick = () => {
          if (document.visibilityState === 'hidden') return
          read(controller.signal, false)
        }

        read(controller.signal, false)
        timer = setInterval(tick, REFRESH_MS)

        const onVisible = () => {
          if (document.visibilityState === 'visible') read(controller.signal, false)
        }
        document.addEventListener('visibilitychange', onVisible)

        return () => {
          controller.abort()
          clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [enabled, read])

      return {
        state,
        updatedAt,
        busy,
        refresh: () => read(undefined, true),
      }
    }

    // --- composer-dock strip ----------------------------------------------

    /** The compact strip in the composer dock. */
    function GoStrip(props) {
      const { t, useProjection } = props
      const projection = typeof useProjection === 'function' ? useProjection('modelSelection') : undefined
      const active = selectedProvider(projection) === PROVIDER
      const { state, refresh, busy, updatedAt } = useUsage(active)
      const [open, setOpen] = React.useState(false)
      const [hover, setHover] = React.useState(false)

      if (!active) return null

      const ready = state.status === 'ready'
      const windows = WINDOWS.map((window) => ({
        ...window,
        meter: state.usage?.[window.id],
      }))
      /* The strip reports the tightest window, so a nearly-spent limit is visible
         without opening the panel. */
      const worst = windows.reduce(
        (acc, window) => Math.max(acc, typeof window.meter?.percent === 'number' ? window.meter.percent : 0),
        0,
      )

      return h(
        React.Fragment,
        null,
        h(
          'button',
          {
            type: 'button',
            onClick: () => setOpen(true),
            onMouseEnter: () => setHover(true),
            onMouseLeave: () => setHover(false),
            title: t('usage.open'),
            'aria-label': t('usage.open'),
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              gap: '10px',
              padding: '4px 11px 4px 9px',
              border: `1px solid ${ready ? T.border : T.borderStrong}`,
              borderRadius: T.radiusPill,
              background: hover ? T.raised : T.surface,
              color: T.secondary,
              font: 'inherit',
              fontSize: '11px',
              lineHeight: 1.5,
              cursor: 'pointer',
              transition: 'background 120ms ease, border-color 120ms ease',
            },
          },
          /* Brand dot, tinted by the tightest window. */
          h('span', {
            'aria-hidden': true,
            style: {
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              flex: '0 0 auto',
              background: ready ? meterColor(worst, undefined) : T.secondary,
              boxShadow: ready ? `0 0 0 3px ${tint(meterColor(worst, undefined), 22)}` : 'none',
            },
          }),
          h('span', { style: { color: T.primary, fontWeight: 600 } }, t('usage.label')),
          state.status === 'loading'
            ? h('span', null, t('usage.loading'))
            : state.status === 'nokey'
              ? h('span', { style: { color: T.warn } }, t('usage.noKey'))
              : state.status === 'error'
                ? h('span', { style: { color: T.error } }, t('usage.unavailable'))
                : windows.map((window, index) => {
                    const percent = typeof window.meter?.percent === 'number'
                      ? Math.max(0, Math.min(100, window.meter.percent))
                      : 0
                    return h(
                      React.Fragment,
                      { key: window.id },
                      index === 0
                        ? null
                        : h('span', {
                            'aria-hidden': true,
                            style: { width: '1px', height: '10px', background: T.border, flex: '0 0 auto' },
                          }),
                      h(
                        'span',
                        {
                          style: { display: 'inline-flex', alignItems: 'center', gap: '5px' },
                          title: `${t(window.hint)}${window.meter?.resetsAt ? ` · ${fmt(t('usage.resets'), { when: when(window.meter.resetsAt) })}` : ''}`,
                        },
                        h('span', { style: { color: T.secondary } }, t(window.label)),
                        h(
                          'span',
                          {
                            'aria-hidden': true,
                            style: {
                              position: 'relative',
                              display: 'inline-block',
                              width: '26px',
                              height: '3px',
                              borderRadius: '2px',
                              background: T.raised,
                              overflow: 'hidden',
                            },
                          },
                          h('span', {
                            style: {
                              position: 'absolute',
                              inset: '0 auto 0 0',
                              width: `${percent}%`,
                              borderRadius: '2px',
                              background: meterColor(percent, window.meter?.status),
                              transition: 'width 240ms ease',
                            },
                          }),
                        ),
                        h(
                          'span',
                          {
                            style: {
                              color: percent > 0 ? T.primary : T.secondary,
                              fontVariantNumeric: 'tabular-nums',
                              minWidth: '24px',
                            },
                          },
                          `${percent}%`,
                        ),
                      ),
                    )
                  }),
        ),
        open
          ? ReactDOM.createPortal(
              h(AllowanceModal, {
                t,
                state,
                refresh,
                busy,
                updatedAt,
                onClose: () => setOpen(false),
              }),
              document.body,
            )
          : null,
      )
    }

    // --- modal ------------------------------------------------------------

    /** One allowance window card in the panel. */
    function MeterCard(props) {
      const { t, window, meter, money } = props
      const percent = typeof meter?.percent === 'number' ? Math.max(0, Math.min(100, meter.percent)) : 0
      const color = meterColor(percent, meter?.status)
      const limited = meter?.status === 'rate-limited'
      /* The monthly window is the one with a dollar allowance behind it. */
      const amount = money !== undefined && window.id === 'monthly' ? money : undefined
      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            padding: '14px 15px',
            border: `1px solid ${limited ? tint(T.error, 40) : T.border}`,
            borderRadius: T.radius,
            background: T.surface,
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
          h('span', { style: { fontWeight: 600, fontSize: '12px', color: T.primary } }, t(window.label)),
          h(
            'span',
            {
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '10px',
                fontWeight: 500,
                padding: '1px 7px',
                borderRadius: T.radiusPill,
                color: limited ? T.error : T.success,
                background: tint(limited ? T.error : T.success, 14),
              },
            },
            h('span', {
              'aria-hidden': true,
              style: { width: '5px', height: '5px', borderRadius: '50%', background: limited ? T.error : T.success },
            }),
            limited ? t('usage.rateLimited') : t('usage.ok'),
          ),
        ),
        /* The remaining balance leads when this window has a dollar figure. */
        amount !== undefined
          ? h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: '1px' } },
              h(
                'span',
                {
                  style: {
                    fontSize: '24px',
                    fontWeight: 650,
                    lineHeight: 1.1,
                    color: T.primary,
                    fontVariantNumeric: 'tabular-nums',
                    letterSpacing: '-0.02em',
                  },
                },
                usd(amount.remainingUsd),
              ),
              h(
                'span',
                { style: { fontSize: '10px', color: T.secondary } },
                /* The allowance is derived (spend ÷ percent), so it is marked as
                   an estimate rather than presented as a measured total. */
                `${t('usage.remaining')} · ${amount.estimated === true ? '≈' : ''}${usd(amount.allowanceUsd)} ${t('usage.allowanceOf')}${
                  amount.estimated === true ? ` ${t('usage.estimated')}` : ''
                }`,
              ),
            )
          : null,
        h(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', gap: '4px' } },
          h(
            'span',
            {
              style: {
                fontSize: amount !== undefined ? '13px' : '26px',
                fontWeight: amount !== undefined ? 500 : 650,
                lineHeight: 1.1,
                color: amount !== undefined ? T.secondary : T.primary,
                fontVariantNumeric: 'tabular-nums',
                letterSpacing: amount !== undefined ? 'normal' : '-0.02em',
              },
            },
            String(percent),
          ),
          h('span', { style: { fontSize: amount !== undefined ? '11px' : '13px', fontWeight: 500, color: T.secondary } }, '%'),
          amount !== undefined
            ? h('span', { style: { fontSize: '10px', color: T.secondary, marginLeft: '2px' } }, t('usage.usedPct'))
            : null,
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
              height: '6px',
              borderRadius: '3px',
              background: T.raised,
              overflow: 'hidden',
            },
          },
          h('span', {
            style: {
              position: 'absolute',
              inset: '0 auto 0 0',
              width: `${percent}%`,
              borderRadius: '3px',
              background: color,
              transition: 'width 320ms ease',
            },
          }),
        ),
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '11px',
              color: T.secondary,
            },
          },
          h(
            'svg',
            {
              'aria-hidden': true,
              width: 11,
              height: 11,
              viewBox: '0 0 16 16',
              fill: 'none',
              style: { flex: '0 0 auto', opacity: 0.8 },
            },
            h('circle', { cx: 8, cy: 8, r: 6.25, stroke: 'currentColor', 'stroke-width': 1.5 }),
            h('path', { d: 'M8 4.75V8l2.25 1.5', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }),
          ),
          h('span', null, meter?.resetsAt ? fmt(t('usage.resets'), { when: when(meter.resetsAt) }) : '—'),
        ),
        h('div', { style: { fontSize: '11px', color: T.secondary, lineHeight: 1.55, opacity: 0.85 } }, t(window.hint)),
      )
    }

    /** One labelled figure in the token block. */
    function Figure(props) {
      const { t, label, value, text, accent } = props
      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: '3px',
            padding: '10px 12px',
            borderRadius: T.radiusSm,
            background: T.raised,
            border: `1px solid ${T.border}`,
          },
        },
        h('span', { style: { fontSize: '10px', color: T.secondary, letterSpacing: '0.02em' } }, t(label)),
        h(
          'span',
          {
            style: {
              fontSize: '17px',
              fontWeight: 600,
              color: accent === true ? T.brand : T.primary,
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.01em',
            },
          },
          text !== undefined ? text : count(value),
        ),
      )
    }

    /** The modal opened by the strip. */
    function AllowanceModal(props) {
      const { t, state, refresh, busy, updatedAt, onClose } = props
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
      const ready = state.status === 'ready'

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
            background: 'color-mix(in srgb, #000 52%, transparent)',
            backdropFilter: 'blur(2px)',
          },
        },
        h(
          'div',
          {
            style: {
              width: 'min(680px, 100%)',
              maxHeight: 'calc(100vh - 48px)',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              padding: '20px',
              borderRadius: '16px',
              border: `1px solid ${T.borderStrong}`,
              background: T.overlay,
              boxShadow: T.shadow,
              color: T.primary,
            },
          },
          /* Header */
          h(
            'div',
            { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '14px' } },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 } },
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                h('span', {
                  'aria-hidden': true,
                  style: {
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: T.brand,
                    boxShadow: `0 0 0 4px ${tint(T.brand, 22)}`,
                    flex: '0 0 auto',
                  },
                }),
                h('strong', { style: { fontSize: '15px', letterSpacing: '-0.01em' } }, t('usage.title')),
              ),
              h('span', { style: { fontSize: '11px', color: T.secondary } }, t('usage.subtitle')),
            ),
            h(
              'button',
              {
                type: 'button',
                ref: closeRef,
                onClick: onClose,
                'aria-label': t('usage.close'),
                style: buttonStyle('ghost', false),
              },
              t('usage.close'),
            ),
          ),

          /* Allowance windows */
          ready
            ? h(
                'div',
                { style: { display: 'grid', gap: '10px', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' } },
                WINDOWS.map((window) =>
                  h(MeterCard, {
                    key: window.id,
                    t,
                    window,
                    meter: state.usage?.[window.id],
                    money: state.balance,
                  }),
                ),
              )
            : h(
                'div',
                {
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '14px',
                    borderRadius: T.radius,
                    border: `1px solid ${state.status === 'error' ? 'color-mix(in srgb, ' + T.error + ' 40%, transparent)' : T.border}`,
                    background: state.status === 'error' ? `color-mix(in srgb, ${T.error} 8%, transparent)` : T.surface,
                    fontSize: '12px',
                    lineHeight: 1.55,
                    color: state.status === 'error' ? T.error : T.secondary,
                  },
                },
                state.status === 'loading'
                  ? t('usage.loading')
                  : state.status === 'nokey'
                    ? t('usage.noKey')
                    : `${t('usage.unavailable')}${state.message ? ` — ${state.message}` : ''}`,
              ),

          /* This process's traffic */
          h(
            'div',
            { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' } },
              h(
                'div',
                { style: { display: 'flex', alignItems: 'baseline', gap: '8px', minWidth: 0 } },
                h('strong', { style: { fontSize: '12px' } }, t('usage.sessionTitle')),
                h('span', { style: { fontSize: '10px', color: T.secondary } }, t('usage.sessionHint')),
              ),
              h(
                'button',
                { type: 'button', onClick: refresh, disabled: busy === true, style: buttonStyle('default', busy === true) },
                busy === true ? t('usage.refreshing') : t('usage.refresh'),
              ),
            ),
            h(
              'div',
              {
                style: {
                  display: 'grid',
                  gap: '8px',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))',
                },
              },
              h(Figure, { t, label: 'usage.requests', value: totals.requests ?? 0, accent: true }),
              h(Figure, { t, label: 'usage.spent', text: usd(totals.spentUsd ?? 0), accent: true }),
              h(Figure, { t, label: 'usage.input', value: totals.inputTokens ?? 0 }),
              h(Figure, { t, label: 'usage.output', value: totals.outputTokens ?? 0 }),
              h(Figure, { t, label: 'usage.cached', value: totals.cacheReadTokens ?? 0 }),
              h(Figure, { t, label: 'usage.reasoning', value: totals.reasoningTokens ?? 0 }),
            ),
            byModel.length === 0
              ? h(
                  'span',
                  { style: { fontSize: '11px', color: T.secondary, padding: '8px 2px' } },
                  t('usage.noRequests'),
                )
              : h(
                  'div',
                  { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
                  h(
                    'span',
                    { style: { fontSize: '10px', color: T.secondary, letterSpacing: '0.02em', paddingBottom: '2px' } },
                    t('usage.byModel'),
                  ),
                  ...byModel.map(([id, value]) =>
                    h(
                      'div',
                      {
                        key: id,
                        style: {
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          fontSize: '11px',
                          padding: '7px 2px',
                          borderTop: `1px solid ${T.border}`,
                        },
                      },
                      h(
                        'span',
                        {
                          style: {
                            color: T.primary,
                            fontFamily: T.mono,
                            fontSize: '11px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          },
                        },
                        id,
                      ),
                      h(
                        'span',
                        {
                          style: {
                            color: T.secondary,
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            flex: '0 0 auto',
                          },
                        },
                        `${count(value.requests)} × · ${count(value.inputTokens)} in · ${count(value.outputTokens)} out`,
                      ),
                    ),
                  ),
                ),
          ),

          /* Footer */
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                paddingTop: '2px',
                fontSize: '10px',
                color: T.secondary,
              },
            },
            h('span', null, fmt(t('usage.updated'), { when: updatedAt === undefined ? '—' : when(updatedAt.toISOString()) })),
            h('span', null, t('usage.autoRefresh')),
          ),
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
      /*
       * `credentials.describe` reports `source: 'file'` for a value this harness
       * stored itself (the credentials file) and `'env'` for an inherited
       * process variable. Only the latter is outside this page's control, so the
       * card must not describe a stored key as an environment value.
       */
      const fromEnv = configured && info.source === 'env'

      const field = {
        flex: '1 1 200px',
        minWidth: 0,
        padding: '6px 10px',
        borderRadius: T.radiusSm,
        border: `1px solid ${T.border}`,
        background: 'var(--dsw-alias-bg-base)',
        color: T.primary,
        font: 'inherit',
        fontFamily: T.mono,
        fontSize: '12px',
        outline: 'none',
      }

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            marginTop: '10px',
            padding: '14px',
            borderRadius: T.radius,
            border: `1px solid ${T.border}`,
            background: T.surface,
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
          h('strong', { style: { fontSize: '12px', color: T.primary } }, t('key.title')),
          h(
            'span',
            {
              style: {
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '10px',
                fontWeight: 500,
                padding: '1px 8px',
                borderRadius: T.radiusPill,
                color: configured ? T.success : T.warn,
                background: configured
                  ? `color-mix(in srgb, ${T.success} 14%, transparent)`
                  : `color-mix(in srgb, ${T.warn} 14%, transparent)`,
              },
            },
            h('span', {
              'aria-hidden': true,
              style: {
                width: '5px',
                height: '5px',
                borderRadius: '50%',
                background: configured ? T.success : T.warn,
              },
            }),
            configured ? t('usage.ok') : t('usage.noKey'),
          ),
        ),
        h(
          'span',
          { style: { fontSize: '11px', color: T.secondary, lineHeight: 1.55 } },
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
          { style: { fontSize: '11px', color: T.secondary, lineHeight: 1.55, opacity: 0.85 } },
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
                'aria-label': t('key.title'),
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
                  style: buttonStyle('ghost', false),
                  'aria-pressed': reveal,
                },
                reveal ? t('key.hide') : t('key.show'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: save,
                  disabled: busy !== undefined,
                  style: buttonStyle('primary', busy !== undefined),
                },
                busy === 'save' ? t('key.saving') : t('key.save'),
              ),
              configured
                ? h(
                    'button',
                    {
                      type: 'button',
                      onClick: clear,
                      disabled: busy !== undefined,
                      style: buttonStyle('ghost', busy !== undefined),
                    },
                    busy === 'clear' ? t('key.clearing') : t('key.clear'),
                  )
                : null,
            )
          : info.status === 'ready'
            ? h('span', { style: { fontSize: '11px', color: T.warn } }, t('key.readOnly'))
            : null,
        notice !== undefined
          ? h(
              'span',
              {
                role: 'status',
                style: {
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '11px',
                  lineHeight: 1.5,
                  color: notice.tone === 'error' ? T.error : T.success,
                },
              },
              h('span', {
                'aria-hidden': true,
                style: {
                  width: '5px',
                  height: '5px',
                  borderRadius: '50%',
                  flex: '0 0 auto',
                  background: notice.tone === 'error' ? T.error : T.success,
                },
              }),
              notice.text,
            )
          : null,
      )
    }

    // --- model selection --------------------------------------------------

    /**
     * Choose which Go models reach the model picker.
     *
     * The route is served by `llm-pi-ai`, so its `models` list is the only
     * supported filter; this panel edits that list through the Host. An empty
     * selection means "every model", which is the provider's default, so the
     * panel says so rather than showing a misleading zero.
     */
    function ModelPicker(props) {
      const { t } = props
      const [state, setState] = React.useState({ status: 'loading' })
      const [draft, setDraft] = React.useState([])
      const [query, setQuery] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [notice, setNotice] = React.useState(undefined)

      const load = React.useCallback(async () => {
        try {
          const response = await fetch(MODELS_PATH, { headers: { accept: 'application/json' } })
          const body = await response.json().catch(() => ({}))
          if (!response.ok) {
            setState({ status: 'error', message: body?.error ?? `HTTP ${response.status}` })
            return
          }
          const selected = Array.isArray(body.selected) ? body.selected : []
          setState({
            status: 'ready',
            models: Array.isArray(body.models) ? body.models : [],
            writable: body.writable === true,
          })
          setDraft(selected)
        } catch (error) {
          setState({ status: 'error', message: String(error) })
        }
      }, [])

      React.useEffect(() => {
        load()
      }, [load])

      const models = state.models ?? []
      const selectable = models.filter((model) => model.selectable !== false)
      const all = draft.length === 0
      const isOn = (id) => all || draft.includes(id)

      const toggle = (id) => {
        setNotice(undefined)
        if (all) {
          /* Leaving "all" means: everything except the one just switched off. */
          setDraft(selectable.map((model) => model.id).filter((candidate) => candidate !== id))
          return
        }
        setDraft((current) =>
          current.includes(id) ? current.filter((candidate) => candidate !== id) : [...current, id],
        )
      }

      const save = async () => {
        setBusy(true)
        setNotice(undefined)
        try {
          const response = await fetch(MODELS_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ models: draft }),
          })
          const body = await response.json().catch(() => ({}))
          if (!response.ok) {
            setNotice({ tone: 'error', text: fmt(t('models.failed'), { message: body?.error ?? `HTTP ${response.status}` }) })
            return
          }
          setNotice({ tone: 'ok', text: t('models.saved') })
          await load()
        } catch (error) {
          setNotice({ tone: 'error', text: fmt(t('models.failed'), { message: String(error) }) })
        } finally {
          setBusy(false)
        }
      }

      const shown = models.filter((model) => {
        if (query.trim().length === 0) return true
        const needle = query.trim().toLowerCase()
        return model.id.toLowerCase().includes(needle) || String(model.name ?? '').toLowerCase().includes(needle)
      })

      const enabledCount = all ? selectable.length : draft.length
      const dirty = !sameSelection(draft, state.selected ?? [])

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            marginTop: '10px',
            padding: '14px',
            borderRadius: T.radius,
            border: `1px solid ${T.border}`,
            background: T.surface,
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
          h('strong', { style: { fontSize: '12px', color: T.primary } }, t('models.title')),
          h(
            'span',
            { style: { fontSize: '10px', color: T.secondary, fontVariantNumeric: 'tabular-nums' } },
            fmt(t('models.count'), { on: enabledCount, total: models.length }),
          ),
        ),
        h('span', { style: { fontSize: '11px', color: T.secondary, lineHeight: 1.55 } }, t('models.hint')),

        state.status === 'error'
          ? h('span', { style: { fontSize: '11px', color: T.error } }, fmt(t('models.loadFailed'), { message: state.message ?? '' }))
          : null,

        state.status === 'ready'
          ? h(
              React.Fragment,
              null,
              h(
                'div',
                { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' } },
                h('input', {
                  type: 'search',
                  value: query,
                  placeholder: t('models.search'),
                  onChange: (event) => setQuery(event.target.value),
                  style: {
                    flex: '1 1 160px',
                    minWidth: 0,
                    padding: '5px 9px',
                    borderRadius: T.radiusSm,
                    border: `1px solid ${T.border}`,
                    background: 'var(--dsw-alias-bg-base)',
                    color: T.primary,
                    font: 'inherit',
                    fontSize: '11px',
                  },
                }),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => {
                      setNotice(undefined)
                      setDraft(models.map((model) => model.id))
                    },
                    style: buttonStyle('ghost', false),
                  },
                  t('models.all'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => {
                      setNotice(undefined)
                      setDraft([])
                    },
                    style: buttonStyle('ghost', false),
                  },
                  t('models.reset'),
                ),
              ),
              h(
                'div',
                {
                  style: {
                    display: 'grid',
                    gap: '4px',
                    maxHeight: '260px',
                    overflowY: 'auto',
                    padding: '4px',
                    borderRadius: T.radiusSm,
                    border: `1px solid ${T.border}`,
                    background: 'var(--dsw-alias-bg-base)',
                  },
                },
                ...shown.map((model) =>
                  h(
                    'label',
                    {
                      key: model.id,
                      title: model.selectable === false ? model.reason ?? t('models.unavailableHint') : undefined,
                      style: {
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '5px 7px',
                        borderRadius: T.radiusSm,
                        cursor: state.writable && model.selectable !== false ? 'pointer' : 'default',
                        fontSize: '11px',
                        opacity: model.selectable === false ? 0.55 : 1,
                      },
                    },
                    h('input', {
                      type: 'checkbox',
                      checked: model.selectable !== false && isOn(model.id),
                      disabled: state.writable !== true || model.selectable === false,
                      onChange: () => toggle(model.id),
                      style: { accentColor: T.brand, flex: '0 0 auto' },
                    }),
                    h(
                      'span',
                      {
                        style: {
                          color: T.primary,
                          fontFamily: T.mono,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        },
                      },
                      model.id,
                    ),
                    h(
                      'span',
                      {
                        style: {
                          marginLeft: 'auto',
                          color: model.selectable === false ? T.warn : T.secondary,
                          fontSize: '10px',
                          whiteSpace: 'nowrap',
                          flex: '0 0 auto',
                        },
                      },
                      model.selectable === false
                        ? t('models.unavailable')
                        : model.name !== undefined && model.name !== model.id
                          ? model.name
                          : '',
                    ),
                  ),
                ),
              ),
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
                h(
                  'span',
                  { style: { fontSize: '10px', color: T.secondary } },
                  state.writable === true ? '' : t('models.readOnly'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: save,
                    disabled: busy || !dirty || state.writable !== true,
                    style: buttonStyle('primary', busy || !dirty || state.writable !== true),
                  },
                  busy ? t('models.saving') : t('models.save'),
                ),
              ),
            )
          : null,

        notice !== undefined
          ? h(
              'span',
              {
                role: 'status',
                style: { fontSize: '11px', color: notice.tone === 'error' ? T.error : T.success },
              },
              notice.text,
            )
          : null,
      )
    }

    /** Whether two model selections describe the same set. */
    function sameSelection(left, right) {
      if (left.length !== right.length) return false
      const set = new Set(left)
      return right.every((id) => set.has(id))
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
      return h(React.Fragment, null, h(KeyCard, { t }), h(ModelPicker, { t }))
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
