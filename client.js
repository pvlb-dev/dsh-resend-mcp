/**
 * Browser half of dsh-resend-mcp: a settings page with the tool surface
 * (preset) and the Resend API key, plus an overview of the tools each surface
 * contains.
 *
 * The key is never read back: the Host reports only whether the credential
 * reference is configured, and a typed value is written write-only through the
 * credentials remote. The tool surface is the plugin's volatile `preset`
 * Config field, edited through the shared configuration form so the Host
 * validates and applies it without a restart.
 *
 * The page uses its own controls styled with the theme tokens (`--dsw-alias-*`)
 * and requires only React from the baseline module table, so it does not
 * depend on Harness Client internals.
 */
window.__ModuleLoader__.load({
  id: 'dsh-resend-mcp',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState, useSyncExternalStore } = React

    const NS = 'resendMcp'
    const ENTRY_ID = 'dsh-resend-mcp'
    const CREDENTIAL_REF = 'RESEND_API_KEY'

    // --- preset tool inventory: mirrors PRESETS in lib/selection.js ---
    // test/presets-sync.test.mjs compares this block to the host presets.
    const PRESET_TOOLS = {
      "minimal": ["send-email", "list-emails", "get-email", "list-domains"],
      "sending": ["send-email", "list-emails", "get-email", "list-domains", "list-contacts", "get-contact", "create-contact", "list-templates", "list-broadcasts"],
      "inbox": ["send-email", "list-emails", "get-email", "list-domains", "list-inboxes", "get-inbox", "list-inbox-threads", "get-inbox-thread", "list-inbox-thread-emails", "get-inbox-thread-email", "reply-to-inbox-thread-email", "send-new-inbox-email", "list-inbox-drafts", "get-inbox-draft"]
    }
    // --- end preset tool inventory ---

    const locales = {
      en: {
        title: 'Resend',
        toolSurface: 'Tool surface',
        toolSurfaceHint: 'How many Resend tools the model sees. The change applies immediately without a restart.',
        minimal: 'Minimal',
        minimalHint: '4 tools · 12.8 KB of schema',
        sending: 'Sending',
        sendingHint: '9 tools · 24.2 KB of schema',
        inbox: 'Inbox',
        inboxHint: '14 tools · 51.3 KB of schema',
        dispatcher: 'Simplified',
        dispatcherHint: '2 tools · 12.5 KB — every operation behind resend + resend_help',
        full: 'All tools',
        fullHint: 'Every operation as its own tool · ~380 KB of schema',
        custom: 'Custom allowlist',
        customHint: 'The current preset is a custom tool list from the profile configuration.',
        contains: 'Contains',
        insideDispatcher: 'Two tools: resend (calls any operation) and resend_help (that operation\'s schema on demand). Every operation the Resend server exposes is reachable.',
        insideFull: 'One mcp__resend__* tool per operation the Resend server exposes. The schema total is far larger than any curated surface.',
        insideCustom: 'The tool list comes from the tools/excludeTools fields in the profile configuration.',
        allSurfaces: 'Tool list per surface',
        apiKey: 'API key',
        apiKeyHint: 'Stored write-only in the DSH credential store under RESEND_API_KEY.',
        apiKeyConfigured: 'Configured · type a new key to replace it, or leave blank to keep it',
        apiKeyMissing: 'Not configured',
        unavailable: 'The Resend settings namespace is not served by this Host.',
        readOnly: 'This profile stores settings read-only.',
        saveFailed: 'The save was not accepted.',
        save: 'Save',
        saving: 'Saving…',
      },
      de: {
        title: 'Resend',
        toolSurface: 'Tool-Umfang',
        toolSurfaceHint: 'Wie viele Resend-Tools das Modell sieht. Die Änderung greift sofort, ohne Neustart.',
        minimal: 'Minimal',
        minimalHint: '4 Tools · 12,8 KB Schema',
        sending: 'Senden',
        sendingHint: '9 Tools · 24,2 KB Schema',
        inbox: 'Posteingang',
        inboxHint: '14 Tools · 51,3 KB Schema',
        dispatcher: 'Vereinfacht',
        dispatcherHint: '2 Tools · 12,5 KB — jede Operation über resend + resend_help',
        full: 'Alle Tools',
        fullHint: 'Jede Operation als eigenes Tool · ~380 KB Schema',
        custom: 'Eigene Liste',
        customHint: 'Das aktuelle Preset ist eine eigene Tool-Liste aus der Profilkonfiguration.',
        contains: 'Enthält',
        insideDispatcher: 'Zwei Tools: resend (ruft jede Operation auf) und resend_help (deren Schema bei Bedarf). Jede Operation des Resend-Servers ist erreichbar.',
        insideFull: 'Ein mcp__resend__*-Tool pro Operation des Resend-Servers. Das Schema ist um ein Vielfaches größer als bei jeder kuratierten Auswahl.',
        insideCustom: 'Die Liste kommt aus den Feldern tools/excludeTools der Profilkonfiguration.',
        allSurfaces: 'Tool-Liste je Umfang',
        apiKey: 'API-Schlüssel',
        apiKeyHint: 'Wird nur schreibend im DSH-Credential-Store unter RESEND_API_KEY abgelegt.',
        apiKeyConfigured: 'Konfiguriert · neu eingeben zum Ersetzen, leer lassen zum Behalten',
        apiKeyMissing: 'Nicht konfiguriert',
        unavailable: 'Der Resend-Settings-Namespace wird von diesem Host nicht angeboten.',
        readOnly: 'Dieses Profil speichert Einstellungen nur lesbar.',
        saveFailed: 'Speichern wurde nicht akzeptiert.',
        save: 'Speichern',
        saving: 'Speichert…',
      },
      zh: {
        title: 'Resend',
        toolSurface: '工具范围',
        toolSurfaceHint: '模型看到的 Resend 工具数量。修改立即生效，无需重启。',
        minimal: '最小',
        minimalHint: '4 个工具 · 12.8 KB 架构',
        sending: '发送',
        sendingHint: '9 个工具 · 24.2 KB 架构',
        inbox: '收件箱',
        inboxHint: '14 个工具 · 51.3 KB 架构',
        dispatcher: '简化',
        dispatcherHint: '2 个工具 · 12.5 KB — 通过 resend + resend_help 访问所有操作',
        full: '全部工具',
        fullHint: '每个操作都是独立工具 · 约 380 KB 架构',
        custom: '自定义列表',
        customHint: '当前预设是配置文件中的自定义工具列表。',
        contains: '包含',
        insideDispatcher: '两个工具：resend（调用任意操作）和 resend_help（按需返回该操作的架构）。Resend 服务器的每个操作都可访问。',
        insideFull: 'Resend 服务器的每个操作各有一个 mcp__resend__* 工具。架构总量远大于任何精选范围。',
        insideCustom: '工具列表来自配置文件中的 tools/excludeTools 字段。',
        allSurfaces: '各范围的工具列表',
        apiKey: 'API 密钥',
        apiKeyHint: '仅以写入方式保存在 DSH 凭据存储的 RESEND_API_KEY 下。',
        apiKeyConfigured: '已配置 · 输入新密钥以替换，留空则保持',
        apiKeyMissing: '未配置',
        unavailable: '此 Host 未提供 Resend 设置命名空间。',
        readOnly: '此配置档案中的设置只读。',
        saveFailed: '保存未被接受。',
        save: '保存',
        saving: '正在保存…',
      },
    }

    /** Tool surfaces the page offers, in display order. */
    const SURFACES = ['minimal', 'sending', 'inbox', 'dispatcher', 'full']

    const captionStyle = { margin: '0 0 12px', fontSize: '12px', lineHeight: 1.5, color: 'var(--dsw-alias-label-tertiary)' }
    const labelStyle = { fontSize: '13px', fontWeight: 500, lineHeight: 1.5, color: 'var(--dsw-alias-label-primary)' }
    const hintStyle = { margin: 0, fontSize: '12px', lineHeight: 1.5, color: 'var(--dsw-alias-label-tertiary)' }

    function Chip({ children }) {
      return h(
        'code',
        {
          style: {
            display: 'inline-block',
            padding: '1px 6px',
            margin: '0 4px 4px 0',
            borderRadius: 'var(--dsw-radius-sm)',
            background: 'var(--dsw-alias-bg-layer-2)',
            border: '0.5px solid var(--dsw-alias-border-l2)',
            fontSize: '12px',
            lineHeight: 1.6,
            color: 'var(--dsw-alias-label-secondary)',
          },
        },
        children,
      )
    }

    /** A single-choice segmented control built from buttons. */
    function Segmented({ id, value, options, onChange, label, disabled }) {
      const refs = useRef([])
      const index = options.findIndex((option) => option.value === value)
      const move = (next) => {
        const option = options[next]
        if (option === undefined || option.disabled === true) return
        onChange(option.value)
        refs.current[next]?.focus()
      }
      return h(
        'div',
        {
          role: 'radiogroup',
          'aria-label': label,
          style: {
            display: 'inline-flex',
            flexWrap: 'wrap',
            gap: '2px',
            padding: '4px',
            borderRadius: 'var(--dsw-radius-md)',
            background: 'var(--dsw-alias-bg-layer-2)',
            border: '0.5px solid var(--dsw-alias-border-l1)',
            alignSelf: 'flex-start',
          },
        },
        options.map((option, position) => {
          const selected = option.value === value
          const blocked = disabled || option.disabled === true
          return h(
            'button',
            {
              key: option.value,
              ref: (element) => { refs.current[position] = element },
              type: 'button',
              role: 'radio',
              'aria-checked': selected,
              tabIndex: selected || (index === -1 && position === 0) ? 0 : -1,
              title: option.title,
              disabled: blocked,
              onClick: () => {
                if (!selected) onChange(option.value)
              },
              onKeyDown: (event) => {
                if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                  event.preventDefault()
                  move((position + 1) % options.length)
                } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                  event.preventDefault()
                  move((position - 1 + options.length) % options.length)
                } else if (event.key === 'Home') {
                  event.preventDefault()
                  move(0)
                } else if (event.key === 'End') {
                  event.preventDefault()
                  move(options.length - 1)
                }
              },
              style: {
                height: '28px',
                padding: '0 14px',
                border: 0,
                borderRadius: 'var(--dsw-radius-sm)',
                background: selected ? 'var(--dsw-alias-bg-layer-1)' : 'transparent',
                boxShadow: selected ? 'var(--dsw-elevation-soft)' : 'none',
                color: selected ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
                font: 'inherit',
                fontSize: '13px',
                fontWeight: 500,
                lineHeight: '20px',
                whiteSpace: 'nowrap',
                cursor: blocked ? 'default' : 'pointer',
                opacity: blocked ? 0.4 : 1,
              },
            },
            option.label,
          )
        }),
      )
    }

    /** The write-only credential input. */
    function SecretField({ id, label, hint, text, disabled, onEdit, configured, stateLabel }) {
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '6px', padding: '12px 0', borderTop: '0.5px solid var(--dsw-alias-border-l2)' } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
          h('label', { htmlFor: id, style: { ...labelStyle, flex: 1 } }, label),
          h(
            'span',
            {
              style: {
                display: 'inline-block',
                padding: '1px 8px',
                borderRadius: '999px',
                fontSize: '11px',
                lineHeight: 1.6,
                background: 'var(--dsw-alias-bg-layer-2)',
                border: '0.5px solid var(--dsw-alias-border-l2)',
                color: configured ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-label-tertiary)',
              },
            },
            stateLabel,
          ),
        ),
        h('input', {
          id,
          type: 'password',
          autoComplete: 'new-password',
          value: text,
          disabled,
          onChange: (event) => { onEdit(event.target.value) },
          style: {
            height: '34px',
            padding: '0 12px',
            border: '0.5px solid var(--dsw-alias-border-l2)',
            borderRadius: 'var(--dsw-radius-md)',
            background: 'var(--dsw-alias-bg-layer-2)',
            font: 'inherit',
            fontSize: '13px',
            lineHeight: 1.5,
            color: 'var(--dsw-alias-label-primary)',
            opacity: disabled ? 0.6 : 1,
          },
        }),
        h('p', { style: hintStyle }, hint),
      )
    }

    /** The settings page. */
    function ResendSection(props) {
      const { t, scope, credentials } = props
      const subscribe = useCallback((listener) => scope.subscribe(listener), [scope])
      const getSnapshot = useCallback(() => scope.getSnapshot(), [scope])
      const snapshot = useSyncExternalStore(subscribe, getSnapshot)
      const [draft, setDraft] = useState(null)
      const [secret, setSecret] = useState('')
      const [credential, setCredential] = useState(null)
      const [saving, setSaving] = useState(false)
      const [failed, setFailed] = useState(false)
      const [refresh, setRefresh] = useState(0)
      const discard = useRef(() => {})
      discard.current = () => { setDraft(null); setSecret(''); setFailed(false) }

      useEffect(() => () => { discard.current() }, [])

      useEffect(() => {
        let alive = true
        credentials.describe().then(
          (value) => {
            if (alive) setCredential(value)
          },
          () => {
            if (alive) setCredential(null)
          },
        )
        return () => {
          alive = false
        }
      }, [credentials, refresh])

      const stored = typeof snapshot.value?.preset === 'string' ? snapshot.value.preset : 'sending'
      const current = draft ?? stored
      const dirty = (draft !== null && draft !== stored) || secret.length > 0
      const available = snapshot.status === 'ready'
      const writable = available && snapshot.writable === true
      const configured = credential?.configured === true
      const listed = PRESET_TOOLS[current]

      const save = async () => {
        if (saving || !dirty) return
        setSaving(true)
        setFailed(false)
        let accepted = true
        try {
          if (draft !== null && draft !== stored) {
            accepted = await scope.mutate(
              [{ op: 'set', path: ['preset'], value: draft }],
              snapshot.revision,
            )
          }
          if (accepted && secret.length > 0) accepted = await credentials.set(secret)
        } catch {
          accepted = false
        }
        setSaving(false)
        if (accepted) {
          setDraft(null)
          setSecret('')
          setRefresh((value) => value + 1)
        } else {
          setFailed(true)
        }
      }

      if (!available) {
        return h('p', { role: 'status', style: captionStyle }, t('unavailable'))
      }

      const blocked = !dirty || saving
      const surfaceHint = SURFACES.includes(current) ? t(`${current}Hint`) : t('customHint')
      const options = SURFACES.map((value) => ({ value, label: t(value), title: t(`${value}Hint`) }))

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column' } },
        !writable ? h('p', { role: 'status', style: captionStyle }, t('readOnly')) : null,
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '6px', padding: '5px 0 14px' } },
          h('div', { style: labelStyle }, t('toolSurface')),
          h(Segmented, {
            id: 'resend-mcp-surface',
            value: SURFACES.includes(current) ? current : '',
            options,
            onChange: (value) => { setDraft(value); setFailed(false) },
            label: t('toolSurface'),
            disabled: !writable,
          }),
          h('div', { style: hintStyle }, surfaceHint),
          h(
            'div',
            { style: { marginTop: '6px', fontSize: '12px', lineHeight: 1.6 } },
            h('span', { style: { color: 'var(--dsw-alias-label-secondary)', marginRight: '6px' } }, `${t('contains')}:`),
            listed !== undefined
              ? listed.map((name) => h(Chip, { key: name }, name))
              : h(
                  'span',
                  { style: { color: 'var(--dsw-alias-label-tertiary)' } },
                  current === 'dispatcher'
                    ? t('insideDispatcher')
                    : current === 'full'
                      ? t('insideFull')
                      : t('insideCustom'),
                ),
          ),
          h(
            'details',
            { style: { marginTop: '4px', fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } },
            h('summary', { style: { cursor: 'pointer', width: 'fit-content' } }, t('allSurfaces')),
            h(
              'div',
              { style: { display: 'grid', gap: '6px', marginTop: '8px', padding: '10px', borderRadius: 'var(--dsw-radius-md)', background: 'var(--dsw-alias-bg-layer-2)' } },
              SURFACES.map((surface) =>
                h(
                  'div',
                  { key: surface, style: { display: 'grid', gap: '2px' } },
                  h('div', { style: { ...labelStyle, fontSize: '12px' } }, t(surface)),
                  surface === 'dispatcher'
                    ? h('div', { style: hintStyle }, t('insideDispatcher'))
                    : surface === 'full'
                      ? h('div', { style: hintStyle }, t('insideFull'))
                      : h(
                          'div',
                          { style: { marginTop: '2px' } },
                          (PRESET_TOOLS[surface] ?? []).map((name) => h(Chip, { key: name }, name)),
                        ),
                ),
              ),
            ),
          ),
        ),
        h(SecretField, {
          id: 'resend-mcp-api-key',
          label: t('apiKey'),
          hint: t('apiKeyHint'),
          text: secret,
          disabled: !writable,
          onEdit: (value) => { setSecret(value); setFailed(false) },
          configured,
          stateLabel: configured ? t('apiKeyConfigured') : t('apiKeyMissing'),
        }),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '16px' } },
          failed
            ? h('p', { role: 'status', style: { ...hintStyle, flex: 1, color: 'var(--dsw-alias-state-error-primary)' } }, t('saveFailed'))
            : null,
          h(
            'button',
            {
              type: 'button',
              disabled: blocked,
              onClick: save,
              style: {
                appearance: 'none',
                border: '1px solid transparent',
                borderRadius: 'var(--dsw-radius-md)',
                padding: '5px 14px',
                font: 'inherit',
                fontSize: '13px',
                lineHeight: 1.5,
                cursor: blocked ? 'default' : 'pointer',
                background: 'var(--dsw-alias-label-primary)',
                color: 'var(--dsw-alias-bg-layer-1)',
                opacity: blocked ? 0.4 : 1,
                marginLeft: 'auto',
              },
            },
            saving ? t('saving') : t('save'),
          ),
        ),
      )
    }

    return {
      inject: ['slots', 'locale', 'configForms', 'remote'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, locales), 'dsh-resend-mcp: dictionaries')
        const scope = ctx.configForms.get(ENTRY_ID)
        const credentials = {
          describe: async () => {
            const response = await ctx.remote.credentials.describe([CREDENTIAL_REF])
            if (!response.ok) return null
            const info = response.value?.[CREDENTIAL_REF]
            return { configured: info?.configured === true, masked: info?.masked }
          },
          set: async (value) => {
            const response = await ctx.remote.credentials.set(CREDENTIAL_REF, value)
            return response.ok === true
          },
        }
        ctx.effect(
          () =>
            ctx.configForms.whileServed([ENTRY_ID], () =>
              ctx.slots.inject('settings.section', () =>
                ctx.slots.register(
                  {
                    name: 'settings.section',
                    id: 'resend-mcp',
                    order: 60,
                    label: () => t('title'),
                    locale: NS,
                    inject: () => ({ scope, credentials }),
                  },
                  ResendSection,
                ),
              ),
            ),
          'dsh-resend-mcp: settings page',
        )
      },
    }
  },
})
