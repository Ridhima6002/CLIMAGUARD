import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { CloudRain, Layers, AlertTriangle, Info, ChevronRight } from 'lucide-react'
import { useFadeInOnScroll } from '@/hooks/useScrollAnimation'
import { RiskBadge, RiskGauge, RiskMeter } from '@/components/ui/RiskBadge'
import { formatPrecipitation, cn } from '@/lib/utils'
import { PROTOTYPE_MODEL_DISCLAIMER, MUMBAI_PILOT_LOCALITIES } from '@/lib/constants'
import type { FloodRiskAssessment, WeatherObservation } from '@/types'

interface FloodIntelSectionProps {
  floodRisk: FloodRiskAssessment | null
  observation: WeatherObservation | null
  isNight: boolean
}

export function FloodIntelSection({ floodRisk, observation, isNight }: FloodIntelSectionProps) {
  const sectionRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start end', 'end start'] })
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '-15%'])
  const contentOpacity = useTransform(scrollYProgress, [0, 0.2, 0.8, 1], [0, 1, 1, 0])

  const headerRef = useFadeInOnScroll({ y: 40, duration: 0.8 })
  const cardsRef  = useFadeInOnScroll({ y: 30, duration: 0.7, stagger: 0.1 })

  return (
    <section ref={sectionRef} id="flood" className="relative min-h-screen py-24 overflow-hidden">
      {/* Background */}
      <motion.div
        style={{ y: bgY, background: 'linear-gradient(180deg, #030A18 0%, #040D22 50%, #040F28 100%)' }}
        className="absolute inset-0 w-full h-[115%]" />

      {/* Grid overlay */}
      <div className="absolute inset-0 bg-grid-lines opacity-25 pointer-events-none" />

      {/* Cyan ambient glow */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-64 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse, rgba(53,198,232,0.07) 0%, transparent 70%)', filter: 'blur(40px)' }} />

      {/* Rain visual layer */}
      <div className="absolute inset-0 opacity-10 pointer-events-none" aria-hidden="true">
        <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          {Array.from({ length: 20 }, (_, i) => (
            <line key={i} x1={`${(i * 5.5) % 100}%`} y1="0" x2={`${((i * 5.5) - 1) % 100}%`} y2="25%"
              stroke="#35C6E8" strokeWidth="1" opacity="0.4" />
          ))}
        </svg>
      </div>

      {/* Bottom fade */}
      <div className="absolute bottom-0 left-0 right-0 h-32 pointer-events-none"
        style={{ background: 'linear-gradient(to top, #02050C, transparent)' }} />

      <motion.div style={{ opacity: contentOpacity }} className="relative z-10 container-platform">
        {/* Header */}
        <div ref={headerRef} className="max-w-3xl mb-14">
          <div className="flex items-center gap-2 mb-4">
            <CloudRain className="w-5 h-5 text-cyan-400" />
            <span className="section-eyebrow">Flood Intelligence</span>
          </div>
          <h2 className="text-4xl sm:text-5xl font-black text-white/90 leading-tight">
            Urban flood risk,
            <br />
            <span className="text-gradient-cyan">continuously assessed.</span>
          </h2>
          <p className="text-base text-white/40 mt-5 max-w-xl leading-relaxed">
            CLIMAGUARD monitors rainfall, drainage and terrain to estimate urban flood risk
            across Mumbai's neighbourhoods. Risk scores update with live weather data.
          </p>
          <p className="disclaimer mt-4 max-w-xl">{PROTOTYPE_MODEL_DISCLAIMER} Street-level flooding cannot be detected from weather data alone.</p>
        </div>

        {/* Cards */}
        <div ref={cardsRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          {/* Current risk */}
          <div className="rounded-2xl p-5" style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(53,198,232,0.1)', backdropFilter: 'blur(16px)' }}>
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="section-eyebrow text-2xs mb-1">Overall Flood Risk</p>
                <p className="text-xs text-white/35">Mumbai · Current estimate</p>
              </div>
              {floodRisk && <RiskBadge level={floodRisk.overallRisk.level} size="sm" />}
            </div>
            {floodRisk ? (
              <>
                <div className="flex items-center gap-5 mb-4">
                  <RiskGauge score={floodRisk.overallRisk.value} size={80} />
                  <div>
                    <p className="text-3xl font-black tabular-nums text-white/90">
                      {floodRisk.overallRisk.value}
                      <span className="text-sm text-white/30">/100</span>
                    </p>
                    <p className="text-xs text-white/30 mt-0.5">Confidence: {Math.round(floodRisk.overallRisk.confidence * 100)}%</p>
                    <p className="text-xs text-amber-400 mt-0.5">Prototype estimate</p>
                  </div>
                </div>
                <RiskMeter score={floodRisk.overallRisk.value} label="Risk score" />
              </>
            ) : (
              <div className="skeleton h-24 rounded-xl" />
            )}
          </div>

          {/* Rainfall inputs */}
          <div className="rounded-2xl p-5" style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(53,198,232,0.08)', backdropFilter: 'blur(16px)' }}>
            <p className="section-eyebrow text-2xs mb-4">Rainfall Inputs</p>
            <div className="space-y-3">
              {[
                { label: '1-hour precipitation', value: observation ? formatPrecipitation(observation.precipitation) : '—', note: 'Observed (Open-Meteo)', tag: 'Live' },
                { label: '24-hour accumulation', value: observation ? formatPrecipitation(observation.precipitation24h ?? 0) : '—', note: 'Observed', tag: 'Live' },
                { label: 'Forecast rainfall', value: floodRisk ? formatPrecipitation(floodRisk.forecastRainfallMm) : '—', note: '6h ahead estimate', tag: 'Forecast' },
              ].map(r => (
                <div key={r.label} className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-white/50">{r.label}</p>
                    <p className="text-2xs text-white/25">{r.note}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-semibold tabular-nums text-white/80">{r.value}</p>
                    <span className={cn('text-2xs', r.tag === 'Live' ? 'text-emerald-400' : 'text-amber-400')}>{r.tag}</span>
                  </div>
                </div>
              ))}
            </div>
            {floodRisk && (
              <div className="mt-4 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                <p className="text-xs text-white/35">Rainfall score: <span className="font-semibold tabular-nums text-cyan-400">{Math.round(floodRisk.rainfallScore)}/100</span></p>
                <p className="text-xs text-white/25">Weight: 60% of risk calculation</p>
              </div>
            )}
          </div>

          {/* Model formula */}
          <div className="rounded-2xl p-5" style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(53,198,232,0.08)', backdropFilter: 'blur(16px)' }}>
            <p className="section-eyebrow text-2xs mb-4">Risk Model</p>
            <div className="rounded-xl p-3 font-mono text-xs text-cyan-400/80 leading-relaxed"
              style={{ background: 'rgba(2,5,12,0.8)', border: '1px solid rgba(53,198,232,0.1)' }}>
              <p className="text-white/25 mb-1">// Prototype model v0.1</p>
              <p>FloodRisk =</p>
              <p className="pl-3">(0.6 × RainfallScore)</p>
              <p className="pl-3">+ (0.4 × VulnerabilityScore)</p>
              <p className="mt-2 text-white/25">// Scale: 0–100</p>
              <p className="text-white/25">// Low ≤30 · Mod ≤60</p>
              <p className="text-white/25">// High ≤80 · Critical 81+</p>
            </div>
            <div className="mt-3 p-2.5 rounded-xl" style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.12)' }}>
              <p className="text-xs text-amber-400/80">Vulnerability uses placeholder value until GIS layers are loaded.</p>
            </div>
          </div>
        </div>

        {/* Pilot localities */}
        <div className="rounded-2xl p-5 mb-6" style={{ background: 'rgba(5,8,15,0.7)', border: '1px solid rgba(53,198,232,0.07)', backdropFilter: 'blur(12px)' }}>
          <div className="flex items-start justify-between mb-4 flex-wrap gap-2">
            <div>
              <p className="section-eyebrow text-2xs mb-0.5">Mumbai Pilot Localities</p>
              <p className="text-xs text-white/30">Research candidate areas — locality risk will populate when GIS layers are loaded</p>
            </div>
            <span className="text-xs text-white/25 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" /> GIS data pending
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {MUMBAI_PILOT_LOCALITIES.map(loc => (
              <div key={loc.id} className="p-2.5 rounded-xl text-center" style={{ background: 'rgba(53,198,232,0.03)', border: '1px solid rgba(53,198,232,0.07)' }}>
                <p className="text-xs font-semibold text-white/60">{loc.name}</p>
                <p className="text-2xs text-white/25 mt-0.5">Research</p>
                <div className="mt-2 h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }} />
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </section>
  )
}
