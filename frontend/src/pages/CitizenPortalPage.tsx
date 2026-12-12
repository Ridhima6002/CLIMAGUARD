import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Thermometer, CloudRain, Building2, Stethoscope, Droplet, Wind,
  FileText, Search, AlertTriangle, Info, ArrowRight, User,
  MapPin, Shield, Languages, Phone, Zap, ChevronRight
} from 'lucide-react'
import { useWeather } from '@/hooks/useWeather'
import { API_BASE_URL } from '@/services/apiClient'
import { useTheme } from '@/hooks/useTheme'
import { computeFloodRisk, computeHeatRisk } from '@/services/riskEngine'
import { RiskBadge, RiskMeter } from '@/components/ui/RiskBadge'
import { formatTemperature, formatHumidity, formatPrecipitation, formatTimeAgo, cn } from '@/lib/utils'
import { DEFAULT_CITY, PROTOTYPE_MODEL_DISCLAIMER, SUPPORTED_LANGUAGES } from '@/lib/constants'
import { SimulationBanner } from '@/components/ui/SimulationBanner'
import { useAppStore } from '@/stores/appStore'
import { LocationButton } from '@/components/location/LocationPicker'
import { useLocationStore } from '@/stores/locationStore'

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.07 } } }
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.35 } } }

export function CitizenPortalPage() {
  const { isNight } = useTheme()
  const { simulation } = useAppStore()
  const { location } = useLocationStore()
  const [language, setLanguage] = useState('en')
  const [incidentRef, setIncidentRef] = useState('')
  const [trackingResult, setTrackingResult] = useState<{ found: boolean; message: string } | null>(null)
  const [tracking, setTracking] = useState(false)

  const { data: weatherData, isLoading, error } = useWeather({
    lat: DEFAULT_CITY.coordinates.lat,
    lng: DEFAULT_CITY.coordinates.lng,
  })

  const observation = weatherData?.observation ?? null
  const floodRisk = observation ? computeFloodRisk('mumbai-city', 'Mumbai', observation) : null
  const heatRisk  = observation ? computeHeatRisk('mumbai-city', 'Mumbai', observation)  : null

  async function handleTrackIncident() {
    if (!incidentRef.trim()) return
    setTracking(true)
    try {
      const clean = incidentRef.toUpperCase().replace('CG-', '').trim()
      const res = await fetch(`${API_BASE_URL}/incidents/track/${clean}`)
      if (res.ok) {
        const data = await res.json()
        setTrackingResult({ found: true, message: `Status: ${data.status.replace(/_/g, ' ')} · Category: ${data.category.replace(/_/g, ' ')}` })
      } else {
        setTrackingResult({ found: false, message: 'Reference not found. Please check your code.' })
      }
    } catch {
      setTrackingResult({ found: false, message: 'Could not connect. Ensure the backend is running.' })
    } finally {
      setTracking(false)
    }
  }

  return (
    <div className="min-h-screen" style={{ background: 'linear-gradient(180deg, #02050C 0%, #04080F 100%)' }}>
      {simulation.isActive && <SimulationBanner />}

      {/* Header */}
      <div className={cn('sticky top-0 z-30', simulation.isActive && 'mt-10')}
        style={{ background: 'rgba(2,5,12,0.95)', borderBottom: '1px solid rgba(53,198,232,0.08)', backdropFilter: 'blur(20px)' }}>
        <div className="max-w-2xl mx-auto flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center"
              style={{ background: 'rgba(53,198,232,0.1)', border: '1px solid rgba(53,198,232,0.25)' }}>
              <span className="text-cyan-400 font-black text-xs">CG</span>
            </div>
            <div>
              <span className="text-sm font-black text-white">CLIMAGUARD</span>
              <span className="text-2xs text-white/30 ml-2">Citizen Portal</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select value={language} onChange={e => setLanguage(e.target.value)}
              className="text-xs rounded-lg px-2 py-1 text-white/50 outline-none"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
              {SUPPORTED_LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.nativeName}</option>)}
            </select>
            <Link to="/login" className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors">Admin ↗</Link>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">

        {/* City info strip */}
        <div className="flex items-center justify-between text-xs text-white/30">
          <LocationButton />
          {weatherData && <span>Updated {formatTimeAgo(weatherData.fetchedAt)}</span>}
        </div>

        <motion.div variants={container} initial="hidden" animate="show" className="space-y-4">

          {/* Risk summary */}
          <motion.div variants={item} className="rounded-2xl p-5"
            style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(53,198,232,0.1)', backdropFilter: 'blur(16px)' }}>
            <p className="section-eyebrow text-2xs mb-3">Current Risk · {location.city}</p>
            <div className="grid grid-cols-2 gap-3">
              {/* Flood risk */}
              <div className="p-3 rounded-xl" style={{ background: 'rgba(53,198,232,0.05)', border: '1px solid rgba(53,198,232,0.1)' }}>
                <div className="flex items-center gap-1.5 text-cyan-400 mb-2 text-xs">
                  <CloudRain className="w-3.5 h-3.5" /> Flood
                </div>
                {isLoading ? <div className="skeleton h-14" /> : floodRisk ? (
                  <>
                    <p className="text-2xl font-black tabular-nums text-white/90">
                      {floodRisk.overallRisk.value}<span className="text-xs text-white/30">/100</span>
                    </p>
                    <RiskBadge level={floodRisk.overallRisk.level} size="sm" className="mt-1.5" />
                    <RiskMeter score={floodRisk.overallRisk.value} className="mt-2" />
                  </>
                ) : <p className="text-xs text-white/30">Unavailable</p>}
              </div>
              {/* Heat risk */}
              <div className="p-3 rounded-xl" style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.1)' }}>
                <div className="flex items-center gap-1.5 text-amber-400 mb-2 text-xs">
                  <Thermometer className="w-3.5 h-3.5" /> Heat
                </div>
                {isLoading ? <div className="skeleton h-14" /> : heatRisk ? (
                  <>
                    <p className="text-2xl font-black tabular-nums text-white/90">
                      {heatRisk.overallRisk.value}<span className="text-xs text-white/30">/100</span>
                    </p>
                    <RiskBadge level={heatRisk.overallRisk.level} size="sm" className="mt-1.5" />
                    <RiskMeter score={heatRisk.overallRisk.value} className="mt-2" />
                  </>
                ) : <p className="text-xs text-white/30">Unavailable</p>}
              </div>
            </div>
            <p className="text-2xs text-white/20 mt-3 italic">{PROTOTYPE_MODEL_DISCLAIMER}</p>
          </motion.div>

          {/* Weather summary */}
          {observation && (
            <motion.div variants={item} className="rounded-2xl p-5"
              style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(53,198,232,0.08)', backdropFilter: 'blur(16px)' }}>
              <div className="flex items-center justify-between mb-3">
                <p className="section-eyebrow text-2xs">Current Weather</p>
                <span className="text-2xs text-white/25">Open-Meteo</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-4xl font-black tabular-nums text-white/90">{Math.round(observation.temperature)}°C</span>
                <div className="text-xs space-y-0.5 text-white/40">
                  <p>Feels like {formatTemperature(observation.feelsLike)}</p>
                  <p>Humidity {formatHumidity(observation.humidity)}</p>
                  <p>Rain {formatPrecipitation(observation.precipitation)}/h</p>
                </div>
              </div>
            </motion.div>
          )}

          {/* Quick actions grid */}
          <motion.div variants={item} className="grid grid-cols-2 gap-3">
            {[
              { icon: FileText,  label: 'Report Incident',  sub: 'No account needed', href: '/incidents/submit', color: 'rgba(53,198,232,0.08)',  border: 'rgba(53,198,232,0.15)', accent: 'text-cyan-400' },
              { icon: Building2, label: 'Find Facilities',  sub: 'Shelters, hospitals', href: '/facilities',       color: 'rgba(50,214,160,0.06)',  border: 'rgba(50,214,160,0.12)', accent: 'text-emerald-400' },
              { icon: MapPin,    label: 'Risk Map',         sub: 'Flood & heat layers', href: '/map',              color: 'rgba(255,181,71,0.06)',  border: 'rgba(255,181,71,0.12)', accent: 'text-amber-400' },
              { icon: Languages, label: 'AI Assistant',    sub: 'EN / हिन्दी / অসমীয়া', href: '/assistant',       color: 'rgba(129,140,248,0.06)', border: 'rgba(129,140,248,0.12)', accent: 'text-indigo-400' },
            ].map(a => (
              <Link key={a.href} to={a.href}
                className="p-4 rounded-2xl flex flex-col gap-2 group transition-all hover:scale-[1.02]"
                style={{ background: a.color, border: `1px solid ${a.border}` }}>
                <a.icon className={cn('w-5 h-5', a.accent)} />
                <div>
                  <p className="text-sm font-semibold text-white/80 group-hover:text-white transition-colors">{a.label}</p>
                  <p className="text-2xs text-white/30 mt-0.5">{a.sub}</p>
                </div>
              </Link>
            ))}
          </motion.div>

          {/* Track incident */}
          <motion.div variants={item} className="rounded-2xl p-5"
            style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(53,198,232,0.08)', backdropFilter: 'blur(16px)' }}>
            <p className="text-xs font-semibold text-white/60 mb-3 flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-cyan-400" /> Track Your Report
            </p>
            <div className="flex gap-2">
              <input value={incidentRef} onChange={e => setIncidentRef(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleTrackIncident()}
                placeholder="Reference code (CG-XXXXXXXX)"
                className="input-field flex-1 text-sm" />
              <button onClick={handleTrackIncident} disabled={!incidentRef.trim() || tracking}
                className="btn-primary text-xs py-2 px-4 disabled:opacity-50">
                {tracking ? <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" /> : 'Track'}
              </button>
            </div>
            {trackingResult && (
              <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                className="mt-3 p-3 rounded-xl text-xs"
                style={{
                  background: trackingResult.found ? 'rgba(50,214,160,0.06)' : 'rgba(255,83,100,0.06)',
                  border: `1px solid ${trackingResult.found ? 'rgba(50,214,160,0.15)' : 'rgba(255,83,100,0.15)'}`,
                  color: trackingResult.found ? 'rgba(50,214,160,0.9)' : 'rgba(255,83,100,0.8)',
                }}>
                {trackingResult.message}
              </motion.div>
            )}
          </motion.div>

          {/* Emergency contacts */}
          <motion.div variants={item} className="rounded-2xl p-5"
            style={{ background: 'rgba(255,83,100,0.06)', border: '1px solid rgba(255,83,100,0.2)' }}>
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-danger-400 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-danger-400 mb-1">Life-threatening emergency?</p>
                <p className="text-xs text-white/40 mb-3">Call official services immediately. Do not wait for a platform response.</p>
                <div className="grid grid-cols-2 gap-2">
                  {[['112','National Emergency'],['102','Ambulance'],['101','Fire Brigade'],['1916','BMC Mumbai']].map(([num, label]) => (
                    <a key={num} href={`tel:${num}`}
                      className="flex items-center gap-2 p-2.5 rounded-xl transition-all hover:scale-[1.02]"
                      style={{ background: 'rgba(255,83,100,0.08)', border: '1px solid rgba(255,83,100,0.15)' }}>
                      <Phone className="w-3.5 h-3.5 text-danger-400 flex-shrink-0" />
                      <div>
                        <p className="text-sm font-black text-danger-400">{num}</p>
                        <p className="text-2xs text-white/30">{label}</p>
                      </div>
                    </a>
                  ))}
                </div>
                <p className="text-2xs text-white/20 mt-3 italic">
                  CLIMAGUARD is not an emergency dispatch system.
                </p>
              </div>
            </div>
          </motion.div>

        </motion.div>
      </div>
    </div>
  )
}
