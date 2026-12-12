import { Sun, Moon, Monitor, Bell, Shield, Database, Info, LogOut, Check, MapPin, MessageSquare } from 'lucide-react'
import { useTheme } from '@/hooks/useTheme'
import { useAuth } from '@/hooks/useAuth'
import { useAppStore } from '@/stores/appStore'
import { cn } from '@/lib/utils'
import { APP_NAME, APP_VERSION } from '@/lib/constants'
import type { DayNightMode } from '@/types'
import { TelegramStatusPanel } from '@/components/telegram/TelegramStatusPanel'
import { LocationButton } from '@/components/location/LocationPicker'
import { useLocationStore } from '@/stores/locationStore'

export function SettingsPage() {
  const { dayNightMode, setDayNightMode } = useTheme()
  const { user, logout } = useAuth()
  const { operatingMode } = useAppStore()
  const { location } = useLocationStore()

  const THEME_OPTIONS: { value: DayNightMode; label: string; sub: string; icon: typeof Sun }[] = [
    { value: 'day',   label: 'Day',   sub: 'Light atmosphere',                 icon: Sun },
    { value: 'night', label: 'Night', sub: 'Command-centre dark mode',         icon: Moon },
    { value: 'auto',  label: 'Auto',  sub: 'Follows Mumbai local time (UTC+5:30)', icon: Monitor },
  ]

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-2xl">
      <div>
        <p className="section-eyebrow text-2xs mb-1">Configuration</p>
        <h1 className="text-xl font-black text-white/90">Settings</h1>
        <p className="text-sm text-white/35 mt-0.5">Platform preferences and account</p>
      </div>

      {/* Account */}
      {user && (
        <Section title="Account" icon={Shield}>
          <div className="p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center font-black text-lg text-cyan-400"
              style={{ background: 'rgba(53,198,232,0.1)', border: '1px solid rgba(53,198,232,0.25)' }}>
              {user.displayName.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-white/80">{user.displayName}</p>
              <p className="text-xs text-white/35">{user.email}</p>
              <p className="text-xs text-cyan-400 capitalize mt-0.5">{user.role}</p>
            </div>
            <button onClick={logout} className="btn-danger text-xs py-1.5 px-3">
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </Section>
      )}

      {/* Theme */}
      <Section title="Appearance" icon={Sun}>
        <div className="p-4 space-y-3">
          <p className="text-xs text-white/30 mb-3">
            Visual theme for the platform. Auto mode adapts to Mumbai's local time. This setting has no effect on risk calculations.
          </p>
          <div className="space-y-2">
            {THEME_OPTIONS.map(opt => (
              <label key={opt.value} className={cn(
                'flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all',
                dayNightMode === opt.value
                  ? 'border-cyan-400/30' : 'border-white/06 hover:border-white/12'
              )}
                style={dayNightMode === opt.value ? { background: 'rgba(53,198,232,0.06)' } : { background: 'rgba(255,255,255,0.02)' }}>
                <input type="radio" name="theme" value={opt.value} checked={dayNightMode === opt.value}
                  onChange={() => setDayNightMode(opt.value)} className="sr-only" />
                <opt.icon className={cn('w-4 h-4', dayNightMode === opt.value ? 'text-cyan-400' : 'text-white/25')} />
                <div className="flex-1">
                  <p className={cn('text-sm', dayNightMode === opt.value ? 'text-white/80 font-medium' : 'text-white/40')}>{opt.label}</p>
                  <p className="text-xs text-white/25">{opt.sub}</p>
                </div>
                {dayNightMode === opt.value && <Check className="w-4 h-4 text-cyan-400" />}
              </label>
            ))}
          </div>
        </div>
      </Section>

      {/* Notifications */}
      <Section title="Notifications" icon={Bell}>
        <div className="p-4">
          <div className="flex items-start gap-3 p-3 rounded-xl"
            style={{ background: 'rgba(53,198,232,0.04)', border: '1px solid rgba(53,198,232,0.1)' }}>
            <Info className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white/70">In-app notifications</p>
              <p className="text-xs text-white/35 mt-0.5">Push, SMS and WhatsApp channels are planned for Phase 7. In-app alert delivery is active.</p>
            </div>
          </div>
        </div>
      </Section>

      {/* Location */}
      <Section title="Location" icon={MapPin}>
        <div className="p-4 space-y-3">
          <p className="text-xs text-white/30">
            Your selected location controls weather data, risk calculations, and map view across all platform modules.
          </p>
          <div className="p-3 rounded-xl space-y-2"
            style={{ background: 'rgba(53,198,232,0.05)', border: '1px solid rgba(53,198,232,0.12)' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-white/80">{location.city}{location.country ? `, ${location.country}` : ''}</p>
                <p className="text-xs text-white/35 mt-0.5">
                  {location.lat.toFixed(4)}°, {location.lng.toFixed(4)}° · {location.timezone}
                </p>
                <p className="text-2xs text-white/20 mt-0.5 capitalize">
                  Source: {location.source}{location.isApproximate ? ' (approximate)' : ''}
                </p>
              </div>
              <LocationButton className="text-xs" />
            </div>
          </div>
          <p className="text-2xs text-white/20 italic">
            🔒 Precise GPS coordinates are stored at city-level only. Location is never shared without your consent.
          </p>
        </div>
      </Section>

      {/* Telegram */}
      <Section title="Telegram Bot" icon={MessageSquare}>
        <div className="p-4">
          <TelegramStatusPanel />
        </div>
      </Section>

      {/* Data sources */}
      <Section title="Data Sources" icon={Database}>
        <div className="p-4 space-y-2">
          {[
            { name: 'Open-Meteo', status: 'Active', note: 'Free public API — no key required' },
            { name: 'IMD (India Met Dept)', status: 'Not configured', note: 'Requires authorisation. Set IMD_API_KEY in .env' },
            { name: 'NASA Earthdata', status: 'Not configured', note: 'Registration at urs.earthdata.nasa.gov' },
            { name: 'NRSC / NDEM', status: 'Not configured', note: 'Set NRSC_API_KEY in .env' },
            { name: 'OpenStreetMap', status: 'Active', note: 'Public tiles — no key required' },
          ].map(src => (
            <div key={src.name} className="flex items-start justify-between gap-3 p-3 rounded-xl"
              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div>
                <p className="text-xs font-semibold text-white/60">{src.name}</p>
                <p className="text-2xs text-white/25">{src.note}</p>
              </div>
              <span className={cn('text-2xs font-semibold flex-shrink-0', src.status === 'Active' ? 'text-emerald-400' : 'text-white/25')}>
                {src.status}
              </span>
            </div>
          ))}
        </div>
      </Section>

      {/* About */}
      <Section title="About" icon={Info}>
        <div className="p-4 space-y-2 text-xs text-white/35">
          <p>{APP_NAME} v{APP_VERSION}</p>
          <p>Pilot city: Mumbai, Maharashtra, India</p>
          <p>Operating mode: <span className="capitalize">{operatingMode}</span></p>
          <p>Risk model: Rule-based prototype v0.1 (unvalidated)</p>
          <div className="mt-3 p-3 rounded-xl italic text-white/20"
            style={{ background: 'rgba(255,181,71,0.04)', border: '1px solid rgba(255,181,71,0.1)' }}>
            Risk assessments are prototype-level estimates. Not validated scientific predictions or official government warnings.
          </div>
        </div>
      </Section>
    </div>
  )
}

function Section({ title, icon: Icon, children }: { title: string; icon: typeof Sun; children: React.ReactNode }) {
  return (
    <div className="card-dark overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', background: 'rgba(255,255,255,0.02)' }}>
        <Icon className="w-4 h-4 text-cyan-400" />
        <span className="text-sm font-semibold text-white/70">{title}</span>
      </div>
      {children}
    </div>
  )
}
