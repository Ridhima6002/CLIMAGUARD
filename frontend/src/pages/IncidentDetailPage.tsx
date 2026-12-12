import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  ArrowLeft, MapPin, Users, Clock, FileText, AlertTriangle,
  CheckCircle2, ChevronRight, Info, Shield, User, FlaskConical
} from 'lucide-react'
import { fetchIncidentAdmin, updateIncidentStatus, assignResponder } from '@/services/incidentsService'
import { cn, formatTimestamp, formatTimeAgo, INCIDENT_CATEGORY_LABELS } from '@/lib/utils'

const STATUS_STEPS = ['submitted', 'acknowledged', 'under_review', 'assigned', 'accepted', 'in_progress', 'resolved']

const STATUS_COLORS: Record<string, string> = {
  submitted: '#35C6E8', acknowledged: '#818CF8', under_review: '#FFB547',
  assigned: '#FF8A00', accepted: '#32D6A0', in_progress: '#32D6A0',
  resolved: 'rgba(255,255,255,0.3)', escalated: '#FF5364',
  rejected: 'rgba(255,255,255,0.2)', cancelled: 'rgba(255,255,255,0.2)',
}

export function IncidentDetailPage() {
  const { id } = useParams<{ id: string }>()
  const qc = useQueryClient()
  const [assignResponderId, setAssignResponderId] = useState('')
  const [assignNote, setAssignNote] = useState('')

  const { data: incident, isLoading, error } = useQuery({
    queryKey: ['incident-detail', id],
    queryFn: () => fetchIncidentAdmin(id!),
    enabled: !!id,
  })

  const statusMut = useMutation({
    mutationFn: ({ newStatus, note }: { newStatus: string; note?: string }) =>
      updateIncidentStatus(id!, newStatus, note),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['incident-detail', id] }),
  })

  const assignMut = useMutation({
    mutationFn: () => assignResponder(id!, assignResponderId.trim(), assignNote || undefined),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['incident-detail', id] }); setAssignResponderId(''); setAssignNote('') },
  })

  if (isLoading) return (
    <div className="p-6 space-y-4">
      <div className="skeleton h-8 w-32 rounded-lg" />
      {[...Array(3)].map((_, i) => <div key={i} className="skeleton h-32 rounded-xl" />)}
    </div>
  )

  if (error || !incident) return (
    <div className="p-6">
      <Link to="/incidents" className="flex items-center gap-2 text-sm text-white/30 hover:text-cyan-400 mb-6 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back
      </Link>
      <div className="card-dark p-8 max-w-md">
        <AlertTriangle className="w-10 h-10 text-amber-400 mb-4" />
        <p className="text-lg font-bold text-white/80">Incident not found</p>
        {error && <p className="text-sm text-white/35 mt-2">{(error as Error).message}</p>}
      </div>
    </div>
  )

  const inc = incident as any
  const ref = inc.reference_code ? `CG-${inc.reference_code}` : inc.id?.slice(0, 8)
  const currentStepIndex = STATUS_STEPS.indexOf(inc.status)
  const statusColor = STATUS_COLORS[inc.status] ?? 'rgba(255,255,255,0.3)'
  const auditEntries = inc.audit_log ?? []
  const assignments = inc.assignments ?? []

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-4xl">
      {/* Back + header */}
      <div>
        <Link to="/incidents" className="flex items-center gap-2 text-sm text-white/30 hover:text-cyan-400 mb-4 transition-colors">
          <ArrowLeft className="w-4 h-4" /> All Incidents
        </Link>
        <div className="flex items-start gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="font-mono text-sm text-cyan-400">{ref}</span>
              <span className="text-xs rounded-full px-2.5 py-0.5 font-semibold"
                style={{ color: statusColor, background: `${statusColor}18`, border: `1px solid ${statusColor}40` }}>
                {inc.status.replace(/_/g, ' ')}
              </span>
              {inc.isSimulation && (
                <span className="text-xs text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2.5 py-0.5 rounded-full flex items-center gap-1 font-bold">
                  <FlaskConical className="w-3.5 h-3.5" /> SIMULATION
                </span>
              )}
            </div>
            <h1 className="text-xl font-black text-white/90">
              {INCIDENT_CATEGORY_LABELS[inc.category] ?? inc.category}
              {inc.landmark && <span className="text-white/35 font-normal text-base"> · {inc.landmark}</span>}
            </h1>
            <p className="text-xs text-white/30 mt-1">Submitted {formatTimeAgo(inc.created_at || inc.submittedAt)}</p>
          </div>
        </div>
      </div>

      {/* Progress tracker */}
      <div className="card-dark p-4">
        <p className="text-xs uppercase tracking-widest text-white/25 mb-4">Incident Progress</p>
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {STATUS_STEPS.map((step, i) => {
            const done = i < currentStepIndex
            const active = i === currentStepIndex
            const sc = STATUS_COLORS[step] ?? 'rgba(255,255,255,0.2)'
            return (
              <div key={step} className="flex items-center gap-1 flex-shrink-0">
                <div className={cn('flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all')}
                  style={active ? { color: sc, background: `${sc}15`, border: `1px solid ${sc}35` }
                    : done ? { color: '#32D6A0', background: 'rgba(50,214,160,0.08)' }
                    : { color: 'rgba(255,255,255,0.2)' }}>
                  {done && <CheckCircle2 className="w-3 h-3" />}
                  {step.replace(/_/g, ' ')}
                </div>
                {i < STATUS_STEPS.length - 1 && (
                  <ChevronRight className="w-3 h-3 text-white/15 flex-shrink-0" />
                )}
              </div>
            )
          })}
        </div>
        {inc.status === 'assigned' && (
          <p className="text-xs text-orange-400 mt-3 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            Waiting for responder to explicitly accept. Not yet actively attended.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Details */}
        <div className="card-dark p-5 space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-white/30">Incident Details</h2>
          <p className="text-sm text-white/60 leading-relaxed">{inc.description}</p>
          <div className="space-y-2 text-xs">
            {inc.coordinates && (
              <div className="flex items-center gap-2 text-white/40">
                <MapPin className="w-3.5 h-3.5" />{inc.coordinates.lat.toFixed(5)}, {inc.coordinates.lng.toFixed(5)}
              </div>
            )}
            {inc.affected_people_count && (
              <div className="flex items-center gap-2 text-white/40">
                <Users className="w-3.5 h-3.5" />~{inc.affected_people_count} people affected
              </div>
            )}
            <div className="flex items-center gap-2 text-white/40">
              <Clock className="w-3.5 h-3.5" />Submitted: {formatTimestamp(inc.created_at || inc.submittedAt || new Date().toISOString())}
            </div>
            {inc.resolved_at && (
              <div className="flex items-center gap-2 text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />Resolved: {formatTimestamp(inc.resolved_at)}
              </div>
            )}
          </div>
        </div>

        {/* Assignment */}
        <div className="card-dark p-5 space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-white/30 flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-cyan-400" /> Responder Assignments
          </h2>
          {assignments.length === 0 ? (
            <p className="text-xs text-white/25">No responders assigned yet.</p>
          ) : (
            <div className="space-y-2">
              {assignments.map((a: any) => (
                <div key={a.id} className="p-3 rounded-xl text-xs"
                  style={{ background: 'rgba(53,198,232,0.04)', border: '1px solid rgba(53,198,232,0.08)' }}>
                  <div className="flex items-center gap-2 mb-1">
                    <User className="w-3.5 h-3.5 text-white/25" />
                    <span className="text-white/50">{a.responder_id.slice(0, 8)}…</span>
                    <span className="ml-auto font-semibold capitalize"
                      style={{ color: STATUS_COLORS[a.status] ?? 'rgba(255,255,255,0.4)' }}>{a.status}</span>
                  </div>
                  <p className="text-white/25">Assigned {formatTimeAgo(a.assigned_at)}</p>
                  {a.accepted_at && <p className="text-emerald-400">Accepted {formatTimeAgo(a.accepted_at)}</p>}
                </div>
              ))}
            </div>
          )}

          {/* Assign form */}
          {['under_review', 'acknowledged', 'submitted'].includes(inc.status) && (
            <div className="pt-3 space-y-2" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
              <p className="text-xs font-semibold text-white/40">Assign Responder</p>
              <input value={assignResponderId} onChange={e => setAssignResponderId(e.target.value)}
                placeholder="Responder user ID" className="input-field" />
              <input value={assignNote} onChange={e => setAssignNote(e.target.value)}
                placeholder="Assignment note (optional)" className="input-field" />
              <button onClick={() => assignMut.mutate()} disabled={!assignResponderId.trim() || assignMut.isPending}
                className="btn-primary text-xs disabled:opacity-50">
                {assignMut.isPending ? 'Assigning…' : 'Assign (Pending Acceptance)'}
              </button>
              {assignMut.error && <p className="text-xs text-danger-400">{(assignMut.error as Error).message}</p>}
              <p className="text-2xs text-white/20">Incident will only show as accepted after the responder confirms.</p>
            </div>
          )}
        </div>
      </div>

      {/* Audit log */}
      {auditEntries.length > 0 && (
        <div className="card-dark p-5">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-white/30 mb-4">Audit History</h2>
          <div className="space-y-3">
            {auditEntries.map((entry: any, i: number) => (
              <div key={i} className="flex gap-3">
                <div className="relative flex-shrink-0 mt-1">
                  <div className="w-px h-full bg-white/8 absolute left-1.5 top-3" />
                  <div className="w-3 h-3 rounded-full border border-cyan-400/30 bg-navy-900" />
                </div>
                <div className="pb-3 flex-1">
                  <p className="text-xs font-medium text-white/70">{entry.action}</p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <span className="text-2xs text-white/25 capitalize">{entry.actor_role}</span>
                    {entry.from_status && entry.to_status && (
                      <span className="text-2xs text-white/20">{entry.from_status} → {entry.to_status}</span>
                    )}
                    <span className="text-2xs text-white/20 ml-auto">{formatTimeAgo(entry.timestamp)}</span>
                  </div>
                  {entry.note && <p className="text-xs text-white/35 mt-1">{entry.note}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
