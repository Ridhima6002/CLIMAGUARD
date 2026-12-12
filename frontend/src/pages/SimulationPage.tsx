import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion, AnimatePresence } from 'framer-motion'
import {
  FlaskConical, Play, Pause, RotateCcw, Square,
  AlertTriangle, Info, Settings, Shield, Zap
} from 'lucide-react'
import { useAppStore } from '@/stores/appStore'
import { SimulationBanner } from '@/components/ui/SimulationBanner'
import { cn } from '@/lib/utils'
import { MUMBAI_PILOT_LOCALITIES } from '@/lib/constants'

const scenarioSchema = z.object({
  name: z.string().min(3).max(100),
  hazardType: z.enum(['flood', 'heat']),
  severity: z.enum(['low', 'moderate', 'high', 'critical']),
  rainfallIntensityMmH: z.number().min(0).max(300).optional(),
  rainfallDurationHours: z.number().min(0).max(72).optional(),
  temperatureC: z.number().min(20).max(55).optional(),
  humidityPct: z.number().min(0).max(100).optional(),
  durationMinutes: z.number().min(5).max(480),
  affectedAreas: z.array(z.string()).min(1, 'Select at least one area'),
})
type ScenarioFormData = z.infer<typeof scenarioSchema>

const SEVERITY_COLORS = {
  low:      { color: '#32D6A0', bg: 'rgba(50,214,160,0.1)',  border: 'rgba(50,214,160,0.3)' },
  moderate: { color: '#FFB547', bg: 'rgba(255,181,71,0.1)',  border: 'rgba(255,181,71,0.3)' },
  high:     { color: '#FF8A00', bg: 'rgba(255,138,0,0.1)',   border: 'rgba(255,138,0,0.3)' },
  critical: { color: '#FF5364', bg: 'rgba(255,83,100,0.12)', border: 'rgba(255,83,100,0.3)' },
}

