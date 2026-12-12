import { useRef, useEffect, lazy, Suspense } from 'react'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { motion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, MapPin, ChevronDown, Moon, Sun, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { gsap } from 'gsap'
import { cn, formatTemperature, formatPrecipitation, WEATHER_CONDITION_LABELS } from '@/lib/utils'
import { LiveWeatherPanel } from './LiveWeatherPanel'
import { WeatherParticles } from './WeatherParticles'
import type { WeatherData } from '@/types'
import { APP_NAME, APP_MOTTO, DEFAULT_CITY } from '@/lib/constants'
import { LocationButton } from '@/components/location/LocationPicker'
import { useLocationStore } from '@/stores/locationStore'

const MumbaiSkyline3D = lazy(() =>
  import('@/components/3d/MumbaiSkyline3D').then(m => ({ default: m.MumbaiSkyline3D }))
)

interface HeroSectionProps {
  weatherData: WeatherData | undefined
  isWeatherLoading: boolean
  weatherError: Error | null
  isNight: boolean
  onToggleTheme: () => void
}

export function HeroSection({
  weatherData, isWeatherLoading, weatherError, isNight, onToggleTheme,
}: HeroSectionProps) {
  const sectionRef = useRef<HTMLDivElement>(null)
  const { scrollY } = useScroll()
  const contentY  = useTransform(scrollY, [0, 600], [0, 80])
  const opacity   = useTransform(scrollY, [0, 450], [1, 0])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = gsap.context(() => {
      gsap.timeline({ delay: 0.3 })
        .fromTo('.hero-eyebrow',  { opacity: 0, y: -12 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' })
        .fromTo('.hero-headline', { opacity: 0, y: 32 },  { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' }, '-=0.2')
        .fromTo('.hero-subtext',  { opacity: 0, y: 20 },  { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out' }, '-=0.5')
        .fromTo('.hero-ctas',     { opacity: 0, y: 16 },  { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, '-=0.4')
        .fromTo('.hero-weather',  { opacity: 0, x: 24 },  { opacity: 1, x: 0, duration: 0.7, ease: 'power2.out' }, '-=0.5')
    }, sectionRef)
    return () => ctx.revert()
  }, [])

  const { location } = useLocationStore()

  // Use active location (may be GPS or manually selected)
  const activeCity = location.city
  const activeCountry = location.country !== 'India' ? `, ${location.country}` : ''

  const condition = weatherData?.observation.weatherCondition ?? 'clear'
  const obs = weatherData?.observation

  return (
    <section ref={sectionRef} className="relative min-h-screen flex flex-col overflow-hidden" id="hero"
      style={{ background: 'linear-gradient(180deg, #02050C 0%, #04080F 60%, #060C18 100%)' }}>

      {/* Grid overlay */}
      <div className="absolute inset-0 bg-grid-lines opacity-30 pointer-events-none" />

      {/* 3D skyline — full background */}
      <div className="absolute inset-0 z-0">
        {/* WebGL may be unavailable or fail — degrade to the static background, never blank the page */}
        <ErrorBoundary variant="silent" name="3D skyline">
          <Suspense fallback={null}>
            <MumbaiSkyline3D
              isNight={isNight}
              condition={condition}
              className="w-full h-full"
            />
          </Suspense>
        </ErrorBoundary>
      </div>

      {/* Rain/weather particles */}
      <WeatherParticles condition={condition} isNight={isNight} />

      {/* Gradient overlays for legibility */}
      <div className="absolute inset-0 z-10 pointer-events-none"
        style={{ background: 'linear-gradient(to right, rgba(2,5,12,0.92) 0%, rgba(2,5,12,0.5) 55%, rgba(2,5,12,0.15) 100%)' }} />
      <div className="absolute bottom-0 left-0 right-0 h-48 z-10 pointer-events-none"
        style={{ background: 'linear-gradient(to top, #02050C, transparent)' }} />

      {/* Top navigation */}
      <div className="relative z-20 flex items-center justify-between px-6 lg:px-12 pt-6">
        {/* Logo */}
        <div className="hero-eyebrow flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'rgba(53,198,232,0.1)', border: '1px solid rgba(53,198,232,0.3)', boxShadow: '0 0 16px rgba(53,198,232,0.15)' }}>
            <span className="text-cyan-400 font-black text-sm">CG</span>
          </div>
          <div>
            <span className="text-sm font-black text-white tracking-wider">{APP_NAME}</span>
            <p className="text-2xs text-cyan-400/70 leading-none mt-0.5">2.0</p>
          </div>
        </div>

        {/* Nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm text-white/50">
          {[['#flood','Flood Intel'],['#heat','Heat Intel'],['#community','Response'],['#enter','Platform']].map(([href, label]) => (
            <a key={href} href={href} className="hover:text-cyan-400 transition-colors">{label}</a>
          ))}
          <Link to="/dashboard" className="hover:text-cyan-400 transition-colors">Dashboard</Link>
        </nav>

        {/* Controls */}
        <div className="flex items-center gap-2">
          <button onClick={onToggleTheme}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-white/50 hover:text-cyan-400 transition-all"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            {isNight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isNight ? 'Night' : 'Day'}</span>
          </button>
          <Link to="/portal" className="btn-primary text-xs py-1.5 px-4 hidden sm:inline-flex">
            Citizen Portal
          </Link>
        </div>
      </div>

      {/* Main hero content */}
      <motion.div style={{ y: contentY, opacity }}
        className="relative z-20 flex-1 flex flex-col lg:flex-row items-center justify-center gap-10 lg:gap-20 px-6 lg:px-12 py-16 lg:py-0">

        {/* Left — headline */}
        <div className="flex-1 max-w-2xl text-center lg:text-left">
          {/* City chip — shows active location, click to change */}
          <div className="hero-eyebrow flex items-center gap-2 justify-center lg:justify-start mb-6">
            <LocationButton />
          </div>

          {/* Tagline */}
          <p className="hero-eyebrow section-eyebrow mb-4">{APP_MOTTO}</p>

          {/* Main headline */}
          <h1 className="hero-headline text-5xl sm:text-6xl lg:text-7xl xl:text-8xl font-black leading-[0.95] tracking-tight">
            <span className="text-gradient-white block">Understand</span>
            <span className="text-gradient-cyan block">climate risk</span>
            <span style={{ color: 'rgba(255,255,255,0.4)' }} className="block text-4xl sm:text-5xl lg:text-6xl mt-1">before it strikes.</span>
          </h1>

          {/* Supporting text */}
          <p className="hero-subtext text-base lg:text-lg text-white/50 mt-6 max-w-xl mx-auto lg:mx-0 leading-relaxed">
            CLIMAGUARD combines real-time environmental intelligence, geospatial risk mapping
            and community disaster response for Mumbai's most critical climate hazards.
          </p>

          {/* Live weather mini-strip */}
          {obs && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.2 }}
              className="hero-subtext flex items-center gap-4 mt-5 justify-center lg:justify-start"
            >
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white/80">
                <span className="text-2xl font-black tabular-nums text-gradient-heat">{Math.round(obs.temperature)}°</span>
                <span className="text-xs text-white/40 leading-tight">
                  Feels {Math.round(obs.feelsLike)}°<br />
                  {WEATHER_CONDITION_LABELS[obs.weatherCondition]}
                </span>
              </div>
              <div className="w-px h-8 bg-white/10" />
              <div className="text-xs text-white/40 space-y-0.5">
                <p>Rain: {formatPrecipitation(obs.precipitation)}/h</p>
                <p>Humidity: {Math.round(obs.humidity)}%</p>
              </div>
              <div className="flex items-center gap-1 text-2xs text-white/30">
                <Zap className="w-3 h-3 text-cyan-400" />
                Live · Open-Meteo
              </div>
            </motion.div>
          )}

          {/* CTAs */}
          <div className="hero-ctas flex flex-wrap gap-3 justify-center lg:justify-start mt-8">
            <Link to="/dashboard" className="btn-primary">
              Launch Platform
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/map" className="btn-secondary">
              Live Risk Map
            </Link>
            <Link to="/portal" className="btn-ghost text-white/50">
              Citizen Access
            </Link>
          </div>

          <p className="mt-5 text-xs text-white/25 max-w-sm mx-auto lg:mx-0">
            Risk estimates are prototype-level. Not official government warnings.
          </p>
        </div>

        {/* Right — live weather panel */}
        <div className="hero-weather w-full max-w-sm flex-shrink-0">
          <LiveWeatherPanel
            data={weatherData}
            isLoading={isWeatherLoading}
            error={weatherError}
            isNight={isNight}
          />
        </div>
      </motion.div>

      {/* Scroll indicator */}
      <motion.div style={{ opacity }}
        className="relative z-20 flex flex-col items-center pb-8 text-white/25">
        <span className="text-2xs uppercase tracking-widest mb-2">Scroll to explore</span>
        <ChevronDown className="w-5 h-5 animate-bounce" />
      </motion.div>
    </section>
  )
}
