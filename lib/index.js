/**
 * dsh-resend-mcp — Resend email tools for DeepSeek Harness.
 *
 * Resolves the Resend API key from the DSH credential store, connects to
 * Resend's hosted MCP server, and exposes a filtered set of its tools as
 * `mcp__resend__*` with a native `resend_status` diagnostic.
 *
 * @module dsh-resend-mcp
 */

import z from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { createMcpToolDefinition } from '@deepseek-ai/dsh-mcp-client'
import { createBridge } from './bridge.js'
import { helpParameterSpec, helpToolName, renderHelp } from './dispatcher.js'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'dsh-resend-mcp'

/** Services required before this plugin can activate. */
export const inject = ['tools', 'credentials', 'systemPrompt']

/**
 * Plugin configuration. Every field has a safe default so the bundle row can
 * mount with `config: {}`.
 */
export const Config = z.object({
  serverName: z
    .string()
    .default('resend')
    .pattern(/^[A-Za-z0-9_-]{1,32}$/)
    .description('Namespace for the model-facing tools (mcp__<serverName>__<tool>).'),
  url: z
    .string()
    .default('https://mcp.resend.com/mcp')
    .description("Resend's Streamable HTTP MCP endpoint."),
  apiKeyEnv: z
    .string()
    .role('credential-ref')
    .default('RESEND_API_KEY')
    .pattern(/^[A-Za-z_][A-Za-z0-9_]*$/)
    .description('DSH credential reference holding the Resend API key (never the value).'),
  preset: z
    .string()
    .default('sending')
    .pattern(/^(minimal|sending|inbox|full|dispatcher|custom)$/)
    .volatile()
    .description(
      'Tool surface: a curated subset, `full`, or `dispatcher` (one call tool plus a help tool for every operation). A non-empty `tools` list replaces it.',
    ),
  tools: z
    .array(String)
    .default([])
    .description('Explicit tool allowlist patterns; `*` is a wildcard. Non-empty replaces the preset.'),
  excludeTools: z
    .array(String)
    .default([])
    .description('Tool patterns removed after the preset/allowlist is applied.'),
  toolCallTimeoutMs: z
    .number()
    .default(60_000)
    .description('Per-tool-call timeout in milliseconds.'),
  startupTimeoutMs: z
    .number()
    .default(30_000)
    .description('Initial connection and tool-list timeout in milliseconds.'),
  failOnStartupError: z
    .boolean()
    .default(true)
    .description('Fail plugin activation instead of keeping resend_status with retries.'),
  maxCatalogBytes: z
    .number()
    .default(24_576)
    .description('Byte budget for the operation catalog embedded in the dispatcher tool description.'),
})

/**
 * Render `resend_status` output as compact, secret-free text.
 *
 * @param {object} value - status value.
 * @returns {Array<{type: 'text', text: string}>} content blocks.
 */
function renderStatus(value) {
  const lines = [
    `Resend MCP: ${value.connected ? 'connected' : 'disconnected'}`,
    `Endpoint: ${value.endpoint}`,
    `Namespace: ${value.serverName}`,
    `Preset: ${value.preset}`,
    `Credential: ${value.credentialRef} (${value.credentialConfigured ? `configured via ${value.credentialSource || 'unknown'}` : 'not configured'})`,
    `Tools: ${value.registeredToolCount}/${value.availableToolCount} registered`,
  ]
  if (value.mode === 'dispatcher') {
    lines.push(`Dispatcher: ${value.operationCount} operations behind \`${value.serverName}({ operation, args })\``)
  }
  if (value.registeredTools.length > 0) lines.push(`Registered: ${value.registeredTools.join(', ')}`)
  if (value.missingPatterns.length > 0) lines.push(`Unmatched patterns: ${value.missingPatterns.join(', ')}`)
  if (value.missingExcludePatterns.length > 0) lines.push(`Unmatched excludes: ${value.missingExcludePatterns.join(', ')}`)
  if (value.lastError) lines.push(`Last error: ${value.lastError}`)
  return [{ type: 'text', text: lines.join('\n') }]
}

/**
 * Build the native diagnostic tool.
 *
 * @param {object} options - tool dependencies.
 * @param {object} options.ctx - plugin context carrying `credentials`.
 * @param {object} options.config - resolved plugin config.
 * @param {() => object} options.snapshot - current bridge state snapshot.
 * @returns {object} DSH tool definition.
 */
function createStatusTool({ ctx, config, snapshot }) {
  return defineTool({
    name: 'resend_status',
    description:
      'Report the Resend MCP plugin connection, credential reference (never the value), active tool preset, and registered tools.',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        properties: {
          connected: { type: 'boolean' },
          serverName: { type: 'string' },
          endpoint: { type: 'string' },
          preset: { type: 'string' },
          mode: { type: 'string' },
          operationCount: { type: 'number' },
          credentialRef: { type: 'string' },
          credentialConfigured: { type: 'boolean' },
          credentialSource: { type: 'string' },
          registeredToolCount: { type: 'number' },
          registeredTools: { type: 'array', items: { type: 'string' } },
          availableToolCount: { type: 'number' },
          missingPatterns: { type: 'array', items: { type: 'string' } },
          missingExcludePatterns: { type: 'array', items: { type: 'string' } },
          lastError: { type: 'string' },
        },
        additionalProperties: false,
      },
      render: (_args, value) => renderStatus(value),
    },
    async execute() {
      const ref = credentialRef(config.apiKeyEnv)
      let configured = false
      let source = ''
      try {
        const info = await ctx.credentials.describe(ref)
        configured = info?.configured === true
        source = typeof info?.source === 'string' ? info.source : ''
      } catch {
        /* status must not fail on a credential-store read error */
      }
      const state = snapshot()
      const registeredTools = state.dispatcher
        ? [...state.registeredTools, helpToolName(config.serverName)]
        : state.registeredTools
      return {
        connected: state.connected,
        serverName: state.serverName,
        endpoint: state.endpoint,
        preset: state.preset,
        mode: state.dispatcher ? 'dispatcher' : 'tools',
        operationCount: state.catalog.length,
        credentialRef: config.apiKeyEnv,
        credentialConfigured: configured,
        credentialSource: source,
        registeredToolCount: registeredTools.length,
        registeredTools,
        availableToolCount: state.availableCount,
        missingPatterns: state.missingPatterns,
        missingExcludePatterns: state.missingExcludePatterns,
        lastError: state.lastError,
      }
    },
  })
}

