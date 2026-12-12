import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  Building2, Stethoscope, Droplet, Wind, Users, Shield,
  MapPin, Phone, Clock, AlertTriangle, Search, CheckCircle2,
  Info, ChevronDown, ChevronUp
} from 'lucide-react'
import { fetchFacilities } from '@/services/facilitiesService'
import { cn, formatTimeAgo } from '@/lib/utils'
import { FACILITY_TYPE_LABELS, FACILITY_TYPE_COLORS } from '@/lib/constants'
import type { Facility, FacilityType } from '@/types'

const ICONS: Record<FacilityType, typeof Building2> = {
  shelter: Building2, hospital: Stethoscope, medical_centre: Stethoscope,
  relief_centre: Users, cooling_centre: Wind, water_point: Droplet, food_distribution: Users,
}

const VERIFY_CONFIG = {
  verified:    { label: 'Verified',    color: 'text-emerald-400', bg: 'rgba(50,214,160,0.08)',  border: 'rgba(50,214,160,0.2)' },
  unverified:  { label: 'Unverified',  color: 'text-amber-400',   bg: 'rgba(255,181,71,0.08)',  border: 'rgba(255,181,71,0.2)' },
  sample_data: { label: 'Sample data', color: 'text-white/30',    bg: 'rgba(255,255,255,0.03)', border: 'rgba(255,255,255,0.08)' },
}

const STATUS_CONFIG = {
  open:    { color: 'text-emerald-400', dot: 'bg-emerald-400' },
  closed:  { color: 'text-danger-400',  dot: 'bg-danger-400' },
  unknown: { color: 'text-white/30',    dot: 'bg-white/20' },
}

export function FacilitiesPage() {
  const [typeFilter, setTypeFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['facilities', typeFilter],
    queryFn: () => fetchFacilities({ facilityType: typeFilter !== 'all' ? typeFilter : undefined, limit: 200 }),
    staleTime: 5 * 60 * 1000,
  })

  const facilities = (data?.facilities ?? []).filter(f =>
    !search || f.name.toLowerCase().includes(search.toLowerCase()) || f.address?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="p-4 lg:p-6 space-y-5" style={{ background: 'var(--bg-primary)' }}>

      {/* Header */}
      <div>
        <p className="section-eyebrow text-2xs mb-1">Essential Services</p>
        <h1 className="text-xl font-black text-white/90 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-cyan-400" /> Facility Directory
        </h1>
        <p className="text-sm text-white/35 mt-0.5">Shelters, hospitals, cooling centres and water points</p>
      </div>

      {/* Sample data warning */}
      <div className="flex items-start gap-3 p-4 rounded-xl"
        style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.15)' }}>
        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-white/40">
          <span className="text-amber-400 font-semibold">Sample / demonstration data.</span>{' '}
          {data?.sample_data_warning ?? 'Records are not verified operational information. Always confirm with local authorities before travelling.'}
        </p>
      </div>

      {/* Type filter chips */}
      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setTypeFilter('all')}
          className={cn('text-xs px-3 py-1.5 rounded-full border transition-all',
            typeFilter === 'all'
              ? 'text-cyan-400 border-cyan-400/40' : 'text-white/35 border-white/10 hover:text-white/60')}>
          All ({data?.facilities.length ?? 0})
        </button>
        {Object.keys(FACILITY_TYPE_LABELS).map(type => {
          const Icon = ICONS[type as FacilityType] ?? Building2
          const color = FACILITY_TYPE_COLORS[type]
          const active = typeFilter === type
          return (
            <button key={type} onClick={() => setTypeFilter(active ? 'all' : type)}
              className="text-xs px-3 py-1.5 rounded-full border transition-all flex items-center gap-1.5"
              style={active
                ? { color, background: `${color}15`, borderColor: `${color}40` }
                : { color: 'rgba(255,255,255,0.3)', borderColor: 'rgba(255,255,255,0.08)' }}>
              <Icon className="w-3.5 h-3.5" />
              {FACILITY_TYPE_LABELS[type]}
            </button>
          )
        })}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/25" />
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search facilities…"
          className="input-field pl-9" />
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...Array(6)].map((_, i) => <div key={i} className="skeleton h-40 rounded-xl" />)}
        </div>
      ) : error ? (
        <div className="card-dark p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400" />
          <div>
            <p className="text-sm font-semibold text-amber-400">Could not load facilities</p>
            <p className="text-xs text-white/35 mt-1">{(error as Error).message}</p>
          </div>
        </div>
      ) : facilities.length === 0 ? (
        <div className="card-dark p-12 text-center">
          <Building2 className="w-10 h-10 text-white/15 mx-auto mb-3" />
          <p className="text-sm text-white/30">{typeFilter !== 'all' ? 'No facilities of this type.' : 'No facilities in directory yet.'}</p>
        </div>
      ) : (
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          initial="hidden"
          animate="show"
          variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }}
        >
          {facilities.map(f => <FacilityCard key={f.id} facility={f} isExpanded={expanded === f.id} onToggle={() => setExpanded(expanded === f.id ? null : f.id)} />)}
        </motion.div>
      )}
    </div>
  )
}

