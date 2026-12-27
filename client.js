/**
 * Browser half of dsh-resend-mcp: a settings page with the tool surface
 * (preset) and the Resend API key.
 *
 * The key is never read back: the Host reports only whether the credential
 * reference is configured and an optional masked preview, and a typed value is
 * written write-only through the credentials remote. The tool surface is the
 * plugin's volatile `preset` Config field, edited through the shared
 * configuration form so the Host validates and applies it without a restart.
 */
window.__ModuleLoader__.load({
  id: 'dsh-resend-mcp',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useState, useSyncExternalStore } = React
    const { SegmentedControl, SettingsForm, SettingsSecretField } = require(
      '@deepseek-ai/dsh-client-ui-primitives/client',
    )

    const NS = 'resendMcp'
    const ENTRY_ID = 'dsh-resend-mcp'
    const CREDENTIAL_REF = 'RESEND_API_KEY'

    const locales = {
      en: {
        title: 'Resend',
        toolSurface: 'Tool surface',
        toolSurfaceHint: 'How many Resend tools the model sees. The change applies immediately.',
        minimal: 'Minimal',
        minimalHint: '4 tools · 12.8 KB of schema',
        sending: 'Sending',
        sendingHint: '9 tools · 24.2 KB of schema',
        inbox: 'Inbox',
        inboxHint: '14 tools · 51.3 KB of schema',
        dispatcher: 'Simplified',
        dispatcherHint: '2 tools · 12.5 KB — every operation behind resend + resend_help',
        full: 'All tools',
        fullHint: 'Every Resend tool, one per operation · ~380 KB of schema',
        custom: 'Custom allowlist',
        customHint: 'The current preset is a custom tool list from the profile configuration.',
        apiKey: 'API key',
        apiKeyHint: 'Stored write-only in the DSH credential store under RESEND_API_KEY.',
        apiKeyConfigured: 'A key is configured. Type a new one to replace it; leave blank to keep it.',
        apiKeyMissing: 'No key is configured.',
        unavailable: 'The Resend settings namespace is not served by this Host.',
        readOnly: 'This profile stores settings read-only.',
        saveFailed: 'The save was not accepted.',
        save: 'Save',
        saving: 'Saving…',
      },
      de: {
        title: 'Resend',
        toolSurface: 'Tool-Umfang',
        toolSurfaceHint: 'Wie viele Resend-Tools das Modell sieht. Die Änderung greift sofort.',
        minimal: 'Minimal',
        minimalHint: '4 Tools · 12,8 KB Schema',
        sending: 'Senden',
        sendingHint: '9 Tools · 24,2 KB Schema',
        inbox: 'Posteingang',
        inboxHint: '14 Tools · 51,3 KB Schema',
        dispatcher: 'Vereinfacht',
        dispatcherHint: '2 Tools · 12,5 KB — jede Operation über resend + resend_help',
        full: 'Alle Tools',
        fullHint: 'Alle Resend-Tools, eins pro Operation · ~380 KB Schema',
        custom: 'Eigene Liste',
        customHint: 'Das aktuelle Preset ist eine eigene Tool-Liste aus der Profilkonfiguration.',
        apiKey: 'API-Schlüssel',
        apiKeyHint: 'Wird nur schreibend im DSH-Credential-Store unter RESEND_API_KEY abgelegt.',
        apiKeyConfigured: 'Ein Schlüssel ist hinterlegt. Neu eingeben zum Ersetzen; leer lassen zum Behalten.',
        apiKeyMissing: 'Kein Schlüssel hinterlegt.',
        unavailable: 'Der Resend-Settings-Namespace wird von diesem Host nicht angeboten.',
        readOnly: 'Dieses Profil speichert Einstellungen nur lesbar.',
        saveFailed: 'Speichern wurde nicht akzeptiert.',
        save: 'Speichern',
        saving: 'Speichert…',
      },
      zh: {
        title: 'Resend',
        toolSurface: '工具范围',
        toolSurfaceHint: '模型看到的 Resend 工具数量。修改立即生效。',
        minimal: '最小',
        minimalHint: '4 个工具 · 12.8 KB 架构',
        sending: '发送',
        sendingHint: '9 个工具 · 24.2 KB 架构',
        inbox: '收件箱',
        inboxHint: '14 个工具 · 51.3 KB 架构',
        dispatcher: '简化',
        dispatcherHint: '2 个工具 · 12.5 KB — 通过 resend + resend_help 访问所有操作',
        full: '全部工具',
        fullHint: '每个 Resend 工具都是一个操作 · 约 380 KB 架构',
        custom: '自定义列表',
        customHint: '当前预设是配置文件中的自定义工具列表。',
        apiKey: 'API 密钥',
        apiKeyHint: '仅以写入方式保存在 DSH 凭据存储的 RESEND_API_KEY 下。',
        apiKeyConfigured: '已配置密钥。输入新密钥以替换；留空则保持。',
        apiKeyMissing: '尚未配置密钥。',
        unavailable: '此 Host 未提供 Resend 设置命名空间。',
        readOnly: '此配置档案中的设置只读。',
        saveFailed: '保存未被接受。',
        save: '保存',
        saving: '正在保存…',
      },
    }

    /** Tool surfaces the page offers, in display order. */
    const SURFACES = ['minimal', 'sending', 'inbox', 'dispatcher', 'full']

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

      const labels = {
        unavailable: t('unavailable'),
        readOnly: t('readOnly'),
        saveFailed: t('saveFailed'),
        save: t('save'),
        saving: t('saving'),
      }
      const state = {
        available,
        writable,
        dirty,
        invalid: false,
        saving,
        failed,
      }

      const options = SURFACES.map((value) => ({
        value,
        label: t(value),
        title: t(`${value}Hint`),
      }))
      const surfaceHint = SURFACES.includes(current) ? t(`${current}Hint`) : t('customHint')

      return h(
        SettingsForm,
        { labels, state, onSave: save, onDiscard: () => { setDraft(null); setSecret(''); setFailed(false) } },
        h(
          'div',
          { style: { display: 'grid', gap: '6px', marginBottom: '16px' } },
          h('div', { style: { fontWeight: 600 } }, t('toolSurface')),
          h(SegmentedControl, {
            id: 'resend-mcp-surface',
            value: SURFACES.includes(current) ? current : '',
            options,
            onChange: (value) => { setDraft(value); setFailed(false) },
            label: t('toolSurface'),
            disabled: !writable,
          }),
          h('div', { style: { opacity: 0.75, fontSize: '12px' } }, surfaceHint),
        ),
        h(SettingsSecretField, {
          id: 'resend-mcp-api-key',
          label: t('apiKey'),
          hint: configured ? t('apiKeyConfigured') : t('apiKeyMissing'),
          text: secret,
          disabled: !writable,
          onEdit: (value) => { setSecret(value); setFailed(false) },
          configured,
          stateLabel: configured ? t('apiKeyConfigured') : t('apiKeyMissing'),
        }),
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
