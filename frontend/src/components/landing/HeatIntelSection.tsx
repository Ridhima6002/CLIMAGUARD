import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { Thermometer, AlertTriangle, Info } from 'lucide-react'
import { useFadeInOnScroll } from '@/hooks/useScrollAnimation'
import { RiskBadge, RiskGauge, RiskMeter } from '@/components/ui/RiskBadge'
import { formatTemperature, formatHumidity } from '@/lib/utils'
import { computeHeatIndex } from '@/services/riskEngine'
import { PROTOTYPE_MODEL_DISCLAIMER } from '@/lib/constants'
import type { HeatRiskAssessment, WeatherObservation } from '@/types'

interface HeatIntelSectionProps {
  heatRisk: HeatRiskAssessment | null
  observation: WeatherObservation | null
  isNight: boolean
}

export function HeatIntelSection({ heatRisk, observation }: HeatIntelSectionProps) {
  const sectionRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start end', 'end start'] })
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '-15%'])
  const contentOpacity = useTransform(scrollYProgress, [0, 0.2, 0.8, 1], [0, 1, 1, 0])
  const headerRef = useFadeInOnScroll({ y: 40 })
  const cardsRef  = useFadeInOnScroll({ y: 30, stagger: 0.1 })
  const heatIndex = observation ? computeHeatIndex(observation.temperature, observation.humidity) : null

  return (
    <section ref={sectionRef} id="heat" className="relative min-h-screen py-24 overflow-hidden">
      <motion.div
        style={{ y: bgY, background: 'linear-gradient(180deg, #100500 0%, #1A0800 50%, #220B00 100%)' }}
        className="absolute inset-0 w-full h-[115%]" />

      <div className="absolute inset-0 bg-grid-lines opacity-15 pointer-events-none" />

      {/* Warm glows */}
      <div className="absolute top-1/2 left-1/4 w-96 h-96 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(255,138,0,0.08) 0%, transparent 70%)', filter: 'blur(60px)' }} />
      <div className="absolute top-1/3 right-1/4 w-64 h-64 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(255,83,100,0.05) 0%, transparent 70%)', filter: 'blur(50px)' }} />

      <div className="absolute bottom-0 left-0 right-0 h-32 pointer-events-none"
        style={{ background: 'linear-gradient(to top, #02050C, transparent)' }} />

      <motion.div style={{ opacity: contentOpacity }} className="relative z-10 container-platform">
        {/* Header */}
        <div ref={headerRef} className="max-w-3xl mb-14">
          <div className="flex items-center gap-2 mb-4">
            <Thermometer className="w-5 h-5 text-amber-400" />
            <span className="section-eyebrow" style={{ color: '#FFB547', textShadow: '0 0 12px rgba(255,181,71,0.5)' }}>Heat Intelligence</span>
          </div>
          <h2 className="text-4xl sm:text-5xl font-black text-white/90 leading-tight">
            Extreme heat, tracked
            <br />
            <span className="text-gradient-heat">across the city.</span>
          </h2>
          <p className="text-base text-white/40 mt-5 max-w-xl leading-relaxed">
            CLIMAGUARD monitors air temperature, humidity and apparent temperature to assess
            heat stress risk. Urban heat island effects are tracked where satellite data is available.
          </p>
        </div>

        {/* Cards */}
        <div ref={cardsRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          {/* Heat risk */}
          <div className="rounded-2xl p-5" style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(255,181,71,0.1)', backdropFilter: 'blur(16px)' }}>
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="text-2xs font-semibold uppercase tracking-widest mb-1" style={{ color: '#FFB547', textShadow: '0 0 8px rgba(255,181,71,0.4)' }}>Heat Risk</p>
                <p className="text-xs text-white/35">Mumbai · Current estimate</p>
              </div>
              {heatRisk && <RiskBadge level={heatRisk.overallRisk.level} size="sm" />}
            </div>
            {heatRisk ? (
              <>
                <div className="flex items-center gap-5 mb-4">
                  <RiskGauge score={heatRisk.overallRisk.value} size={80} />
                  <div>
                    <p className="text-3xl font-black tabular-nums text-white/90">
                      {heatRisk.overallRisk.value}<span className="text-sm text-white/30">/100</span>
                    </p>
                    <p className="text-xs text-amber-400 mt-0.5">Prototype estimate</p>
                  </div>
                </div>
                <RiskMeter score={heatRisk.overallRisk.value} label="Heat risk score" />
              </>
            ) : (
              <div className="skeleton h-24 rounded-xl" />
            )}
          </div>

          {/* Temperature breakdown */}
          <div className="rounded-2xl p-5" style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(255,138,0,0.08)', backdropFilter: 'blur(16px)' }}>
            <p className="text-2xs font-semibold uppercase tracking-widest text-white/30 mb-4">Temperature Inputs</p>
            <div className="space-y-3">
              {[
                { label: 'Air temperature (2m)', value: observation ? formatTemperature(observation.temperature) : '—', note: 'Near-surface, observed', color: 'text-amber-400' },
                { label: 'Feels like', value: observation ? formatTemperature(observation.feelsLike) : '—', note: 'Apparent temperature', color: 'text-orange-400' },
                { label: 'Heat index', value: heatIndex !== null ? formatTemperature(heatIndex) : '—', note: 'Steadman approx. (≥27°C, ≥40%RH)', color: 'text-red-400' },
                { label: 'Humidity', value: observation ? formatHumidity(observation.humidity) : '—', note: 'Relative humidity', color: 'text-blue-400' },
              ].map(r => (
                <div key={r.label} className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-white/50">{r.label}</p>
                    <p className="text-2xs text-white/25">{r.note}</p>
                  </div>
                  <p className={`text-sm font-semibold tabular-nums flex-shrink-0 ${r.color}`}>{r.value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* LST disclaimer */}
          <div className="rounded-2xl p-5" style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(255,83,100,0.08)', backdropFilter: 'blur(16px)' }}>
            <p className="text-2xs font-semibold uppercase tracking-widest text-white/30 mb-4">Satellite LST</p>
            <div className="p-3 rounded-xl mb-3" style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.15)' }}>
              <p className="text-xs font-semibold text-amber-400 mb-1 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> LST ≠ Air Temperature
              </p>
              <p className="text-xs text-white/35 leading-relaxed">
                Land Surface Temperature is satellite-measured surface temperature. It can be 20–40°C higher than air temperature over urban surfaces in direct sunlight.
              </p>
            </div>
            <p className="text-xs text-white/25">LST not currently loaded. Requires NASA Earthdata or NRSC access.</p>
            <div className="mt-3 p-2.5 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <p className="text-xs text-white/30">Future: Landsat 8/9 TIR · Sentinel-3 SLSTR · MODIS LST · NDVI</p>
            </div>
          </div>
        </div>

        <p className="disclaimer">{PROTOTYPE_MODEL_DISCLAIMER}</p>
      </motion.div>
    </section>
  )
}
