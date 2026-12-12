/**
 * Telegram Integration Status Panel
 * Shown in Settings page and Admin Dashboard.
 * Never displays the bot token.
 */
import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { apiClient } from '@/services/apiClient'
import {
  MessageSquare, CheckCircle2, XCircle, AlertTriangle,
  RefreshCw, Send, Info, ExternalLink, Zap
} from 'lucide-react'
import { cn, formatTimeAgo } from '@/lib/utils'

interface BotStatus {
  configured: boolean
  connected?: boolean
  bot_name?: string
  bot_username?: string
  /** true/false as reported by Telegram getWebhookInfo; null = could not verify */
  webhook_configured?: boolean | null
  webhook_status_source?: 'telegram' | 'unavailable'
  webhook_host?: string | null
  webhook_pending_updates?: number | null
  webhook_last_error?: string | null
  can_receive_messages?: boolean
  /** TELEGRAM_MODE setting, and what is actually delivering messages right now */
  mode_configured?: 'auto' | 'polling' | 'webhook'
  active_mode?: 'polling' | 'webhook' | 'none'
  delivery_state?: 'stopped' | 'starting' | 'polling' | 'webhook' | 'conflict' | 'error' | 'disabled'
  polling_running?: boolean
  conflict?: string | null
  last_successful_update?: string | null
  last_successful_poll?: string | null
  last_error?: string | null
  last_error_at?: string | null
  last_update?: string
  messages_processed?: number
  started_at?: string
  message?: string
}

async function fetchTelegramStatus(): Promise<BotStatus> {
  const { data } = await apiClient.get('/telegram/status')
  return data
}