export function SimulationPage() {
  const { simulation, setSimulation, resetSimulation, setOperatingMode } = useAppStore()
  const [step, setStep] = useState<'configure' | 'running'>(!simulation.isActive ? 'configure' : 'running')

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<ScenarioFormData>({
    resolver: zodResolver(scenarioSchema),
    defaultValues: {
      hazardType: 'flood', severity: 'moderate',
      rainfallIntensityMmH: 15, rainfallDurationHours: 3,
      temperatureC: 38, humidityPct: 75,
      durationMinutes: 30, affectedAreas: [],
    },
  })

  const hazardType = watch('hazardType')
  const selectedSeverity = watch('severity')
  const selectedAreas = watch('affectedAreas') ?? []

  function onStart(data: ScenarioFormData) {
    setSimulation({
      isActive: true, status: 'running',
      scenario: {
        id: `sim-${Date.now()}`, name: data.name,
        hazardType: data.hazardType, severity: data.severity,
        rainfallIntensityMmH: data.rainfallIntensityMmH,
        rainfallDurationHours: data.rainfallDurationHours,
        temperatureC: data.temperatureC, humidityPct: data.humidityPct,
        affectedAreaIds: data.affectedAreas, durationMinutes: data.durationMinutes,
        createdBy: 'admin', createdAt: new Date().toISOString(),
      },
      startedAt: new Date().toISOString(), elapsedSeconds: 0,
    })
    setOperatingMode('simulation')
    setStep('running')
  }

  function handleReset() {
    resetSimulation()
    setOperatingMode('realtime')
    setStep('configure')
  }

  return (
    <div className="p-4 lg:p-6 space-y-5">
      {simulation.isActive && <SimulationBanner />}

      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="section-eyebrow text-2xs mb-1">Preparedness Mode</p>
          <h1 className="text-xl font-black text-white/90 flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-amber-400" /> Simulation Mode
          </h1>
          <p className="text-sm text-white/35 mt-0.5">Configure and run disaster preparedness scenarios</p>
        </div>
        {simulation.isActive && (
          <span className="text-xs font-bold text-amber-400 bg-amber-400/10 border border-amber-400/25 px-3 py-1.5 rounded-full flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            SIMULATION ACTIVE
          </span>
        )}
      </div>

      {/* Isolation notice */}
      <div className="p-4 rounded-xl" style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.15)' }}>
        <div className="flex items-start gap-3">
          <Shield className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold text-amber-400 mb-1">Simulation Isolation Requirements</p>
            <ul className="text-xs text-white/35 space-y-0.5">
              <li>· All simulated values, alerts and incidents are permanently labelled SIMULATION.</li>
              <li>· Simulated alerts are <strong>never</strong> sent through real emergency notification channels.</li>
              <li>· Simulated responders are <strong>never</strong> represented as real deployed personnel.</li>
              <li>· Simulated weather values are <strong>never</strong> mixed with real observations.</li>
            </ul>
          </div>
        </div>
      </div>

      {step === 'configure' ? (
        <form onSubmit={handleSubmit(onStart)} className="space-y-4">
          <div className="card-dark p-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-white/30 mb-4 flex items-center gap-2">
              <Settings className="w-3.5 h-3.5" /> Scenario Configuration
            </p>

            {/* Name */}
            <div className="mb-4">
              <label className="block text-xs font-semibold text-white/40 mb-1.5">Scenario Name *</label>
              <input {...register('name')} placeholder="e.g. Mumbai Monsoon Flood Drill — June 2026" className="input-field" />
              {errors.name && <p className="text-xs text-danger-400 mt-1">{errors.name.message}</p>}
            </div>

            {/* Hazard type */}
            <div className="mb-4">
              <label className="block text-xs font-semibold text-white/40 mb-1.5">Hazard Type *</label>
              <div className="grid grid-cols-2 gap-2">
                {(['flood', 'heat'] as const).map(type => (
                  <label key={type} className={cn('flex items-center gap-2 p-3 rounded-xl cursor-pointer transition-all text-sm',
                    hazardType === type ? 'text-white/80' : 'text-white/35')}
                    style={hazardType === type ? { background: 'rgba(53,198,232,0.08)', border: '1px solid rgba(53,198,232,0.25)' } : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                    <input type="radio" value={type} {...register('hazardType')} className="sr-only" />
                    <span className={cn('w-3 h-3 rounded-full border-2 flex-shrink-0', hazardType === type ? 'border-cyan-400 bg-cyan-400' : 'border-white/20')} />
                    {type === 'flood' ? '🌊 Flood' : '🌡️ Heat'}
                  </label>
                ))}
              </div>
            </div>

            {/* Severity */}
            <div className="mb-4">
              <label className="block text-xs font-semibold text-white/40 mb-1.5">Severity *</label>
              <div className="grid grid-cols-4 gap-2">
                {(['low','moderate','high','critical'] as const).map(level => {
                  const cfg = SEVERITY_COLORS[level]
                  const active = selectedSeverity === level
                  return (
                    <label key={level} className="p-2 rounded-xl cursor-pointer text-xs capitalize text-center transition-all"
                      style={active ? { color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}` } : { color: 'rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                      <input type="radio" value={level} {...register('severity')} className="sr-only" />
                      {level}
                    </label>
                  )
                })}
              </div>
            </div>

            {/* Flood-specific */}
            {hazardType === 'flood' && (
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-white/40 mb-1.5">Rainfall (mm/h)</label>
                  <input type="number" {...register('rainfallIntensityMmH', { valueAsNumber: true })} className="input-field" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/40 mb-1.5">Duration (hours)</label>
                  <input type="number" {...register('rainfallDurationHours', { valueAsNumber: true })} className="input-field" />
                </div>
              </div>
            )}

            {/* Heat-specific */}
            {hazardType === 'heat' && (
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-white/40 mb-1.5">Temperature (°C)</label>
                  <input type="number" {...register('temperatureC', { valueAsNumber: true })} className="input-field" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/40 mb-1.5">Humidity (%)</label>
                  <input type="number" {...register('humidityPct', { valueAsNumber: true })} className="input-field" />
                </div>
              </div>
            )}

            {/* Affected areas */}
            <div className="mb-4">
              <label className="block text-xs font-semibold text-white/40 mb-1.5">Affected Areas *</label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {MUMBAI_PILOT_LOCALITIES.map(loc => {
                  const sel = selectedAreas.includes(loc.id)
                  return (
                    <label key={loc.id} className="p-2 rounded-lg cursor-pointer text-xs text-center transition-all"
                      style={sel ? { color: '#FFB547', background: 'rgba(255,181,71,0.08)', border: '1px solid rgba(255,181,71,0.25)' } : { color: 'rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                      <input type="checkbox" value={loc.id} className="sr-only"
                        onChange={e => setValue('affectedAreas', e.target.checked ? [...selectedAreas, loc.id] : selectedAreas.filter((a: string) => a !== loc.id))} />
                      {loc.name}
                    </label>
                  )
                })}
              </div>
              {errors.affectedAreas && <p className="text-xs text-danger-400 mt-1">{errors.affectedAreas.message}</p>}
            </div>

            {/* Duration */}
            <div>
              <label className="block text-xs font-semibold text-white/40 mb-1.5">Simulation Duration (minutes) *</label>
              <input type="number" {...register('durationMinutes', { valueAsNumber: true })} min={5} max={480} className="input-field" />
            </div>
          </div>

          <button type="submit" className="btn-primary w-full justify-center">
            <Play className="w-4 h-4" /> Start Simulation
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          {/* Running state */}
          <div className="card-elevated p-5" style={{ border: '1px solid rgba(255,181,71,0.2)' }}>
            <div className="flex items-start justify-between mb-4 flex-wrap gap-2">
              <div>
                <p className="text-sm font-semibold text-amber-400">{simulation.scenario?.name}</p>
                <p className="text-xs text-white/35 mt-0.5 capitalize">
                  {simulation.scenario?.hazardType === 'flood' ? '🌊 Flood' : '🌡️ Heat'} · {simulation.scenario?.severity} severity
                </p>
              </div>
              <span className={cn('text-xs font-bold uppercase px-2.5 py-1 rounded-full',
                simulation.status === 'running' ? 'text-emerald-400 bg-emerald-400/10 border border-emerald-400/20' : 'text-amber-400 bg-amber-400/10 border border-amber-400/20')}>
                {simulation.status}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
              {[
                ['Hazard', simulation.scenario?.hazardType ?? '—'],
                ['Severity', simulation.scenario?.severity ?? '—'],
                ['Areas', `${simulation.scenario?.affectedAreaIds.length ?? 0} selected`],
                ['Duration', `${simulation.scenario?.durationMinutes ?? 0}m`],
              ].map(([label, value]) => (
                <div key={label} className="p-2.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                  <p className="text-2xs text-white/30">{label}</p>
                  <p className="text-xs font-semibold text-white/70 capitalize mt-0.5">{value}</p>
                </div>
              ))}
            </div>

            <div className="flex gap-2 flex-wrap">
              <button onClick={() => setSimulation({ status: simulation.status === 'paused' ? 'running' : 'paused' })}
                className="btn-secondary text-xs">
                {simulation.status === 'paused' ? <><Play className="w-3.5 h-3.5" /> Resume</> : <><Pause className="w-3.5 h-3.5" /> Pause</>}
              </button>
              <button onClick={handleReset} className="btn-danger text-xs">
                <Square className="w-3.5 h-3.5" /> End Simulation
              </button>
            </div>
          </div>

          {/* State summary */}
          <div className="card-dark p-5">
            <p className="text-xs font-semibold text-white/40 mb-3 uppercase tracking-widest">Simulation State</p>
            <div className="space-y-2.5">
              {[
                ['Simulated alerts', '0', 'Generated when scenario conditions activate thresholds'],
                ['Simulated incidents', '0', 'Incidents submitted during simulation'],
                ['Map overlay', simulation.status === 'running' ? 'Active (simulated risk)' : 'Paused'],
                ['Real data', 'Suspended — simulated values active'],
              ].map(([label, value, note]) => (
                <div key={label} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-white/50">{label}</p>
                    {note && <p className="text-2xs text-white/25">{note}</p>}
                  </div>
                  <span className="text-xs font-semibold text-white/70 flex-shrink-0">{value}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 p-3 rounded-xl" style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.15)' }}>
              <p className="text-xs text-amber-400/80">All values shown are simulated. End the simulation to return to live mode.</p>
            </div>
          </div>

          <button onClick={handleReset} className="btn-ghost text-sm flex items-center gap-2">
            <RotateCcw className="w-4 h-4" /> Reset and configure new scenario
          </button>
        </div>
      )}
    </div>
  )
}

