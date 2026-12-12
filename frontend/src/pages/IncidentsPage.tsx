import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  FileText, Filter, Search, AlertTriangle, ChevronRight,
  Users, Clock, MapPin, Eye, RefreshCw, FlaskConical, ArrowRight
} from 'lucide-react'
import { fetchIncidentsAdmin, updateIncidentStatus } from '@/services/incidentsService'
import { cn, formatTimeAgo, INCIDENT_CATEGORY_LABELS } from '@/lib/utils'
import { INCIDENT_STATUS_ORDER } from '@/lib/constants'
import type { IncidentStatus, IncidentCategory } from '@/types'

const STATUS_STYLES: Record<string, string> = {
  submitted:    'pill-submitted',
  acknowledged: 'pill-acknowledged',
  under_review: 'pill-under_review',
  assigned:     'pill-assigned',
  accepted:     'pill-accepted',
  in_progress:  'pill-in_progress',
  resolved:     'pill-resolved',
  escalated:    'pill-escalated',
  rejected:     'pill-expired',
  cancelled:    'pill-expired',
}

const CATEGORY_ICONS: Record<string, string> = {
  flooding: '🌊',
  waterlogging: '💧',
  road_blockage: '🚧',
  fallen_tree: '🌳',
  medical_emergency: '🚑',
  extreme_heat: '🌡️',
  infrastructure_damage: '⚠️',
  other: '📋',
}

export function IncidentsPage() {
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [search, setSearch] = useState('')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['incidents-admin', statusFilter, categoryFilter],
    queryFn: () => fetchIncidentsAdmin({
      status: statusFilter !== 'all' ? statusFilter : undefined,
      category: categoryFilter !== 'all' ? categoryFilter : undefined,
      limit: 100,
    }),
    refetchInterval: 30000,
  })

  const statusMut = useMutation({
    mutationFn: ({ id, status, note }: { id: string; status: string; note?: string }) =>
      updateIncidentStatus(id, status, note),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['incidents-admin'] }),
  })

  const incidents = (data?.incidents ?? []).filter(inc =>
    !search || inc.referenceCode?.includes(search.toUpperCase()) ||
    inc.landmark?.toLowerCase().includes(search.toLowerCase()) ||
    inc.category?.includes(search.toLowerCase())
  )

  const statusCounts = data?.status_counts ?? {}

  return (
    <div className="p-4 lg:p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyan-400" />
            Incident Management
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Authority dashboard — review, assign and track all reported incidents
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refetch()} className="btn-ghost text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <Link to="/incidents/submit" className="btn-primary text-sm">
            <FileText className="w-4 h-4" /> New Report
          </Link>
        </div>
      </div>

      {/* Assignment workflow notice */}
      <div className="p-4 rounded-xl bg-cyan-400/5 border border-cyan-400/20 text-xs text-[var(--text-secondary)]">
        <p className="font-semibold text-cyan-400 mb-1">Critical workflow rule</p>
        <p>An incident shows as <span className="text-emerald-400 font-semibold">Accepted</span> or <span className="text-emerald-400 font-semibold">In Progress</span> <strong>only after</strong> the assigned responder explicitly accepts the assignment. Assigning a responder moves the incident to <span className="text-orange-400 font-semibold">Assigned</span>, not Accepted.</p>
      </div>

      {/* Status summary cards */}
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-2">
        {INCIDENT_STATUS_ORDER.slice(0, 8).map(s => (
          <button key={s} onClick={() => setStatusFilter(statusFilter === s ? 'all' : s)}
            className={cn('p-2 rounded-lg border text-center transition-all',
              statusFilter === s ? 'border-cyan-400/40 bg-cyan-400/5' : 'card-dark',
              'hover:border-navy-500')}>
            <p className={cn('text-lg font-bold tabular-nums', statusFilter === s ? 'text-cyan-400' : 'text-[var(--text-primary)]')}>
              {statusCounts[s] || 0}
            </p>
            <p className="text-2xs text-[var(--text-muted)] capitalize leading-tight">{s.replace('_', ' ')}</p>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search by reference, landmark, category…"
            className="input-field w-full pl-9 pr-3 py-2.5 text-sm" />
        </div>
        <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}
          className="input-field py-2.5 text-sm">
          <option value="all">All categories</option>
          {Object.entries(INCIDENT_CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      {/* Incident list */}
      {isLoading ? (
        <div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-20 card-dark animate-pulse" />)}</div>
      ) : error ? (
        <div className="card-dark p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400" />
          <div>
            <p className="text-sm font-semibold text-amber-400">Could not load incidents</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">{(error as Error).message}</p>
          </div>
        </div>
      ) : incidents.length === 0 ? (
        <div className="card-dark p-12 text-center">
          <FileText className="w-12 h-12 text-navy-600 mx-auto mb-4" />
          <p className="text-sm text-[var(--text-muted)]">
            {statusFilter !== 'all' || categoryFilter !== 'all' ? 'No incidents match your filters.' : 'No incidents yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {incidents.map(inc => (
            <IncidentRow key={inc.id} incident={inc} onUpdateStatus={(status, note) =>
              statusMut.mutate({ id: inc.id, status, note })
            } />
          ))}
        </div>
      )}
    </div>
  )
}

