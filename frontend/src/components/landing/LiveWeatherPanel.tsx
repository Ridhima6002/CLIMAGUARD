import {
  Thermometer, Droplets, Wind, Eye, Gauge, Sunrise, Sunset,
  AlertTriangle, CloudRain, Zap
} from 'lucide-react'
import { cn, formatTemperature, formatHumidity, formatWindSpeed, formatPrecipitation, formatTimeAgo, WEATHER_CONDITION_LABELS } from '@/lib/utils'
import { windDirectionLabel } from '@/services/weatherService'
import type { WeatherData } from '@/types'

interface LiveWeatherPanelProps {
  data: WeatherData | undefined
  isLoading: boolean
  error: Error | null
  isNight: boolean
  className?: string
}

export function LiveWeatherPanel({ data, isLoading, error, isNight, className }: LiveWeatherPanelProps) {
  if (isLoading) {
    return (
      <div className={cn('rounded-2xl p-5 space-y-3', className)}
        style={{ background: 'rgba(10,18,32,0.7)', border: '1px solid rgba(53,198,232,0.1)', backdropFilter: 'blur(20px)' }}>
        {[...Array(6)].map((_, i) => (
          <div key={i} className="skeleton h-8 rounded-lg" />
        ))}
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className={cn('rounded-2xl p-5', className)}
        style={{ background: 'rgba(10,18,32,0.7)', border: '1px solid rgba(255,181,71,0.2)', backdropFilter: 'blur(20px)' }}>
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold text-amber-400">Weather data unavailable</p>
            <p className="text-xs text-white/40 mt-1">{error?.message ?? 'Unable to retrieve current conditions.'}</p>
            <p className="text-xs text-white/30 mt-0.5">Source: Open-Meteo</p>
          </div>
        </div>
      </div>
    )
  }

  const obs = data.observation
  const conditionLabel = WEATHER_CONDITION_LABELS[obs.weatherCondition]

  return (
    <div className={cn('rounded-2xl overflow-hidden', className)}
      style={{
        background: 'rgba(5,8,15,0.75)',
        border: '1px solid rgba(53,198,232,0.12)',
        backdropFilter: 'blur(24px)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.6), 0 0 0 1px rgba(53,198,232,0.05) inset',
      }}>

      {/* Top accent line */}
      <div className="h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(53,198,232,0.5), transparent)' }} />

      <div className="p-5">
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="section-eyebrow text-2xs">
                {isNight ? 'Night Conditions' : 'Current Conditions'}
              </span>
              {obs.isStale ? (
                <span className="text-2xs text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="w-2.5 h-2.5" /> Stale
                </span>
              ) : (
                <span className="flex items-center gap-1 text-2xs text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full status-dot-live inline-block" />
                  Live
                </span>
              )}
            </div>
            <p className="text-xs text-white/35 mt-0.5">
              Mumbai · {formatTimeAgo(obs.observedAt)}
            </p>
          </div>
          <span className="text-2xs text-white/25 text-right">Open-Meteo<br/>free public API</span>
        </div>

        {/* Big temperature */}
        <div className="flex items-end gap-4 mb-5">
          <div>
            <div className="flex items-start gap-1">
              <span className="text-6xl font-black tabular-nums leading-none"
                style={{ color: '#fff', textShadow: '0 0 30px rgba(255,181,71,0.3)' }}>
                {Math.round(obs.temperature)}
              </span>
              <span className="text-2xl text-white/30 font-normal mt-2">°C</span>
            </div>
            <p className="text-sm text-white/40 mt-1">Feels like {formatTemperature(obs.feelsLike)}</p>
            <p className="text-sm text-white/50">{conditionLabel}</p>
          </div>
          {(obs.weatherCondition === 'rain' || obs.weatherCondition === 'heavy_rain') && (
            <div className="flex flex-col items-center ml-auto">
              <CloudRain className="w-10 h-10 text-cyan-400/60" />
              {obs.precipitation > 0 && (
                <span className="text-xs text-cyan-400 font-semibold tabular-nums mt-1">
                  {formatPrecipitation(obs.precipitation)}/h
                </span>
              )}
            </div>
          )}
          {obs.weatherCondition === 'thunderstorm' && (
            <Zap className="w-10 h-10 text-amber-400/60 ml-auto" />
          )}
        </div>

        {/* Metrics grid */}
        <div className="grid grid-cols-2 gap-2">
          {[
            { icon: Droplets, label: 'Humidity', value: formatHumidity(obs.humidity) },
            { icon: Wind, label: 'Wind', value: `${formatWindSpeed(obs.windSpeed)} ${windDirectionLabel(obs.windDirection)}` },
            { icon: CloudRain, label: 'Rain (1h)', value: formatPrecipitation(obs.precipitation) },
            { icon: Gauge, label: 'Pressure', value: `${Math.round(obs.pressure)} hPa` },
            { icon: Eye, label: 'Visibility', value: `${obs.visibility.toFixed(1)} km` },
            { icon: Thermometer, label: 'Dew Point', value: formatTemperature(obs.dewPoint) },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-2 p-2.5 rounded-xl"
              style={{ background: 'rgba(53,198,232,0.04)', border: '1px solid rgba(53,198,232,0.07)' }}>
              <Icon className="w-3.5 h-3.5 text-cyan-400/50 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-2xs text-white/35">{label}</p>
                <p className="text-sm font-semibold tabular-nums text-white/80 leading-tight">{value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Sunrise / sunset */}
        {obs.sunrise && obs.sunset && (
          <div className="flex items-center justify-between mt-3 pt-3"
            style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <div className="flex items-center gap-1.5 text-xs text-white/35">
              <Sunrise className="w-3.5 h-3.5 text-amber-400/60" />
              <span>{obs.sunrise.split('T')[1]?.slice(0, 5) ?? '—'}</span>
            </div>
            <span className="text-2xs text-white/20">IST · UTC+5:30</span>
            <div className="flex items-center gap-1.5 text-xs text-white/35">
              <span>{obs.sunset.split('T')[1]?.slice(0, 5) ?? '—'}</span>
              <Sunset className="w-3.5 h-3.5 text-orange-400/60" />
            </div>
          </div>
        )}

        {/* Stale warning */}
        {obs.isStale && (
          <div className="mt-3 pt-3 flex items-start gap-2"
            style={{ borderTop: '1px solid rgba(255,181,71,0.1)' }}>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-amber-400/80">
              Showing last known data. Live fetch failed. Values may not reflect current conditions.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
