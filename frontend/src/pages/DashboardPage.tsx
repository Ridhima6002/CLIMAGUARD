import { useState, lazy, Suspense } from 'react'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  CloudRain, Thermometer, AlertTriangle, FileText, Users,
  Building2, Wifi, WifiOff, TrendingUp, Eye, FlaskConical,
  Clock, Info, ArrowRight, RefreshCw, Zap, Activity,
  MapPin, Shield, ChevronRight, Database, Map as MapIcon
} from 'lucide-react'
import CountUp from 'react-countup'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer
} from 'recharts'

import { useWeather } from '@/hooks/useWeather'
import { useAppStore } from '@/stores/appStore'
import { computeFloodRisk, computeHeatRisk } from '@/services/riskEngine'
import { RiskBadge, RiskGauge } from '@/components/ui/RiskBadge'
import { DataSourceIndicator } from '@/components/ui/DataSourceIndicator'
import {
  formatTemperature, formatHumidity, formatPrecipitation,
  formatTimeAgo, cn
} from '@/lib/utils'
import { DEFAULT_CITY, PROTOTYPE_MODEL_DISCLAIMER } from '@/lib/constants'
import { useTheme } from '@/hooks/useTheme'

// Lazy-load 3D skyline so it doesn't block initial paint
const MumbaiSkyline3D = lazy(() =>
  import('@/components/3d/MumbaiSkyline3D').then(m => ({ default: m.MumbaiSkyline3D }))
)

// ── Sample incidents (placeholder until backend is connected) ─────────────────
const SAMPLE_INCIDENTS = [
  { id: '1', ref: 'CG-A4F9B2', category: 'waterlogging',  area: 'Kurla West',   status: 'in_progress', time: new Date(Date.now() - 1800000).toISOString(), severity: 'high' },
  { id: '2', ref: 'CG-B2D7C1', category: 'road_blockage', area: 'Andheri East', status: 'assigned',    time: new Date(Date.now() - 3600000).toISOString(), severity: 'moderate' },
  { id: '3', ref: 'CG-C8E1D3', category: 'fallen_tree',   area: 'Powai',        status: 'submitted',   time: new Date(Date.now() - 900000).toISOString(),  severity: 'low' },
  { id: '4', ref: 'CG-D5F3A8', category: 'flooding',      area: 'Hindmata',     status: 'under_review',time: new Date(Date.now() - 7200000).toISOString(), severity: 'critical' },
]

const STATUS_COLORS: Record<string, { text: string; bg: string; dot: string }> = {
  submitted:    { text: 'text-cyan-400',    bg: 'bg-cyan-400/10',    dot: 'bg-cyan-400' },
  acknowledged: { text: 'text-blue-400',    bg: 'bg-blue-400/10',    dot: 'bg-blue-400' },
  under_review: { text: 'text-amber-400',   bg: 'bg-amber-400/10',   dot: 'bg-amber-400' },
  assigned:     { text: 'text-orange-400',  bg: 'bg-orange-400/10',  dot: 'bg-orange-400' },
  accepted:     { text: 'text-emerald-400', bg: 'bg-emerald-400/10', dot: 'bg-emerald-400' },
  in_progress:  { text: 'text-emerald-400', bg: 'bg-emerald-400/10', dot: 'bg-emerald-400' },
  resolved:     { text: 'text-[var(--text-muted)]', bg: 'bg-navy-700/40', dot: 'bg-navy-500' },
}

// Custom recharts tooltip
function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="card-glass px-3 py-2 text-xs">
      <p className="text-[var(--text-muted)] mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }} className="font-semibold tabular-nums">
          {p.name}: {p.value.toFixed(1)}
        </p>
      ))}
    </div>
  )
}

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.07 } },
}
const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } },
}