function IncidentRow({ incident, onUpdateStatus }: {
  incident: any
  onUpdateStatus: (status: string, note?: string) => void
}) {
  const [expanded, setExpanded] = useState(false)

  const ADMIN_ACTIONS: Record<string, { label: string; color: string; next: string }[]> = {
    submitted:    [{ label: 'Acknowledge', color: 'text-blue-400', next: 'acknowledged' }],
    acknowledged: [{ label: 'Begin Review', color: 'text-amber-400', next: 'under_review' }],
    under_review: [{ label: 'Reject', color: 'text-danger-400', next: 'rejected' }],
    assigned:     [],  // responder must accept
    accepted:     [{ label: 'Escalate', color: 'text-danger-400', next: 'escalated' }],
    in_progress:  [{ label: 'Escalate', color: 'text-danger-400', next: 'escalated' }],
    escalated:    [{ label: 'Return to Review', color: 'text-amber-400', next: 'under_review' }],
    rejected:     [],
    resolved:     [],
    cancelled:    [],
  }

  const actions = ADMIN_ACTIONS[incident.status] ?? []
  const ref = incident.reference_code ? `CG-${incident.reference_code}` : incident.id.slice(0, 8)

  return (
    <div className={cn('card-dark border transition-all', expanded ? 'border-cyan-400/25' : 'border-navy-600/30')}>
      <button className="w-full text-left p-4" onClick={() => setExpanded(!expanded)}>
        <div className="flex items-start gap-3">
          <span className="text-lg flex-shrink-0 mt-0.5">{CATEGORY_ICONS[incident.category] ?? '📋'}</span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-xs font-mono text-cyan-400">{ref}</span>
              <span className={cn('text-xs px-2 py-0.5 rounded-full border font-semibold', STATUS_STYLES[incident.status])}>
                {incident.status.replace(/_/g, ' ')}
              </span>
              {incident.isSimulation && (
                <span className="text-2xs text-amber-400 flex items-center gap-1">
                  <FlaskConical className="w-3 h-3" /> SIM
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-[var(--text-primary)] capitalize">
              {INCIDENT_CATEGORY_LABELS[incident.category] ?? incident.category}
              {incident.landmark && <span className="text-[var(--text-muted)] font-normal"> · {incident.landmark}</span>}
            </p>
            <p className="text-xs text-[var(--text-muted)]">{formatTimeAgo(incident.created_at || incident.submittedAt)}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link to={`/incidents/${incident.id}`} onClick={e => e.stopPropagation()}
              className="p-1.5 rounded text-[var(--text-muted)] hover:text-cyan-400 transition-colors">
              <Eye className="w-4 h-4" />
            </Link>
            <ChevronRight className={cn('w-4 h-4 text-[var(--text-muted)] transition-transform', expanded && 'rotate-90')} />
          </div>
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 border-t border-navy-600/30 pt-4 space-y-3">
          {incident.description && (
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{incident.description}</p>
          )}
          <div className="grid grid-cols-2 gap-3 text-xs">
            {incident.coordinates && (
              <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                <MapPin className="w-3.5 h-3.5" />
                {incident.coordinates.lat.toFixed(4)}, {incident.coordinates.lng.toFixed(4)}
              </div>
            )}
            {incident.affected_people_count && (
              <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                <Users className="w-3.5 h-3.5" />
                ~{incident.affected_people_count} people
              </div>
            )}
          </div>

          {/* Quick actions */}
          {actions.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-[var(--text-muted)]">Quick actions:</span>
              {actions.map(a => (
                <button key={a.next} onClick={() => onUpdateStatus(a.next)}
                  className={cn('text-xs px-3 py-1.5 rounded-lg border border-current/20 bg-current/5 font-medium transition-all hover:bg-current/15', a.color)}>
                  {a.label}
                </button>
              ))}
            </div>
          )}

          {incident.status === 'under_review' && (
            <Link to={`/incidents/${incident.id}`}
              className="btn-primary text-xs inline-flex">
              Assign Responder <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}

          {incident.status === 'assigned' && (
            <p className="text-xs text-orange-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Awaiting responder acceptance. Incident will show as accepted only after the responder confirms.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
