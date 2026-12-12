import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart3, TrendingUp, CloudRain, Thermometer, Info,
  AlertTriangle, FileText, Calendar, Download, RefreshCw
} from 'lucide-react'
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell
} from 'recharts'
import { useWeather } from '@/hooks/useWeather'
import { computeFloodRisk, computeHeatRisk } from '@/services/riskEngine'
import { RiskBadge } from '@/components/ui/RiskBadge'
import { cn, formatTemperature, formatPrecipitation } from '@/lib/utils'
import { DEFAULT_CITY, PROTOTYPE_MODEL_DISCLAIMER } from '@/lib/constants'
import type { RiskLevel } from '@/types'

// ── Chart colours ────────────────────────────────────────────────────────────
const CHART_COLORS = {
  cyan:    '#35C6E8',
  emerald: '#32D6A0',
  amber:   '#FFB547',
  danger:  '#FF5364',
  muted:   '#5B7A96',
  grid:    '#1E3348',
}

const RISK_PIE_COLORS: Record<RiskLevel, string> = {
  low:      '#32D6A0',
  moderate: '#FFB547',
  high:     '#FF8A00',
  critical: '#FF5364',
}

// Custom tooltip for recharts (dark theme)
function DarkTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-navy-800 border border-navy-600/50 rounded-lg p-3 text-xs shadow-card-dark">
      <p className="text-[var(--text-muted)] mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }} className="font-semibold tabular-nums">
          {p.name}: {typeof p.value === 'number' ? p.value.toFixed(1) : p.value}
        </p>
      ))}
    </div>
  )
}