// ── Main component ────────────────────────────────────────────────────────────
export function DashboardPage() {
  const { isNight } = useTheme()
  const { simulation, operatingMode } = useAppStore()
  const qc = useQueryClient()
  const [isRefreshing, setIsRefreshing] = useState(false)

  const { data: weatherData, isLoading, error, refetch } = useQuery({
    queryKey: ['weather', DEFAULT_CITY.coordinates.lat, DEFAULT_CITY.coordinates.lng],
    queryFn: () => import('@/services/weatherService').then(m => m.fetchWeather()),
    staleTime: 5 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
  })

  const observation = weatherData?.observation ?? null
  const floodRisk = observation ? computeFloodRisk('mumbai-city', 'Mumbai', observation) : null
  const heatRisk  = observation ? computeHeatRisk('mumbai-city', 'Mumbai', observation)  : null

  async function handleRefresh() {
    setIsRefreshing(true)
    await refetch()
    setTimeout(() => setIsRefreshing(false), 600)
  }

  // Build mini sparkline from hourly forecast
  const sparkData = (weatherData?.hourlyForecast ?? []).slice(0, 12).map((h, i) => ({
    h: `+${i + 1}h`,
    temp: h.temperature,
    rain: h.precipitation,
  }))

  return (
    <div className="bg-[var(--bg-primary)] min-h-full">
      {/* ── Full-width 3D hero header ── */}
      <div className="relative h-72 overflow-hidden" style={{ background: 'linear-gradient(180deg, #02050C 0%, #05080F 100%)' }}>
        {/* Grid lines */}
        <div className="absolute inset-0 bg-grid-lines opacity-40" />

        {/* 3D Skyline */}
        {/* WebGL may be unavailable or fail — degrade to the static background, never blank the page */}
        <ErrorBoundary variant="silent" name="3D skyline">
          <Suspense fallback={null}>
            <MumbaiSkyline3D
              isNight={isNight}
              condition={observation?.weatherCondition ?? 'clear'}
              floodLevel={floodRisk?.overallRisk.level}
              heatLevel={heatRisk?.overallRisk.level}
              className="absolute inset-0 w-full h-full"
            />
          </Suspense>
        </ErrorBoundary>

        {/* Gradient overlay — text legibility */}
        <div className="absolute inset-0"
          style={{ background: 'linear-gradient(to right, rgba(2,5,12,0.9) 0%, rgba(2,5,12,0.3) 50%, rgba(2,5,12,0.1) 100%)' }} />
        <div className="absolute bottom-0 left-0 right-0 h-32"
          style={{ background: 'linear-gradient(to top, var(--bg-primary), transparent)' }} />

        {/* Header content */}
        <div className="absolute inset-0 flex items-end pb-8 px-6 lg:px-8">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.6 }}>
            <p className="section-eyebrow mb-1">Command Centre</p>
            <h1 className="text-3xl font-black text-[var(--text-primary)] leading-tight">
              {DEFAULT_CITY.name} Operations
            </h1>
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <MapPin className="w-3.5 h-3.5" />
                {DEFAULT_CITY.state}, India
              </span>
              {weatherData && (
                <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  <Clock className="w-3.5 h-3.5" />
                  Updated {formatTimeAgo(weatherData.fetchedAt)}
                </span>
              )}
              {operatingMode === 'simulation' && (
                <span className="text-xs font-bold text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                  <FlaskConical className="w-3 h-3" /> SIMULATION
                </span>
              )}
            </div>
          </motion.div>
          {/* Refresh button */}
          <div className="ml-auto">
            <button onClick={handleRefresh} disabled={isRefreshing} className="btn-icon">
              <RefreshCw className={cn('w-4 h-4', isRefreshing && 'animate-spin')} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Dashboard body ── */}
      <div className="px-4 lg:px-6 pb-8 space-y-5 -mt-2 relative z-10">

        {/* ── KPI row ── */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3"
        >
          {/* Flood Risk KPI */}
          <motion.div variants={itemVariants} className="card-stat">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="metric-label">Flood Risk</p>
                {floodRisk && <RiskBadge level={floodRisk.overallRisk.level} size="sm" className="mt-1" />}
              </div>
              <div className="p-2 rounded-lg bg-cyan-400/10">
                <CloudRain className="w-4 h-4 text-cyan-400" />
              </div>
            </div>
            <div className="flex items-end gap-3">
              {floodRisk ? (
                <>
                  <p className="text-3xl font-black tabular-nums text-[var(--text-primary)] leading-none">
                    <CountUp end={floodRisk.overallRisk.value} duration={1.5} decimals={0} />
                  </p>
                  <p className="text-sm text-[var(--text-muted)] mb-0.5">/100</p>
                </>
              ) : isLoading ? (
                <div className="skeleton h-9 w-20" />
              ) : (
                <p className="text-xl text-[var(--text-muted)]">—</p>
              )}
            </div>
            {floodRisk && (
              <div className="mt-2 risk-bar-track">
                <motion.div
                  className="risk-bar-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${floodRisk.overallRisk.value}%` }}
                  transition={{ duration: 1.2, ease: 'easeOut', delay: 0.3 }}
                  style={{ background: 'linear-gradient(90deg, #35C6E8, #1CAFD2)' }}
                />
              </div>
            )}
            <p className="text-2xs text-[var(--text-muted)] mt-1.5">
              {observation ? `${formatPrecipitation(observation.precipitation)}/h rain` : 'Loading…'}
            </p>
          </motion.div>

          {/* Heat Risk KPI */}
          <motion.div variants={itemVariants} className="card-stat">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="metric-label">Heat Risk</p>
                {heatRisk && <RiskBadge level={heatRisk.overallRisk.level} size="sm" className="mt-1" />}
              </div>
              <div className="p-2 rounded-lg bg-amber-400/10">
                <Thermometer className="w-4 h-4 text-amber-400" />
              </div>
            </div>
            <div className="flex items-end gap-3">
              {heatRisk ? (
                <>
                  <p className="text-3xl font-black tabular-nums text-[var(--text-primary)] leading-none">
                    <CountUp end={heatRisk.overallRisk.value} duration={1.5} decimals={0} />
                  </p>
                  <p className="text-sm text-[var(--text-muted)] mb-0.5">/100</p>
                </>
              ) : isLoading ? (
                <div className="skeleton h-9 w-20" />
              ) : (
                <p className="text-xl text-[var(--text-muted)]">—</p>
              )}
            </div>
            {heatRisk && (
              <div className="mt-2 risk-bar-track">
                <motion.div
                  className="risk-bar-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${heatRisk.overallRisk.value}%` }}
                  transition={{ duration: 1.2, ease: 'easeOut', delay: 0.4 }}
                  style={{ background: 'linear-gradient(90deg, #FFB547, #FF8A00)' }}
                />
              </div>
            )}
            <p className="text-2xs text-[var(--text-muted)] mt-1.5">
              {observation ? `${formatTemperature(observation.temperature)} · ${formatHumidity(observation.humidity)}` : 'Loading…'}
            </p>
          </motion.div>

          {/* Active Alerts KPI */}
          <motion.div variants={itemVariants} className="card-stat">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="metric-label">Active Alerts</p>
                <span className="text-2xs text-emerald-400">No emergencies</span>
              </div>
              <div className="p-2 rounded-lg bg-danger-400/10">
                <AlertTriangle className="w-4 h-4 text-danger-400" />
              </div>
            </div>
            <p className="text-3xl font-black tabular-nums text-[var(--text-primary)] leading-none">0</p>
            <div className="mt-2 risk-bar-track">
              <div className="risk-bar-fill w-0" style={{ background: '#FF5364' }} />
            </div>
            <Link to="/alerts" className="text-2xs text-cyan-400 mt-1.5 flex items-center gap-1 hover:gap-1.5 transition-all">
              Manage alerts <ArrowRight className="w-3 h-3" />
            </Link>
          </motion.div>

          {/* Open Incidents KPI */}
          <motion.div variants={itemVariants} className="card-stat">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="metric-label">Open Incidents</p>
                <span className="text-2xs text-amber-400">1 awaiting assign</span>
              </div>
              <div className="p-2 rounded-lg bg-orange-400/10">
                <FileText className="w-4 h-4 text-orange-400" />
              </div>
            </div>
            <p className="text-3xl font-black tabular-nums text-[var(--text-primary)] leading-none">
              <CountUp end={4} duration={1.2} />
            </p>
            <div className="mt-2 risk-bar-track">
              <motion.div
                className="risk-bar-fill"
                initial={{ width: 0 }}
                animate={{ width: '40%' }}
                transition={{ duration: 1, ease: 'easeOut', delay: 0.5 }}
                style={{ background: 'linear-gradient(90deg, #FF8A00, #FFB547)' }}
              />
            </div>
            <Link to="/incidents" className="text-2xs text-cyan-400 mt-1.5 flex items-center gap-1 hover:gap-1.5 transition-all">
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </motion.div>
        </motion.div>

        {/* ── Main content grid ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          {/* Weather + sparkline */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="card-dark p-5"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Current Conditions</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{DEFAULT_CITY.name} · Open-Meteo</p>
              </div>
              {weatherData && <DataSourceIndicator source={weatherData.sourceStatus} compact />}
            </div>

            {isLoading ? (
              <div className="space-y-3">
                {[...Array(5)].map((_, i) => <div key={i} className="skeleton h-7" />)}
              </div>
            ) : error ? (
              <div className="flex items-start gap-2 text-amber-400">
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <p className="text-xs">{(error as Error).message}</p>
              </div>
            ) : observation ? (
              <>
                {/* Big temperature */}
                <div className="flex items-baseline gap-2 mb-4">
                  <span className="text-5xl font-black tabular-nums text-[var(--text-primary)]">
                    {Math.round(observation.temperature)}
                  </span>
                  <div>
                    <span className="text-xl text-[var(--text-muted)]">°C</span>
                    <p className="text-xs text-[var(--text-muted)]">Feels {formatTemperature(observation.feelsLike)}</p>
                  </div>
                </div>

                {/* Metrics grid */}
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Humidity', value: formatHumidity(observation.humidity) },
                    { label: 'Wind', value: `${Math.round(observation.windSpeed)} km/h` },
                    { label: 'Precipitation', value: formatPrecipitation(observation.precipitation) },
                    { label: 'Visibility', value: `${observation.visibility.toFixed(1)} km` },
                  ].map(m => (
                    <div key={m.label} className="p-2.5 rounded-lg" style={{ background: 'rgba(53,198,232,0.04)', border: '1px solid rgba(53,198,232,0.08)' }}>
                      <p className="text-2xs text-[var(--text-muted)]">{m.label}</p>
                      <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">{m.value}</p>
                    </div>
                  ))}
                </div>

                {/* Mini sparkline */}
                {sparkData.length > 0 && (
                  <div className="mt-4">
                    <p className="text-2xs text-[var(--text-muted)] mb-2">12-hour temperature forecast</p>
                    <ResponsiveContainer width="100%" height={60}>
                      <AreaChart data={sparkData} margin={{ top: 2, right: 2, bottom: 0, left: 0 }}>
                        <defs>
                          <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#FFB547" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#FFB547" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="h" hide />
                        <YAxis domain={['auto', 'auto']} hide />
                        <Tooltip content={<CustomTooltip />} />
                        <Area type="monotone" dataKey="temp" name="Temp (°C)" stroke="#FFB547" strokeWidth={1.5} fill="url(#tempGrad)" dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {observation.isStale && (
                  <p className="text-xs text-amber-400 flex items-center gap-1 mt-3">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Showing cached data — live fetch failed
                  </p>
                )}
              </>
            ) : null}
          </motion.div>

          {/* Priority incident queue */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.42 }}
            className="card-dark p-5"
          >
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Incident Queue</p>
              <Link to="/incidents" className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors flex items-center gap-1">
                All <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-2">
              {SAMPLE_INCIDENTS.map((inc) => {
                const sc = STATUS_COLORS[inc.status] ?? STATUS_COLORS.submitted
                return (
                  <div
                    key={inc.id}
                    className="flex items-start gap-3 p-3 rounded-xl transition-all cursor-pointer group"
                    style={{ background: 'rgba(53,198,232,0.03)', border: '1px solid rgba(53,198,232,0.07)' }}
                    onClick={() => {/* navigate to detail */}}
                  >
                    <span className={cn('w-2 h-2 rounded-full mt-1.5 flex-shrink-0', sc.dot)} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-cyan-400">{inc.ref}</span>
                        <span className={cn('text-2xs px-1.5 py-0.5 rounded-full font-semibold', sc.text, sc.bg)}>
                          {inc.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 capitalize truncate">
                        {inc.category.replace('_', ' ')} · {inc.area}
                      </p>
                    </div>
                    <span className="text-2xs text-[var(--text-muted)] flex-shrink-0">{formatTimeAgo(inc.time)}</span>
                  </div>
                )
              })}
            </div>

            <Link to="/incidents/submit" className="mt-3 btn-secondary w-full text-xs text-center block">
              + Submit New Report
            </Link>

            {/* Critical workflow note */}
            <div className="mt-3 flex items-start gap-1.5 p-2.5 rounded-lg" style={{ background: 'rgba(53,198,232,0.04)', border: '1px solid rgba(53,198,232,0.1)' }}>
              <Shield className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0 mt-0.5" />
              <p className="text-2xs text-[var(--text-muted)]">Incidents only show as attended after responder explicitly accepts.</p>
            </div>
          </motion.div>

          {/* Data source health */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.49 }}
            className="card-dark p-5"
          >
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Data Sources</p>
              <Database className="w-4 h-4 text-[var(--text-muted)]" />
            </div>

            <div className="space-y-2">
              {weatherData ? (
                <DataSourceIndicator source={weatherData.sourceStatus} />
              ) : (
                <div className="skeleton h-16" />
              )}

              {[
                { id: 'imd', name: 'IMD (India Met Dept)', status: 'Not configured — requires authorisation' },
                { id: 'nasa', name: 'NASA Earthdata', status: 'Not configured — registration required' },
                { id: 'nrsc', name: 'NRSC / NDEM', status: 'Not configured — requires access' },
              ].map(src => (
                <div key={src.id} className="flex items-center gap-3 p-3 rounded-lg"
                  style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
                  <WifiOff className="w-4 h-4 text-[var(--text-muted)]" />
                  <div>
                    <p className="text-xs font-medium text-[var(--text-secondary)]">{src.name}</p>
                    <p className="text-2xs text-[var(--text-muted)]">{src.status}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 p-3 rounded-lg" style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.15)' }}>
              <p className="text-xs text-[var(--text-muted)] flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-amber-400" />
                {PROTOTYPE_MODEL_DISCLAIMER}
              </p>
            </div>
          </motion.div>
        </div>

        {/* ── Bottom row ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

          {/* Facility overview */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.56 }} className="card-dark p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400 mb-4">Facility Directory</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Shelters',       icon: Building2, count: 0 },
                { label: 'Hospitals',      icon: Activity,  count: 0 },
                { label: 'Cooling Centres',icon: Zap,       count: 0 },
                { label: 'Water Points',   icon: CloudRain, count: 0 },
              ].map(f => (
                <div key={f.label} className="p-3 rounded-lg text-center group cursor-pointer"
                  style={{ background: 'rgba(53,198,232,0.03)', border: '1px solid rgba(53,198,232,0.07)' }}>
                  <f.icon className="w-4 h-4 text-cyan-400/60 mx-auto mb-1.5 group-hover:text-cyan-400 transition-colors" />
                  <p className="text-lg font-black tabular-nums text-[var(--text-primary)]">{f.count}</p>
                  <p className="text-2xs text-[var(--text-muted)]">{f.label}</p>
                </div>
              ))}
            </div>
            <Link to="/facilities" className="mt-3 text-xs text-cyan-400 flex items-center gap-1 hover:gap-1.5 transition-all">
              Manage facilities <ArrowRight className="w-3 h-3" />
            </Link>
          </motion.div>

          {/* Responder overview */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.60 }} className="card-dark p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400 mb-4">Responder Status</p>
            <div className="space-y-3">
              {[
                { label: 'Active Responders', value: '0', sub: 'Verified accounts' },
                { label: 'Pending Acceptance', value: '0', sub: 'Awaiting responder confirm' },
                { label: 'Assignments Today', value: '0', sub: 'Completed + active' },
              ].map(r => (
                <div key={r.label} className="flex items-center justify-between py-2.5 border-b border-[var(--border)] last:border-0">
                  <div>
                    <p className="text-xs text-[var(--text-secondary)]">{r.label}</p>
                    <p className="text-2xs text-[var(--text-muted)]">{r.sub}</p>
                  </div>
                  <p className="text-xl font-black tabular-nums text-[var(--text-primary)]">{r.value}</p>
                </div>
              ))}
            </div>
            <Link to="/responders" className="mt-3 text-xs text-cyan-400 flex items-center gap-1 hover:gap-1.5 transition-all">
              Responder portal <ArrowRight className="w-3 h-3" />
            </Link>
          </motion.div>

          {/* Quick actions */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.64 }} className="card-dark p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400 mb-4">Quick Actions</p>
            <div className="space-y-2">
              {[
                { label: 'Create Alert Draft', href: '/alerts', icon: AlertTriangle, color: 'text-amber-400 bg-amber-400/10' },
                { label: 'View Risk Map', href: '/map', icon: MapIcon, color: 'text-cyan-400 bg-cyan-400/10' },
                { label: 'Run Simulation', href: '/simulation', icon: FlaskConical, color: 'text-orange-400 bg-orange-400/10' },
                { label: 'Analytics', href: '/analytics', icon: TrendingUp, color: 'text-emerald-400 bg-emerald-400/10' },
              ].map(a => (
                <Link key={a.href} to={a.href}
                  className="flex items-center gap-3 p-3 rounded-xl transition-all group"
                  style={{ border: '1px solid rgba(255,255,255,0.05)' }}
                >
                  <span className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0', a.color)}>
                    <a.icon className="w-4 h-4" />
                  </span>
                  <span className="text-sm text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors">{a.label}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] ml-auto group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-all" />
                </Link>
              ))}
            </div>
          </motion.div>
        </div>

      </div>
    </div>
  )
}
