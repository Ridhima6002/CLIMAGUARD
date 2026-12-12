import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle, Plus, ChevronRight, Info, FlaskConical,
  CheckCircle2, Clock, XCircle, Bell, Shield, Filter, RefreshCw
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  fetchAllAlertsAdmin, fetchPublishedAlerts,
  createAlert, updateAlertStatus
} from '@/services/alertsService'
import { RiskBadge } from '@/components/ui/RiskBadge'
import { cn, formatTimeAgo, formatTimestamp } from '@/lib/utils'
import { ALERT_SEVERITY_ORDER, MUMBAI_PILOT_LOCALITIES } from '@/lib/constants'
import { useAppStore } from '@/stores/appStore'
import type { Alert, AlertSeverity, AlertStatus } from '@/types'

const SEVERITY_STYLES: Record<AlertSeverity, string> = {
  info:      'pill-info',
  advisory:  'pill-advisory',
  watch:     'pill-watch',
  warning:   'pill-warning',
  emergency: 'pill-emergency',
}

const STATUS_STYLES: Record<AlertStatus, string> = {
  draft:     'pill-draft',
  reviewed:  'pill-reviewed',
  approved:  'pill-approved',
  published: 'pill-published',
  expired:   'pill-expired',
  cancelled: 'pill-cancelled',
}

// Valid next statuses an admin can push to
const NEXT_STATUS_OPTIONS: Record<string, { label: string; value: string; color: string }[]> = {
  draft:    [{ label: 'Mark Reviewed', value: 'reviewed', color: 'text-blue-400' }, { label: 'Cancel', value: 'cancelled', color: 'text-danger-400' }],
  reviewed: [{ label: 'Approve', value: 'approved', color: 'text-cyan-400' }, { label: 'Cancel', value: 'cancelled', color: 'text-danger-400' }],
  approved: [{ label: 'Publish', value: 'published', color: 'text-emerald-400' }, { label: 'Cancel', value: 'cancelled', color: 'text-danger-400' }],
  published:[{ label: 'Mark Expired', value: 'expired', color: 'text-[var(--text-muted)]' }, { label: 'Cancel', value: 'cancelled', color: 'text-danger-400' }],
  expired:  [],
  cancelled:[],
}

// ─── form schema ─────────────────────────────────────────────────────────────
const alertSchema = z.object({
  title:            z.string().min(5).max(500),
  message:          z.string().min(10).max(5000),
  hazard_type:      z.enum(['flood', 'heat', 'storm', 'other']),
  severity:         z.enum(['info', 'advisory', 'watch', 'warning', 'emergency']),
  source:           z.enum(['platform_advisory', 'community_report']),
  // Note: 'official_government' is not offered to prevent misuse
  affected_area_names: z.array(z.string()),
  expires_hours:    z.number().min(1).max(168).optional(),
  is_simulation:    z.boolean(),
})
type AlertFormData = z.infer<typeof alertSchema>

