import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Shield, CheckCircle2, XCircle, Clock, ArrowRight,
  MapPin, AlertTriangle, FileText, Info, RefreshCw, ChevronDown
} from 'lucide-react'
import { fetchMyAssignments, acceptAssignment, declineAssignment, updateAssignmentProgress } from '@/services/respondersService'
import { cn, formatTimeAgo, INCIDENT_CATEGORY_LABELS } from '@/lib/utils'
import type { AssignmentStatus } from '@/types'

const STATUS_CONFIG: Record<AssignmentStatus, { label: string; color: string; bg: string; border: string }> = {
  pending:    { label: 'Pending',     color: '#FF8A00', bg: 'rgba(255,138,0,0.1)',   border: 'rgba(255,138,0,0.25)' },
  accepted:   { label: 'Accepted',    color: '#32D6A0', bg: 'rgba(50,214,160,0.1)',  border: 'rgba(50,214,160,0.25)' },
  declined:   { label: 'Declined',    color: '#FF5364', bg: 'rgba(255,83,100,0.1)',  border: 'rgba(255,83,100,0.25)' },
  in_progress:{ label: 'In Progress', color: '#32D6A0', bg: 'rgba(50,214,160,0.1)',  border: 'rgba(50,214,160,0.25)' },
  completed:  { label: 'Completed',   color: 'rgba(255,255,255,0.3)', bg: 'rgba(255,255,255,0.05)', border: 'rgba(255,255,255,0.1)' },
  cancelled:  { label: 'Cancelled',   color: 'rgba(255,255,255,0.3)', bg: 'rgba(255,255,255,0.05)', border: 'rgba(255,255,255,0.1)' },
}