export function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'flood' | 'heat' | 'models'>('overview')
  const { data: weatherData, isLoading } = useWeather({
    lat: DEFAULT_CITY.coordinates.lat,
    lng: DEFAULT_CITY.coordinates.lng,
  })

  const observation = weatherData?.observation ?? null
  const floodRisk = observation ? computeFloodRisk('mumbai-city', 'Mumbai', observation) : null
  const heatRisk  = observation ? computeHeatRisk('mumbai-city', 'Mumbai', observation) : null

  // Build 48h forecast chart data
  const forecastChartData = (weatherData?.hourlyForecast ?? []).slice(0, 24).map(h => ({
    time: new Date(h.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }),
    temp: h.temperature,
    rain: h.precipitation,
    rainProb: h.precipitationProbability,
  }))

  // 7-day daily chart
  const dailyChartData = (weatherData?.dailyForecast ?? []).map(d => ({
    date: new Date(d.date).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' }),
    maxTemp: d.tempMax,
    minTemp: d.tempMin,
    rain: d.precipitationSum,
    rainProb: d.precipitationProbabilityMax,
  }))

  // Risk breakdown for pie chart
  const riskPieData = floodRisk ? [
    { name: 'Rainfall Score',      value: Math.round(floodRisk.rainfallScore),      color: CHART_COLORS.cyan },
    { name: 'Vulnerability Score', value: Math.round(floodRisk.vulnerabilityScore), color: CHART_COLORS.amber },
  ] : []

  const TABS = [
    { id: 'overview', label: 'Overview',      icon: BarChart3 },
    { id: 'flood',    label: 'Flood Intel',   icon: CloudRain },
    { id: 'heat',     label: 'Heat Intel',    icon: Thermometer },
    { id: 'models',   label: 'Model Details', icon: TrendingUp },
  ] as const

  return (
    <div className="p-4 lg:p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-400" />
            Research & Analytics
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Environmental data, risk model outputs, and historical context
          </p>
        </div>
        <button className="btn-ghost text-xs flex items-center gap-1.5">
          <Download className="w-3.5 h-3.5" /> Export (Phase 7)
        </button>
      </div>

      {/* Prototype disclaimer */}
      <div className="p-3 rounded-lg bg-amber-400/5 border border-amber-400/15 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-[var(--text-secondary)]">{PROTOTYPE_MODEL_DISCLAIMER}</p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 p-1 bg-navy-800/60 rounded-xl w-fit">
        {TABS.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all',
              activeTab === tab.id
                ? 'bg-navy-700 text-cyan-400 shadow'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            )}>
            <tab.icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Overview tab ── */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KPICard
              label="Flood Risk Score"
              value={floodRisk ? `${floodRisk.overallRisk.value}` : '—'}
              unit="/100"
              sub={floodRisk ? <RiskBadge level={floodRisk.overallRisk.level} size="sm" /> : null}
              color="text-cyan-400"
              loading={isLoading}
            />
            <KPICard
              label="Heat Risk Score"
              value={heatRisk ? `${heatRisk.overallRisk.value}` : '—'}
              unit="/100"
              sub={heatRisk ? <RiskBadge level={heatRisk.overallRisk.level} size="sm" /> : null}
              color="text-amber-400"
              loading={isLoading}
            />
            <KPICard
              label="Temperature"
              value={observation ? formatTemperature(observation.temperature) : '—'}
              sub={<span className="text-xs text-[var(--text-muted)]">Feels {observation ? formatTemperature(observation.feelsLike) : '—'}</span>}
              color="text-orange-400"
              loading={isLoading}
            />
            <KPICard
              label="Precipitation (1h)"
              value={observation ? formatPrecipitation(observation.precipitation) : '—'}
              sub={<span className="text-xs text-[var(--text-muted)]">Humidity {observation ? `${Math.round(observation.humidity)}%` : '—'}</span>}
              color="text-blue-400"
              loading={isLoading}
            />
          </div>

          {/* 24h temperature forecast */}
          <div className="card-dark p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">24-Hour Temperature Forecast</h2>
              <span className="text-xs text-[var(--text-muted)]">Source: Open-Meteo · Forecast</span>
            </div>
            {isLoading ? (
              <div className="h-48 bg-navy-700/30 rounded animate-pulse" />
            ) : forecastChartData.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-12">No forecast data available</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={forecastChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="time" tick={{ fill: '#5B7A96', fontSize: 10 }} interval={3} />
                  <YAxis tick={{ fill: '#5B7A96', fontSize: 10 }} unit="°C" />
                  <Tooltip content={<DarkTooltip />} />
                  <Line type="monotone" dataKey="temp" name="Temp (°C)" stroke={CHART_COLORS.amber} strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* 24h precipitation */}
          <div className="card-dark p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">24-Hour Precipitation Forecast</h2>
              <span className="text-xs text-[var(--text-muted)]">Source: Open-Meteo · Forecast</span>
            </div>
            {isLoading ? (
              <div className="h-48 bg-navy-700/30 rounded animate-pulse" />
            ) : forecastChartData.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-12">No data</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={forecastChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="time" tick={{ fill: '#5B7A96', fontSize: 10 }} interval={3} />
                  <YAxis tick={{ fill: '#5B7A96', fontSize: 10 }} unit="mm" />
                  <Tooltip content={<DarkTooltip />} />
                  <Bar dataKey="rain" name="Rain (mm)" fill={CHART_COLORS.cyan} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* 7-day outlook */}
          <div className="card-dark p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">7-Day Outlook</h2>
            {isLoading ? (
              <div className="h-48 bg-navy-700/30 rounded animate-pulse" />
            ) : dailyChartData.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-12">No data</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} />
                  <XAxis dataKey="date" tick={{ fill: '#5B7A96', fontSize: 10 }} />
                  <YAxis yAxisId="temp" tick={{ fill: '#5B7A96', fontSize: 10 }} unit="°C" orientation="left" />
                  <YAxis yAxisId="rain" tick={{ fill: '#5B7A96', fontSize: 10 }} unit="mm" orientation="right" />
                  <Tooltip content={<DarkTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 10, color: '#5B7A96' }} />
                  <Bar yAxisId="rain" dataKey="rain" name="Rain sum (mm)" fill={CHART_COLORS.cyan} radius={[2, 2, 0, 0]} opacity={0.7} />
                  <Line yAxisId="temp" type="monotone" dataKey="maxTemp" name="Max Temp (°C)" stroke={CHART_COLORS.amber} strokeWidth={2} dot={false} />
                  <Line yAxisId="temp" type="monotone" dataKey="minTemp" name="Min Temp (°C)" stroke={CHART_COLORS.muted} strokeWidth={1.5} dot={false} strokeDasharray="4 2" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}

      {/* ── Flood tab ── */}
      {activeTab === 'flood' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Score breakdown */}
            <div className="card-dark p-5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Flood Risk Score Breakdown</h2>
              {floodRisk ? (
                <>
                  <ResponsiveContainer width="100%" height={180}>
                    <PieChart>
                      <Pie data={riskPieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                        {riskPieData.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<DarkTooltip />} />
                      <Legend wrapperStyle={{ fontSize: 10, color: '#5B7A96' }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="mt-3 space-y-2 text-xs">
                    <ScoreRow label="Overall Flood Risk" value={floodRisk.overallRisk.value} color="text-cyan-400" />
                    <ScoreRow label="Rainfall Score (×0.6)" value={Math.round(floodRisk.rainfallScore)} color="text-blue-400" />
                    <ScoreRow label="Vulnerability Score (×0.4)" value={Math.round(floodRisk.vulnerabilityScore)} color="text-amber-400" />
                  </div>
                </>
              ) : <Skeleton />}
            </div>

            {/* Inputs */}
            <div className="card-dark p-5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Flood Risk Inputs</h2>
              {floodRisk ? (
                <div className="space-y-3 text-xs">
                  <InputRow label="1-hour precipitation" value={formatPrecipitation(floodRisk.rainfallMm1h)} source="Observed (Open-Meteo)" />
                  <InputRow label="24-hour accumulation" value={formatPrecipitation(floodRisk.rainfallMm24h)} source="Observed" />
                  <InputRow label="Forecast rainfall" value={formatPrecipitation(floodRisk.forecastRainfallMm)} source="Forecast (6h)" />
                  <InputRow label="Elevation" value={floodRisk.elevationM != null ? `${floodRisk.elevationM} m` : 'Not loaded'} source="Geospatial — pending" muted={!floodRisk.elevationM} />
                  <InputRow label="Impervious surface" value={floodRisk.imperviousSurfacePct != null ? `${floodRisk.imperviousSurfacePct}%` : 'Not loaded'} source="Land use — pending" muted={!floodRisk.imperviousSurfacePct} />
                  <div className="p-2.5 rounded bg-amber-400/5 border border-amber-400/15 mt-2">
                    <p className="italic text-[var(--text-muted)]">{floodRisk.dataNote}</p>
                  </div>
                </div>
              ) : <Skeleton />}
            </div>
          </div>

          {/* Formula card */}
          <div className="card-dark p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Model Formula (Prototype v0.1)</h2>
            <div className="bg-navy-900/60 rounded-lg p-4 font-mono text-xs text-cyan-400 leading-relaxed">
              <p className="text-[var(--text-muted)]">// Rule-based prototype — not scientifically validated</p>
              <p className="mt-1">FloodRisk = (0.6 × RainfallScore) + (0.4 × VulnerabilityScore)</p>
              <p className="mt-1 text-[var(--text-muted)]">RainfallScore = 0.7 × min(100, (mm_1h/35)×100) + 0.3 × min(100, (mm_24h/150)×100)</p>
              <p className="mt-1 text-[var(--text-muted)]">VulnerabilityScore = default 40/100 (placeholder until GIS layers loaded)</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Heat tab ── */}
      {activeTab === 'heat' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card-dark p-5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Heat Risk Score Breakdown</h2>
              {heatRisk ? (
                <div className="space-y-3 text-xs">
                  <ScoreRow label="Overall Heat Risk" value={heatRisk.overallRisk.value} color="text-amber-400" />
                  <ScoreRow label="Temperature Score (×0.7)" value={Math.round(heatRisk.temperatureScore)} color="text-orange-400" />
                  <ScoreRow label="Humidity Score (×0.3)" value={Math.round(heatRisk.humidityScore)} color="text-blue-400" />
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <MetricBox label="Air Temp" value={formatTemperature(heatRisk.temperatureC)} />
                    <MetricBox label="Feels Like" value={formatTemperature(heatRisk.feelsLikeC)} />
                    <MetricBox label="Humidity" value={`${Math.round(heatRisk.humidityPct)}%`} />
                    <MetricBox label="Heat Index" value={heatRisk.heatIndexC != null ? formatTemperature(heatRisk.heatIndexC) : '—'} />
                  </div>
                </div>
              ) : <Skeleton />}
            </div>

            <div className="card-dark p-5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">LST vs Air Temperature</h2>
              <div className="p-3 rounded-lg bg-amber-400/5 border border-amber-400/15 mb-3">
                <p className="text-xs font-semibold text-amber-400 mb-1">Important distinction</p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Land Surface Temperature (LST) is satellite-measured surface temperature — not near-surface air temperature.
                  Urban surfaces (roads, rooftops) in direct sun can be 20–40°C higher than air temperature.
                </p>
              </div>
              {heatRisk && (
                <div className="space-y-2 text-xs">
                  <InputRow label="Air temperature (2m)" value={formatTemperature(heatRisk.temperatureC)} source="Open-Meteo (observed)" />
                  <InputRow label="LST (surface)" value="Not loaded" source="Requires NASA Earthdata / NRSC" muted />
                  <InputRow label="NDVI vegetation index" value="Not loaded" source="Requires satellite data" muted />
                </div>
              )}
              <p className="text-xs text-[var(--text-muted)] mt-3 italic">{heatRisk?.lstDisclaimer}</p>
            </div>
          </div>

          <div className="card-dark p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Heat Model Formula (Prototype v0.1)</h2>
            <div className="bg-navy-900/60 rounded-lg p-4 font-mono text-xs text-amber-400 leading-relaxed">
              <p className="text-[var(--text-muted)]">// Rule-based prototype — not scientifically validated</p>
              <p className="mt-1">HeatRisk = (0.7 × TempScore) + (0.3 × HumidityScore)</p>
              <p className="mt-1 text-[var(--text-muted)]">TempScore: 0 at 25°C, 100 at 48°C (linear interpolation)</p>
              <p className="mt-1 text-[var(--text-muted)]">HumidityScore: humidity × max(0, (temp-25)/20)  — amplifies at high temp</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Models tab ── */}
      {activeTab === 'models' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ModelCard
              name="Flood Risk Model"
              version="rule-based-v0.1"
              type="Rule-based prototype"
              hazard="flood"
              isValidated={false}
              isActive
              metrics={null}
              note="Prototype rule-based model. No validation data available. Not for operational use."
            />
            <ModelCard
              name="Heat Risk Model"
              version="rule-based-v0.1"
              type="Rule-based prototype"
              hazard="heat"
              isValidated={false}
              isActive
              metrics={null}
              note="Prototype rule-based model. No validation data available. Not for operational use."
            />
          </div>

          {/* Future models roadmap */}
          <div className="card-dark p-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Phase 6 ML Model Roadmap</h2>
            <div className="space-y-3">
              {[
                { model: 'Flood Classification', approach: 'Logistic Regression / Random Forest / XGBoost', metrics: 'Precision, Recall, F1, ROC-AUC, PR-AUC', status: 'Planned' },
                { model: 'Heat Risk Regression', approach: 'Random Forest / XGBoost', metrics: 'MAE, RMSE, R², Temporal validation', status: 'Planned' },
                { model: 'Rainfall Nowcasting', approach: 'Temporal model (requires sufficient historical data)', metrics: 'Lead time accuracy, False-alarm rate', status: 'Planned' },
                { model: 'Explainability', approach: 'SHAP values for all trained models', metrics: 'Feature importance, Partial dependence plots', status: 'Planned' },
              ].map(row => (
                <div key={row.model} className="flex items-start gap-3 p-3 rounded-lg bg-navy-900/40 border border-navy-600/20">
                  <div className="flex-1">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{row.model}</p>
                    <p className="text-2xs text-[var(--text-secondary)] mt-0.5">{row.approach}</p>
                    <p className="text-2xs text-[var(--text-muted)] mt-0.5">Metrics: {row.metrics}</p>
                  </div>
                  <span className="text-2xs text-cyan-400 bg-cyan-400/10 border border-cyan-400/20 px-2 py-0.5 rounded-full flex-shrink-0">{row.status}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-4 italic">
              ML models will only be deployed after validation using spatially and temporally appropriate datasets.
              Model performance metrics will not be claimed without actual validation results.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────
function KPICard({ label, value, unit, sub, color, loading }: {
  label: string; value: string; unit?: string; sub?: React.ReactNode; color: string; loading?: boolean
}) {
  if (loading) return <div className="card-dark p-4 h-24 animate-pulse" />
  return (
    <div className="card-dark p-4">
      <p className="text-xs text-[var(--text-muted)] mb-1">{label}</p>
      <p className={cn('text-2xl font-bold tabular-nums', color)}>
        {value}<span className="text-sm font-normal text-[var(--text-muted)]">{unit}</span>
      </p>
      {sub && <div className="mt-1">{sub}</div>}
    </div>
  )
}

function ScoreRow({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <div className="flex items-center gap-2">
        <div className="w-24 h-1.5 bg-navy-700 rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all" style={{ width: `${value}%`, backgroundColor: 'currentColor' }} />
        </div>
        <span className={cn('tabular-nums font-semibold w-8 text-right', color)}>{value}</span>
      </div>
    </div>
  )
}

function InputRow({ label, value, source, muted }: { label: string; value: string; source: string; muted?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div>
        <p className={cn('font-medium', muted ? 'text-[var(--text-muted)]' : 'text-[var(--text-secondary)]')}>{label}</p>
        <p className="text-[var(--text-muted)]">{source}</p>
      </div>
      <span className={cn('tabular-nums font-semibold flex-shrink-0', muted ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]')}>{value}</span>
    </div>
  )
}

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-2.5 rounded-lg bg-navy-900/50 border border-navy-600/20 text-center">
      <p className="text-2xs text-[var(--text-muted)]">{label}</p>
      <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">{value}</p>
    </div>
  )
}

function ModelCard({ name, version, type, hazard, isValidated, isActive, metrics, note }: {
  name: string; version: string; type: string; hazard: string;
  isValidated: boolean; isActive: boolean; metrics: null; note: string
}) {
  return (
    <div className="card-dark p-5">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">{name}</p>
          <p className="text-xs text-[var(--text-muted)]">{version} · {type}</p>
        </div>
        <div className="flex gap-1.5">
          {isActive && <span className="text-2xs text-emerald-400 bg-emerald-400/10 border border-emerald-400/20 px-1.5 py-0.5 rounded-full">Active</span>}
          {!isValidated && <span className="text-2xs text-amber-400 bg-amber-400/10 border border-amber-400/20 px-1.5 py-0.5 rounded-full">Unvalidated</span>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs mb-3">
        <div className="p-2 rounded bg-navy-900/50 border border-navy-600/20">
          <p className="text-[var(--text-muted)]">Hazard</p>
          <p className="font-semibold capitalize text-[var(--text-primary)]">{hazard}</p>
        </div>
        <div className="p-2 rounded bg-navy-900/50 border border-navy-600/20">
          <p className="text-[var(--text-muted)]">Validation</p>
          <p className="font-semibold text-amber-400">None yet</p>
        </div>
      </div>
      <p className="text-xs text-[var(--text-muted)] italic">{note}</p>
    </div>
  )
}

function Skeleton() {
  return <div className="h-32 bg-navy-700/30 rounded animate-pulse" />
}