// ─── Component ───────────────────────────────────────────────────────────────
export function AlertsPage() {
  const qc = useQueryClient()
  const { simulation } = useAppStore()
  const [showCreate, setShowCreate] = useState(false)
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null)
  const [filterStatus, setFilterStatus] = useState<string>('all')

  // Admin view — all alerts
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['alerts-admin'],
    queryFn: () => fetchAllAlertsAdmin(),
    refetchInterval: 60000,
  })

  const createMut = useMutation({
    mutationFn: createAlert,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alerts-admin'] })
      setShowCreate(false)
      reset()
    },
  })

  const statusMut = useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: string; note?: string }) =>
      updateAlertStatus(id, status, note),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts-admin'] }),
  })

  const { register, handleSubmit, watch, setValue, reset, formState: { errors } } = useForm<AlertFormData>({
    resolver: zodResolver(alertSchema),
    defaultValues: {
      hazard_type: 'flood',
      severity: 'advisory',
      source: 'platform_advisory',
      affected_area_names: [],
      is_simulation: simulation.isActive,
    },
  })

  const isSimForm = watch('is_simulation')
  const selectedNames = watch('affected_area_names') ?? []

  async function onSubmit(data: AlertFormData) {
    const expiresAt = data.expires_hours
      ? new Date(Date.now() + data.expires_hours * 3600000).toISOString()
      : undefined

    await createMut.mutateAsync({
      title: data.title,
      message: data.message,
      hazard_type: data.hazard_type,
      severity: data.severity,
      source: isSimForm ? 'simulation' : data.source,
      affected_area_ids: selectedNames.map(n => n.toLowerCase().replace(/\s/g, '_')),
      affected_area_names: selectedNames,
      expires_at: expiresAt,
      is_simulation: isSimForm,
    })
  }

  const alerts = (data as any)?.alerts ?? []
  const filtered = filterStatus === 'all'
    ? alerts
    : alerts.filter((a: any) => a.status === filterStatus)

  return (
    <div className="p-4 lg:p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-400" />
            Alert Management
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Draft → Reviewed → Approved → Published lifecycle. Approval required before publishing.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refetch()} className="btn-ghost text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button onClick={() => setShowCreate(!showCreate)} className="btn-primary text-sm">
            <Plus className="w-4 h-4" /> New Alert
          </button>
        </div>
      </div>

      {/* Critical notice */}
      <div className="p-4 rounded-xl bg-amber-400/5 border border-amber-400/20">
        <div className="flex items-start gap-3">
          <Shield className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-[var(--text-secondary)] space-y-1">
            <p className="font-semibold text-amber-400">Platform advisories are NOT official government warnings.</p>
            <p>All published alerts include a source disclaimer. Official government warnings are only issued by IMD or government bodies — this platform relays them, not originates them.</p>
            <p>Simulation alerts are labelled and <strong>never</strong> sent through real notification channels.</p>
          </div>
        </div>
      </div>

      {/* Create form */}
      {showCreate && (
        <div className="card-dark p-5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Create Alert Draft</h2>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Label>Title *</Label>
                <input {...register('title')} placeholder="e.g. Heavy Rainfall Advisory — Mumbai" className={inputCls} />
                {errors.title && <Err msg={errors.title.message} />}
              </div>
              <div className="md:col-span-2">
                <Label>Message *</Label>
                <textarea {...register('message')} rows={4} placeholder="Describe the advisory, affected conditions and recommended actions." className={cn(inputCls, 'resize-none')} />
                {errors.message && <Err msg={errors.message.message} />}
              </div>
              <div>
                <Label>Hazard Type</Label>
                <select {...register('hazard_type')} className={inputCls}>
                  <option value="flood">Flood</option>
                  <option value="heat">Heat</option>
                  <option value="storm">Storm</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <Label>Severity</Label>
                <select {...register('severity')} className={inputCls}>
                  <option value="info">Info</option>
                  <option value="advisory">Advisory</option>
                  <option value="watch">Watch</option>
                  <option value="warning">Warning</option>
                  <option value="emergency">Emergency</option>
                </select>
              </div>
              <div>
                <Label>Source</Label>
                <select {...register('source')} className={inputCls} disabled={isSimForm}>
                  <option value="platform_advisory">Platform Advisory</option>
                  <option value="community_report">Based on Community Reports</option>
                </select>
                <p className="text-2xs text-[var(--text-muted)] mt-1">
                  Official government source is not selectable here — relay official warnings only.
                </p>
              </div>
              <div>
                <Label>Expires in (hours, optional)</Label>
                <input type="number" {...register('expires_hours', { valueAsNumber: true })} min={1} max={168} placeholder="e.g. 24" className={inputCls} />
              </div>
            </div>

            {/* Affected areas */}
            <div>
              <Label>Affected Areas</Label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {MUMBAI_PILOT_LOCALITIES.map(loc => {
                  const selected = selectedNames.includes(loc.name)
                  return (
                    <label key={loc.id} className={cn(
                      'p-2 rounded-lg border cursor-pointer text-xs text-center transition-all',
                      selected ? 'border-amber-400/50 bg-amber-400/5 text-amber-400' : 'border-navy-600/40 bg-navy-900/40 text-[var(--text-secondary)]'
                    )}>
                      <input type="checkbox" className="sr-only" onChange={e => {
                        const cur = watch('affected_area_names') ?? []
                        setValue('affected_area_names', e.target.checked ? [...cur, loc.name] : cur.filter(n => n !== loc.name))
                      }} />
                      {loc.name}
                    </label>
                  )
                })}
              </div>
            </div>

            {/* Simulation flag */}
            {simulation.isActive && (
              <div className="p-3 rounded-lg bg-amber-400/10 border border-amber-400/30 flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-amber-400" />
                <span className="text-xs text-amber-400">Simulation is active — this alert will be automatically marked as SIMULATION and isolated from real notifications.</span>
              </div>
            )}

            <div className="flex gap-2">
              <button type="submit" disabled={createMut.isPending} className="btn-primary text-sm">
                {createMut.isPending ? 'Creating…' : 'Create Draft'}
              </button>
              <button type="button" onClick={() => setShowCreate(false)} className="btn-ghost text-sm">Cancel</button>
            </div>
            {createMut.error && <Err msg={(createMut.error as Error).message} />}
          </form>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <Filter className="w-4 h-4 text-[var(--text-muted)]" />
        {['all', 'draft', 'reviewed', 'approved', 'published', 'expired', 'cancelled'].map(s => (
          <button key={s} onClick={() => setFilterStatus(s)}
            className={cn('text-xs px-3 py-1.5 rounded-full border transition-all capitalize',
              filterStatus === s ? 'border-cyan-400/50 bg-cyan-400/5 text-cyan-400' : 'border-navy-600/40 text-[var(--text-secondary)] hover:border-navy-500'
            )}>
            {s}
          </button>
        ))}
      </div>

      {/* Alert list */}
      {isLoading ? (
        <div className="space-y-3">{[...Array(4)].map((_, i) => <div key={i} className="h-20 card-dark animate-pulse" />)}</div>
      ) : error ? (
        <ErrorState message={(error as Error).message} note="Check that the backend is running and you are authenticated as admin." />
      ) : filtered.length === 0 ? (
        <EmptyState message={filterStatus === 'all' ? 'No alerts yet. Create a draft to begin.' : `No ${filterStatus} alerts.`} />
      ) : (
        <div className="space-y-3">
          {filtered.map((alert: any) => (
            <AlertCard
              key={alert.id}
              alert={alert}
              isSelected={selectedAlert?.id === alert.id}
              onSelect={() => setSelectedAlert(selectedAlert?.id === alert.id ? null : alert)}
              onStatusChange={(newStatus) => statusMut.mutate({ id: alert.id, status: newStatus })}
              isUpdating={statusMut.isPending}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Alert Card ─────────────────────────────────────────────────────────────
function AlertCard({
  alert, isSelected, onSelect, onStatusChange, isUpdating,
}: {
  alert: Alert
  isSelected: boolean
  onSelect: () => void
  onStatusChange: (s: string) => void
  isUpdating: boolean
}) {
  const nextOptions = NEXT_STATUS_OPTIONS[alert.status] ?? []

  return (
    <div className={cn('card-dark border transition-all', isSelected ? 'border-cyan-400/30' : 'border-navy-600/30')}>
      <button className="w-full text-left p-4" onClick={onSelect}>
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              {alert.isSimulation && (
                <span className="text-2xs font-bold text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <FlaskConical className="w-2.5 h-2.5" /> SIM
                </span>
              )}
              <span className={cn('text-xs px-2 py-0.5 rounded-full border font-semibold capitalize', STATUS_STYLES[alert.status])}>
                {alert.status}
              </span>
              <span className={cn('text-xs px-2 py-0.5 rounded-full border font-semibold capitalize', SEVERITY_STYLES[alert.severity])}>
                {alert.severity}
              </span>
              <span className="text-xs text-[var(--text-muted)] capitalize">{alert.hazardType} · {alert.source.replace(/_/g, ' ')}</span>
            </div>
            <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{alert.title}</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">{formatTimeAgo(alert.issuedAt || (alert as any).created_at)}</p>
          </div>
          <ChevronRight className={cn('w-4 h-4 text-[var(--text-muted)] flex-shrink-0 transition-transform', isSelected && 'rotate-90')} />
        </div>
      </button>

      {isSelected && (
        <div className="px-4 pb-4 border-t border-navy-600/30 pt-4 space-y-3">
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{alert.message}</p>

          {alert.affectedAreaNames?.length > 0 && (
            <div>
              <p className="text-xs text-[var(--text-muted)] mb-1">Affected areas</p>
              <div className="flex flex-wrap gap-1">
                {alert.affectedAreaNames.map(name => (
                  <span key={name} className="text-xs bg-navy-700/60 border border-navy-600/30 px-2 py-0.5 rounded">{name}</span>
                ))}
              </div>
            </div>
          )}

          <div className="p-2.5 rounded-lg bg-navy-900/60 border border-navy-600/20 text-xs text-[var(--text-muted)] italic">
            {alert.sourceDisclaimer}
          </div>

          {/* Status actions */}
          {nextOptions.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span className="text-xs text-[var(--text-muted)]">Actions:</span>
              {nextOptions.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => onStatusChange(opt.value)}
                  disabled={isUpdating}
                  className={cn('text-xs px-3 py-1.5 rounded-lg border border-current/20 bg-current/5 font-medium transition-all hover:bg-current/10', opt.color)}
                >
                  {opt.label}
                </button>
              ))}
              {alert.status === 'approved' && (
                <p className="text-2xs text-cyan-400 ml-1">
                  ✓ Approved — ready to publish
                </p>
              )}
            </div>
          )}

          {alert.status === 'draft' && (
            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              Alerts must pass through Reviewed → Approved before they can be published.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
const inputCls = 'input-field'
function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">{children}</label>
}
function Err({ msg }: { msg?: string }) {
  return msg ? <p className="text-xs text-danger-400 mt-1">{msg}</p> : null
}
function ErrorState({ message, note }: { message: string; note?: string }) {
  return (
    <div className="card-dark p-5 flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-semibold text-amber-400">Could not load alerts</p>
        <p className="text-xs text-[var(--text-secondary)] mt-1">{message}</p>
        {note && <p className="text-xs text-[var(--text-muted)] mt-1">{note}</p>}
      </div>
    </div>
  )
}
function EmptyState({ message }: { message: string }) {
  return (
    <div className="card-dark p-10 text-center">
      <Bell className="w-10 h-10 text-navy-600 mx-auto mb-3" />
      <p className="text-sm text-[var(--text-muted)]">{message}</p>
    </div>
  )
}