export function RespondersPage() {
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('all')
  const [progressNote, setProgressNote] = useState<Record<string, string>>({})
  const [declineTarget, setDeclineTarget] = useState<string | null>(null)
  const [declineReason, setDeclineReason] = useState('')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-assignments', statusFilter],
    queryFn: () => fetchMyAssignments(statusFilter !== 'all' ? statusFilter : undefined),
    refetchInterval: 30000,
  })

  const acceptMut = useMutation({
    mutationFn: (id: string) => acceptAssignment(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-assignments'] }),
  })

  const declineMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => declineAssignment(id, reason),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['my-assignments'] }); setDeclineTarget(null); setDeclineReason('') },
  })

  const progressMut = useMutation({
    mutationFn: ({ id, note, newStatus }: { id: string; note: string; newStatus?: 'in_progress' | 'completed' }) =>
      updateAssignmentProgress(id, note, newStatus),
    onSuccess: (_, v) => { qc.invalidateQueries({ queryKey: ['my-assignments'] }); setProgressNote(p => { const n = { ...p }; delete n[v.id]; return n }) },
  })

  const assignments = data?.assignments ?? []
  const pendingCount = data?.pending_acceptance ?? 0

  return (
    <div className="p-4 lg:p-6 space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="section-eyebrow text-2xs mb-1">Responder Portal</p>
          <h1 className="text-xl font-black text-white/90 flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-400" /> My Assignments
          </h1>
          <p className="text-sm text-white/35 mt-0.5">Accept, update and complete your assigned incidents</p>
        </div>
        <button onClick={() => refetch()} className="btn-icon"><RefreshCw className="w-4 h-4" /></button>
      </div>

      {/* Critical rule */}
      <div className="flex items-start gap-3 p-4 rounded-xl"
        style={{ background: 'rgba(53,198,232,0.05)', border: '1px solid rgba(53,198,232,0.12)' }}>
        <Info className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-white/50">
          <span className="text-cyan-400 font-semibold">Your acceptance matters.</span>{' '}
          An incident is not shown as actively attended until you explicitly accept it. Please accept or decline promptly.
        </p>
      </div>

      {/* Pending banner */}
      {pendingCount > 0 && (
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}
          className="flex items-center gap-3 p-4 rounded-xl"
          style={{ background: 'rgba(255,138,0,0.08)', border: '1px solid rgba(255,138,0,0.25)' }}>
          <Clock className="w-5 h-5 text-orange-400 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-orange-400">
              {pendingCount} assignment{pendingCount > 1 ? 's' : ''} awaiting your acceptance
            </p>
            <p className="text-xs text-white/40">Accept or decline to update incident status.</p>
          </div>
        </motion.div>
      )}

      {/* Filter */}
      <div className="flex gap-2 flex-wrap">
        {['all', 'pending', 'accepted', 'in_progress', 'completed', 'declined'].map(s => {
          const cfg = STATUS_CONFIG[s as AssignmentStatus]
          return (
            <button key={s} onClick={() => setStatusFilter(s)}
              className="text-xs px-3 py-1.5 rounded-full border transition-all capitalize"
              style={statusFilter === s && cfg
                ? { color: cfg.color, background: cfg.bg, borderColor: cfg.border }
                : { color: 'rgba(255,255,255,0.3)', borderColor: 'rgba(255,255,255,0.08)' }}>
              {s.replace('_', ' ')}
            </button>
          )
        })}
      </div>

      {/* Assignment list */}
      {isLoading ? (
        <div className="space-y-3">{[...Array(3)].map((_, i) => <div key={i} className="skeleton h-32 rounded-xl" />)}</div>
      ) : error ? (
        <div className="card-dark p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400" />
          <div>
            <p className="text-sm font-semibold text-amber-400">Could not load assignments</p>
            <p className="text-xs text-white/35 mt-1">{(error as Error).message}</p>
            <p className="text-xs text-white/25 mt-0.5">Make sure you are logged in as a responder.</p>
          </div>
        </div>
      ) : assignments.length === 0 ? (
        <div className="card-dark p-12 text-center">
          <Shield className="w-10 h-10 text-white/10 mx-auto mb-3" />
          <p className="text-sm text-white/30">No assignments{statusFilter !== 'all' ? ` with status "${statusFilter.replace('_',' ')}"` : ''}.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {assignments.map((a: any) => (
            <AssignmentCard
              key={a.id} assignment={a}
              isAccepting={acceptMut.isPending && (acceptMut.variables as string) === a.id}
              isUpdating={progressMut.isPending}
              progressNote={progressNote[a.id] ?? ''}
              onProgressChange={(v: string) => setProgressNote(p => ({ ...p, [a.id]: v }))}
              onAccept={() => acceptMut.mutate(a.id)}
              onDecline={() => setDeclineTarget(a.id)}
              onProgress={(s?: "in_progress" | "completed") => progressMut.mutate({ id: a.id, note: progressNote[a.id] ?? 'Progress update', newStatus: s })}
            />
          ))}
        </div>
      )}

      {/* Decline modal */}
      <AnimatePresence>
        {declineTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)' }}
            onClick={() => setDeclineTarget(null)}>
            <motion.div initial={{ scale: 0.95, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
              className="card-elevated p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
              <h3 className="text-sm font-bold text-white/90 mb-2">Decline Assignment</h3>
              <p className="text-xs text-white/40 mb-4">The incident will return to review for reassignment.</p>
              <textarea value={declineReason} onChange={e => setDeclineReason(e.target.value)}
                rows={3} placeholder="Reason (optional)"
                className="input-field resize-none mb-4" />
              <div className="flex gap-2">
                <button onClick={() => declineMut.mutate({ id: declineTarget, reason: declineReason || undefined })}
                  disabled={declineMut.isPending} className="btn-danger flex-1 justify-center">
                  {declineMut.isPending ? 'Declining…' : 'Decline Assignment'}
                </button>
                <button onClick={() => setDeclineTarget(null)} className="btn-ghost">Cancel</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function AssignmentCard({ assignment, isAccepting, isUpdating, progressNote, onProgressChange, onAccept, onDecline, onProgress }: any) {
  const inc = assignment.incident
  const cfg = STATUS_CONFIG[assignment.status as AssignmentStatus] ?? STATUS_CONFIG.pending
  const [showProgress, setShowProgress] = useState(false)

  return (
    <div className="rounded-xl overflow-hidden" style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(255,255,255,0.07)', backdropFilter: 'blur(12px)' }}>
      <div className="p-4 space-y-3">
        {/* Top */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            {inc && (
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono text-cyan-400">CG-{inc.reference_code}</span>
                <span className="text-xs capitalize text-white/40">{INCIDENT_CATEGORY_LABELS[inc.category] ?? inc.category}</span>
              </div>
            )}
            <p className="text-sm font-semibold text-white/80">{inc?.title ?? `Assignment ${assignment.id.slice(0, 8)}`}</p>
            {inc?.landmark && (
              <p className="text-xs text-white/35 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5" />{inc.landmark}
              </p>
            )}
          </div>
          <span className="text-xs rounded-full px-2.5 py-1 font-semibold flex-shrink-0"
            style={{ color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}` }}>
            {cfg.label}
          </span>
        </div>

        {/* Times */}
        <p className="text-2xs text-white/25">Assigned {formatTimeAgo(assignment.assigned_at)}{assignment.accepted_at ? ` · Accepted ${formatTimeAgo(assignment.accepted_at)}` : ''}</p>

        {/* Pending — accept or decline */}
        {assignment.status === 'pending' && (
          <div className="p-3 rounded-xl space-y-2" style={{ background: 'rgba(255,138,0,0.05)', border: '1px solid rgba(255,138,0,0.15)' }}>
            <p className="text-xs text-orange-400 font-semibold">Action required</p>
            <p className="text-xs text-white/35">Until you accept, this incident is not shown as attended.</p>
            <div className="flex gap-2">
              <button onClick={onAccept} disabled={isAccepting} className="btn-primary text-xs flex-1 justify-center">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isAccepting ? 'Accepting…' : 'Accept'}
              </button>
              <button onClick={onDecline} className="btn-danger text-xs">
                <XCircle className="w-3.5 h-3.5" /> Decline
              </button>
            </div>
          </div>
        )}

        {/* Accepted / in_progress — progress */}
        {(assignment.status === 'accepted' || assignment.status === 'in_progress') && (
          <div>
            <button onClick={() => setShowProgress(!showProgress)}
              className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors flex items-center gap-1.5 mb-2">
              <FileText className="w-3.5 h-3.5" />
              {showProgress ? 'Hide update' : 'Post update'}
              <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', showProgress && 'rotate-180')} />
            </button>
            <AnimatePresence>
              {showProgress && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="space-y-2 pb-1">
                    <textarea value={progressNote} onChange={e => onProgressChange(e.target.value)} rows={2}
                      placeholder="Describe progress, obstacles, actions taken…"
                      className="input-field resize-none text-xs" />
                    <div className="flex gap-2">
                      <button onClick={() => onProgress('in_progress')} disabled={isUpdating || !progressNote.trim()} className="btn-secondary text-xs disabled:opacity-40">Update</button>
                      <button onClick={() => onProgress('completed')} disabled={isUpdating || !progressNote.trim()} className="btn-primary text-xs disabled:opacity-40">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Notes */}
        {assignment.notes?.length > 0 && (
          <div className="space-y-1 max-h-24 overflow-y-auto">
            {assignment.notes.map((n: any, i: number) => (
              <p key={i} className="text-xs text-white/35 p-2 rounded-lg" style={{ background: 'rgba(53,198,232,0.03)' }}>
                {n.note} <span className="text-white/20">· {formatTimeAgo(n.timestamp)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