function FacilityCard({ facility, isExpanded, onToggle }: {
  facility: Facility & { _distance_km?: number }
  isExpanded: boolean
  onToggle: () => void
}) {
  const Icon = ICONS[facility.type as FacilityType] ?? Building2
  const color = FACILITY_TYPE_COLORS[facility.type] ?? '#35C6E8'
  const vc = VERIFY_CONFIG[facility.verificationStatus] ?? VERIFY_CONFIG.unverified
  const sc = STATUS_CONFIG[facility.operatingStatus] ?? STATUS_CONFIG.unknown

  return (
    <motion.div
      variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
      className="rounded-xl overflow-hidden cursor-pointer transition-all hover:translate-y-[-1px]"
      style={{ background: 'rgba(5,8,15,0.8)', border: `1px solid rgba(255,255,255,0.06)`, backdropFilter: 'blur(12px)' }}
      onClick={onToggle}
    >
      <div className="p-4">
        <div className="flex items-start gap-3 mb-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: `${color}15`, border: `1px solid ${color}30` }}>
            <Icon className="w-4 h-4" style={{ color }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white/80 leading-tight truncate">{facility.name}</p>
            <p className="text-xs text-white/35 mt-0.5">{FACILITY_TYPE_LABELS[facility.type]}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="flex items-center gap-1 text-xs" style={{ color: sc.color }}>
            <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', sc.dot)} />
            <span className="capitalize">{facility.operatingStatus}</span>
          </span>
          <span className="text-xs rounded-full px-2 py-0.5 font-medium"
            style={{ color: vc.color, background: vc.bg, border: `1px solid ${vc.border}` }}>
            {vc.label}
          </span>
          {facility._distance_km !== undefined && (
            <span className="text-xs text-white/25 ml-auto">{facility._distance_km} km</span>
          )}
        </div>

        {facility.address && (
          <p className="text-xs text-white/30 flex items-start gap-1.5 mt-2">
            <MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-white/20" />
            <span className="line-clamp-1">{facility.address}</span>
          </p>
        )}
      </div>

      {isExpanded && (
        <div className="px-4 pb-4 space-y-2.5" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          <div className="pt-3 space-y-2">
            {facility.capacity != null && (
              <p className="text-xs text-white/40">
                Capacity: <span className="text-white/60 font-semibold">{facility.capacity}</span>
                {facility.currentOccupancy != null ? ` · Occupancy: ${facility.currentOccupancy}` : ' · Occupancy: unknown'}
              </p>
            )}
            {facility.operatingHours && (
              <p className="text-xs text-white/40 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />{facility.operatingHours}
              </p>
            )}
            {facility.contactPhone && (
              <p className="text-xs text-white/40 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />{facility.contactPhone}
              </p>
            )}
            {facility.services?.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {facility.services.map(s => (
                  <span key={s} className="text-2xs rounded-full px-2 py-0.5"
                    style={{ background: 'rgba(53,198,232,0.06)', border: '1px solid rgba(53,198,232,0.12)', color: 'rgba(53,198,232,0.7)' }}>
                    {s}
                  </span>
                ))}
              </div>
            )}
            {facility.lastVerified && (
              <p className="text-2xs text-white/20">Last verified: {formatTimeAgo(facility.lastVerified)}</p>
            )}
          </div>
          <p className="text-2xs text-white/20 italic border-l-2 border-white/10 pl-2">
            {facility.verificationNote}
          </p>
        </div>
      )}
    </motion.div>
  )
}