/**
 * Build the native help tool used by dispatcher mode.
 *
 * It returns text rather than a schema-shaped value: the model reads it, and a
 * truncated or JSON-clipped schema would be worse than an abbreviated one.
 *
 * @param {object} options - tool dependencies.
 * @param {object} options.config - resolved plugin config.
 * @param {object} options.bridge - bridge handle exposing catalog/rawTool.
 * @returns {object} DSH tool definition.
 */
function createHelpTool({ config, bridge }) {
  return defineTool({
    name: helpToolName(config.serverName),
    description:
      `List every Resend operation with a one-line summary, or return one operation's full description and JSON schema. ` +
      `Call it before \`${config.serverName}({ operation, args })\` when the argument shape is unclear.`,
    parameters: helpParameterSpec(),
    output: {
      schema: {
        type: 'object',
        properties: { text: { type: 'string' } },
        additionalProperties: false,
      },
      render: (_args, value) => [{ type: 'text', text: value.text }],
    },
    async execute(args) {
      return {
        text: renderHelp({
          operation: args?.operation,
          catalog: bridge.catalog(),
          toolFor: bridge.rawTool,
          serverName: config.serverName,
          maxCatalogBytes: config.maxCatalogBytes,
        }),
      }
    },
  })
}

/**
 * Activate the plugin: resolve credentials lazily, connect, register tools,
 * publish a prompt section, and expose `resend_status`.
 *
 * @param {object} ctx - Cordis plugin context.
 * @param {object} config - validated plugin config.
 * @returns {Promise<void>} settles after the initial connection attempt.
 */
export async function apply(ctx, config) {
  const getApiKey = async () => {
    const ref = credentialRef(config.apiKeyEnv)
    const hit = await ctx.credentials.resolve(ref)
    if (hit === undefined || typeof hit.value !== 'string' || hit.value.trim().length === 0) {
      throw new Error(
        `Resend credential "${config.apiKeyEnv}" is not configured. ` +
          'Add the API key on the Resend settings page (Plugins > Resend) or in the DSH credential store, ' +
          'or point "apiKeyEnv" at another credential reference.',
      )
    }
    return hit.value
  }

  const bridge = createBridge({
    config,
    getApiKey,
    makeToolDefinition: (options) => createMcpToolDefinition(ctx, options),
    registerTool: (definition) => ctx.tools.register(definition),
    logger: ctx.logger,
  })

  ctx.effect(
    () => {
      const dispose = ctx.tools.register(createStatusTool({ ctx, config, snapshot: bridge.snapshot }))
      return dispose
    },
    'dsh-resend-mcp.status',
  )

  // Dispatcher mode adds a native help tool. The preset is live-editable, so
  // the help tool is registered and disposed with it instead of once at apply.
  let disposeHelp
  const syncHelpTool = () => {
    const wanted = config.preset.get() === 'dispatcher'
    if (wanted && disposeHelp === undefined) {
      disposeHelp = ctx.tools.register(createHelpTool({ config, bridge }))
    } else if (!wanted && disposeHelp !== undefined) {
      disposeHelp()
      disposeHelp = undefined
    }
  }
  ctx.effect(
    () => {
      syncHelpTool()
      return () => {
        if (disposeHelp !== undefined) {
          disposeHelp()
          disposeHelp = undefined
        }
      }
    },
    'dsh-resend-mcp.help',
  )

  // One neutral line: this plugin does not tell the model who to be, which
  // address to use, or what to write. Sender, tone and recipients belong to the
  // user and the surrounding session, never to the tool.
  ctx.effect(
    () =>
      ctx.systemPrompt.section({
        name: 'tool:resend',
        order: 150,
        text: `Resend is connected as \`${config.serverName}\`: use these tools to send and manage email.`,
      }),
    'dsh-resend-mcp.prompt',
  )

  ctx.effect(
    () => async () => {
      await bridge.close()
    },
    'dsh-resend-mcp.connection',
  )

  // A live settings-page edit changes the volatile preset in place: apply the
  // new selection on the same connection and keep the help tool in step.
  ctx.on('loader/volatile-update', () => {
    syncHelpTool()
    void bridge.resync().catch((error) => {
      ctx.logger.warn(`tool re-sync after a settings change failed: ${error.message}`)
    })
  })

  await bridge.start()
  ctx.logger.info(
    `dsh-resend-mcp: ready for ${config.url} with preset "${config.preset.get()}" and ${bridge.snapshot().registeredTools.length} tool(s)`,
  )
}