export function TelegramStatusPanel() {
  const [testChatId, setTestChatId] = useState('')
  const [testResult, setTestResult] = useState<string | null>(null)
  const [webhookUrl, setWebhookUrl] = useState('')
  const [webhookResult, setWebhookResult] = useState<string | null>(null)

  const { data: status, isLoading, error, refetch } = useQuery({
    queryKey: ['telegram-status'],
    queryFn: fetchTelegramStatus,
    refetchInterval: 60000,
    retry: 1,
  })

  const testMut = useMutation({
    mutationFn: async (chatId: string) => {
      const { data } = await apiClient.post('/telegram/test-message', {
        chat_id: parseInt(chatId),
        message: '✅ CLIMAGUARD Telegram integration test — working correctly.',
      })
      return data
    },
    onSuccess: () => setTestResult('✅ Test message sent successfully.'),
    onError: (e: Error) => setTestResult(`❌ Failed: ${e.message}`),
  })

  const webhookMut = useMutation({
    mutationFn: async (url: string) => {
      const { data } = await apiClient.post('/telegram/set-webhook', { webhook_url: url })
      return data
    },
    onSuccess: (data) => setWebhookResult(data.description || '✅ Webhook configured.'),
    onError: (e: Error) => setWebhookResult(`❌ Failed: ${e.message}`),
  })

  if (isLoading) {
    return (
      <div className="card-dark p-5 space-y-3 animate-pulse">
        <div className="skeleton h-5 w-48 rounded" />
        <div className="skeleton h-16 rounded-xl" />
      </div>
    )
  }

  // If not authenticated as admin, the API returns 403 — show a note
  if (error) {
    return (
      <div className="card-dark p-5">
        <div className="flex items-start gap-3">
          <Info className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-white/40">Telegram status requires admin login.</p>
        </div>
      </div>
    )
  }

  const isConnected = status?.configured && status?.connected
  const statusColor = isConnected ? '#32D6A0' : status?.configured ? '#FFB547' : 'rgba(255,255,255,0.3)'
  const statusLabel = isConnected ? 'Connected' : status?.configured ? 'Configured (checking…)' : 'Not configured'

  return (
    <div className="space-y-4">
      {/* Status card */}
      <div className="card-dark p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-semibold text-white/80">Telegram Bot</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold rounded-full px-2.5 py-0.5"
              style={{ color: statusColor, background: `${statusColor}15`, border: `1px solid ${statusColor}30` }}>
              {statusLabel}
            </span>
            <button onClick={() => refetch()} className="btn-icon w-7 h-7">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {!status?.configured ? (
          <div className="p-3 rounded-xl space-y-2"
            style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.15)' }}>
            <p className="text-xs text-amber-400 font-semibold">Bot not configured</p>
            <p className="text-xs text-white/35">
              Set <code className="text-cyan-400 bg-navy-900/60 px-1 rounded">TELEGRAM_BOT_TOKEN</code> in{' '}
              <code className="text-cyan-400 bg-navy-900/60 px-1 rounded">backend/.env</code> to enable the Telegram bot.
            </p>
            <p className="text-xs text-white/25">
              1. Create a bot via <strong>@BotFather</strong> on Telegram<br />
              2. Copy the token into your .env file<br />
              3. Restart the backend
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Bot info */}
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Bot',          status.connected ? `Connected${status.bot_username ? ` (${status.bot_username})` : ''}` : 'Not connected'],
                ['Mode',         `${status.active_mode ?? 'none'}${status.mode_configured ? ` (setting: ${status.mode_configured})` : ''}`],
                ['Polling',      status.polling_running ? 'Running' : `Stopped${status.delivery_state && status.delivery_state !== 'stopped' ? ` (${status.delivery_state})` : ''}`],
                ['Webhook',     status.webhook_configured === true
                                  ? `Configured${status.webhook_host ? ` (${status.webhook_host})` : ''}`
                                  : status.webhook_configured === false
                                    ? 'Not configured'
                                    : 'Unknown (could not query Telegram)'],
                ['Messages',     String(status.messages_processed ?? 0)],
                ['Last successful update', status.last_successful_update ? formatTimeAgo(status.last_successful_update) : 'None yet'],
              ].map(([label, value]) => (
                <div key={label} className="p-2.5 rounded-xl"
                  style={{ background: 'rgba(53,198,232,0.04)', border: '1px solid rgba(53,198,232,0.08)' }}>
                  <p className="text-2xs text-white/30">{label}</p>
                  <p className="text-xs font-semibold text-white/70 mt-0.5">{value}</p>
                </div>
              ))}
            </div>

            {status.can_receive_messages === false && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl"
                style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.15)' }}>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                <p className="text-2xs text-amber-400/80">
                  The bot is not receiving messages right now: no webhook is registered and polling is not running
                  {status.delivery_state ? ` (state: ${status.delivery_state})` : ''}.
                  In local development, restart the backend with <code>TELEGRAM_MODE=auto</code> or <code>polling</code>.
                </p>
              </div>
            )}

            {status.conflict && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl"
                style={{ background: 'rgba(255,107,107,0.05)', border: '1px solid rgba(255,107,107,0.2)' }}>
                <XCircle className="w-3.5 h-3.5 text-danger-400 flex-shrink-0 mt-0.5" />
                <p className="text-2xs text-danger-400">Delivery conflict: {status.conflict}</p>
              </div>
            )}

            {status.last_error && (
              <p className="text-2xs text-amber-400/80 break-words">
                Last error{status.last_error_at ? ` (${formatTimeAgo(status.last_error_at)})` : ''}: {status.last_error}
              </p>
            )}

            {status.webhook_last_error && (
              <p className="text-2xs text-danger-400 break-words">Last webhook delivery error (from Telegram): {status.webhook_last_error}</p>
            )}

            {status.last_update && (
              <p className="text-2xs text-white/25">Last message: {formatTimeAgo(status.last_update)}</p>
            )}

            {/* Security note — token never shown */}
            <div className="flex items-start gap-2 p-2.5 rounded-xl"
              style={{ background: 'rgba(50,214,160,0.04)', border: '1px solid rgba(50,214,160,0.1)' }}>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
              <p className="text-2xs text-emerald-400/70">
                Bot token is stored securely in backend environment variables only. It is never returned in API responses or displayed in the UI.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Webhook configuration */}
      {status?.configured && (
        <div className="card-dark p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30 mb-3">Webhook Configuration</p>
          <p className="text-xs text-white/35 mb-3">
            Production delivery: register a public HTTPS URL that reaches this backend's
            /api/v1/telegram/webhook endpoint. Registering a webhook stops local polling; Telegram never
            runs both. Local development does not need this: with TELEGRAM_MODE=auto the backend polls
            Telegram automatically whenever no webhook is registered.
          </p>
          <div className="flex gap-2">
            <input value={webhookUrl} onChange={e => setWebhookUrl(e.target.value)}
              placeholder="https://yourdomain.com/api/v1/telegram/webhook"
              className="input-field flex-1 text-xs" />
            <button
              onClick={() => webhookMut.mutate(webhookUrl)}
              disabled={!webhookUrl.startsWith('https://') || webhookMut.isPending}
              className="btn-secondary text-xs disabled:opacity-40">
              {webhookMut.isPending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              Set
            </button>
          </div>
          {webhookResult && (
            <p className={cn('text-xs mt-2', webhookResult.startsWith('✅') ? 'text-emerald-400' : 'text-danger-400')}>
              {webhookResult}
            </p>
          )}
        </div>
      )}

      {/* Test message */}
      {status?.configured && (
        <div className="card-dark p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30 mb-3">Integration Test</p>
          <p className="text-xs text-white/35 mb-3">
            Send a test message to verify the bot is working. Enter your Telegram chat ID
            (find it via <code className="text-cyan-400">@userinfobot</code>).
          </p>
          <div className="flex gap-2">
            <input value={testChatId} onChange={e => setTestChatId(e.target.value)}
              placeholder="Your Telegram Chat ID (e.g. 123456789)"
              className="input-field flex-1 text-xs" type="number" />
            <button
              onClick={() => testMut.mutate(testChatId)}
              disabled={!testChatId || testMut.isPending}
              className="btn-primary text-xs disabled:opacity-40">
              {testMut.isPending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send
            </button>
          </div>
          {testResult && (
            <p className={cn('text-xs mt-2', testResult.startsWith('✅') ? 'text-emerald-400' : 'text-danger-400')}>
              {testResult}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
