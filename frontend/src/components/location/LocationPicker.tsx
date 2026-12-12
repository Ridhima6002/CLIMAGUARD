/**
 * CLIMAGUARD Global Location Picker
 *
 * Modal component for:
 *  1. GPS permission and detection
 *  2. City search (global, via Open-Meteo Geocoding)
 *  3. Featured location presets
 *  4. Manual coordinate entry
 */
import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MapPin, Navigation, Search, X, ChevronRight,
  AlertTriangle, CheckCircle2, Loader2, Globe, Clock
} from 'lucide-react'
import { useLocationStore, DEFAULT_LOCATION } from '@/stores/locationStore'
import { useGpsLocation } from '@/hooks/useGpsLocation'
import {
  searchCities, parseCoordinateString, reverseGeocode,
  FEATURED_LOCATIONS, type GeocodedCity
} from '@/services/geocodingService'
import type { ResolvedLocation } from '@/stores/locationStore'
import { cn, formatTimeAgo } from '@/lib/utils'

// ── GPS status display ────────────────────────────────────────────────────────
function GpsStatusMessage({ permission, error }: { permission: string; error: string | null }) {
  if (permission === 'idle') return null
  if (permission === 'requesting' || permission === 'detecting') {
    return (
      <div className="flex items-center gap-2 p-3 rounded-xl text-xs"
        style={{ background: 'rgba(53,198,232,0.06)', border: '1px solid rgba(53,198,232,0.15)' }}>
        <Loader2 className="w-4 h-4 text-cyan-400 animate-spin flex-shrink-0" />
        <span className="text-cyan-400">
          {permission === 'requesting' ? 'Waiting for browser permission…' : 'Detecting your location…'}
        </span>
      </div>
    )
  }
  if (permission === 'success') {
    return (
      <div className="flex items-center gap-2 p-3 rounded-xl text-xs"
        style={{ background: 'rgba(50,214,160,0.06)', border: '1px solid rgba(50,214,160,0.15)' }}>
        <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
        <span className="text-emerald-400">Location detected successfully.</span>
      </div>
    )
  }
  if (error) {
    return (
      <div className="flex items-start gap-2 p-3 rounded-xl text-xs"
        style={{ background: 'rgba(255,181,71,0.06)', border: '1px solid rgba(255,181,71,0.15)' }}>
        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
        <span className="text-amber-400">{error} You can select a city below instead.</span>
      </div>
    )
  }
  return null
}

// ── Individual city result row ────────────────────────────────────────────────
function CityRow({ city, onSelect }: { city: GeocodedCity; onSelect: (c: GeocodedCity) => void }) {
  return (
    <button
      onClick={() => onSelect(city)}
      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all hover:bg-cyan-400/5 group"
    >
      <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-xs font-bold text-cyan-400"
        style={{ background: 'rgba(53,198,232,0.08)', border: '1px solid rgba(53,198,232,0.15)' }}>
        {(city.countryCode || '??').slice(0, 2).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-white/80 group-hover:text-white truncate transition-colors">{city.name}</p>
        <p className="text-xs text-white/35 truncate">
          {[city.admin1, city.country].filter(Boolean).join(', ')}
        </p>
      </div>
      <ChevronRight className="w-3.5 h-3.5 text-white/20 group-hover:text-cyan-400 transition-colors flex-shrink-0" />
    </button>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
export function LocationPicker() {
  const { location, isPickerOpen, setPickerOpen, setLocation } = useLocationStore()
  const { gpsPermission, gpsError, isLoading: gpsLoading, requestGpsLocation } = useGpsLocation()

  const [query, setQuery] = useState('')
  const [searchResults, setSearchResults] = useState<GeocodedCity[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [activeSection, setActiveSection] = useState<'search' | 'featured' | 'coordinates'>('search')
  const [coordInput, setCoordInput] = useState('')
  const [coordError, setCoordError] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Focus search on open
  useEffect(() => {
    if (isPickerOpen) {
      setTimeout(() => searchRef.current?.focus(), 100)
    } else {
      setQuery('')
      setSearchResults([])
      setCoordInput('')
      setCoordError('')
    }
  }, [isPickerOpen])

  // Debounced search
  useEffect(() => {
    clearTimeout(searchTimer.current ?? undefined)
    if (query.trim().length < 2) {
      setSearchResults([])
      return
    }
    setIsSearching(true)
    searchTimer.current = setTimeout(async () => {
      const results = await searchCities(query, 8)
      setSearchResults(results)
      setIsSearching(false)
    }, 350)
    return () => clearTimeout(searchTimer.current ?? undefined)
  }, [query])

  async function selectCity(city: GeocodedCity) {
    // Fetch the timezone for this city via Open-Meteo
    const geocoded = await reverseGeocode(city.latitude, city.longitude).catch(() => null)

    const resolved: ResolvedLocation = {
      lat: city.latitude,
      lng: city.longitude,
      city: city.name,
      state: city.admin1 || '',
      country: city.country,
      countryCode: city.countryCode,
      timezone: geocoded?.timezone || city.timezone || 'UTC',
      source: 'manual',
      resolvedAt: new Date().toISOString(),
      isApproximate: false,
    }
    setLocation(resolved)
    setPickerOpen(false)
  }

  async function handleCoordinateSubmit() {
    setCoordError('')
    const coords = parseCoordinateString(coordInput)
    if (!coords) {
      setCoordError('Invalid coordinates. Try: 19.076, 72.877 or 19°N 72°E')
      return
    }
    setIsSearching(true)
    const geocoded = await reverseGeocode(coords.lat, coords.lng)
    setIsSearching(false)

    const resolved: ResolvedLocation = {
      lat: coords.lat,
      lng: coords.lng,
      city: geocoded.city,
      state: geocoded.state,
      country: geocoded.country,
      countryCode: geocoded.countryCode,
      timezone: geocoded.timezone,
      source: 'manual',
      resolvedAt: new Date().toISOString(),
      isApproximate: geocoded.city.includes('°'),
    }
    setLocation(resolved)
    setPickerOpen(false)
  }

  // Group featured by section
  const featuredSections = Array.from(
    new Set(FEATURED_LOCATIONS.map(l => l.section))
  )

  if (!isPickerOpen) return null

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[200] flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)' }}
        onClick={() => setPickerOpen(false)}>

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 16 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="w-full max-w-lg rounded-2xl overflow-hidden"
          style={{ background: 'rgba(5,8,15,0.98)', border: '1px solid rgba(53,198,232,0.15)', boxShadow: '0 20px 60px rgba(0,0,0,0.8)', maxHeight: '85vh' }}
          onClick={e => e.stopPropagation()}
        >
          {/* Top accent line */}
          <div className="h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(53,198,232,0.6), transparent)' }} />

          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <div>
              <p className="section-eyebrow text-2xs mb-0.5">Select Location</p>
              <p className="text-sm text-white/50">Current: <span className="text-white/80 font-semibold">{location.city}{location.country ? `, ${location.country}` : ''}</span></p>
            </div>
            <button onClick={() => setPickerOpen(false)} className="btn-icon">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* GPS + tab switcher */}
          <div className="px-5 pt-4 space-y-3">
            {/* GPS button */}
            <button
              onClick={requestGpsLocation}
              disabled={gpsLoading}
              className={cn(
                'w-full flex items-center gap-3 p-3.5 rounded-xl text-sm font-semibold transition-all',
                gpsLoading ? 'opacity-60 cursor-not-allowed' : 'hover:scale-[1.01]'
              )}
              style={{ background: 'linear-gradient(135deg, rgba(53,198,232,0.1), rgba(53,198,232,0.05))', border: '1px solid rgba(53,198,232,0.25)' }}
            >
              {gpsLoading
                ? <Loader2 className="w-5 h-5 text-cyan-400 animate-spin flex-shrink-0" />
                : <Navigation className="w-5 h-5 text-cyan-400 flex-shrink-0" />}
              <div className="text-left flex-1">
                <p className="text-cyan-400">Use My Current Location</p>
                <p className="text-xs font-normal text-white/35 mt-0.5">
                  Enable location access to discover climate conditions around you
                </p>
              </div>
              {gpsPermission === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
            </button>

            {/* GPS status */}
            <GpsStatusMessage permission={gpsPermission} error={gpsError} />

            {/* Privacy note */}
            <p className="text-2xs text-white/20 flex items-start gap-1.5">
              <span className="text-cyan-400 flex-shrink-0 mt-0.5">🔒</span>
              Your location is only used to fetch weather data. Precise GPS coordinates are never stored or shared publicly.
            </p>

            {/* Tabs */}
            <div className="flex gap-1 p-1 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)' }}>
              {([
                { id: 'search',      label: 'Search Cities',  icon: Search },
                { id: 'featured',    label: 'Quick Select',   icon: Globe },
                { id: 'coordinates', label: 'Coordinates',    icon: MapPin },
              ] as const).map(tab => (
                <button key={tab.id} onClick={() => setActiveSection(tab.id)}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all',
                    activeSection === tab.id ? 'text-cyan-400 bg-cyan-400/10' : 'text-white/35 hover:text-white/60'
                  )}>
                  <tab.icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Tab content */}
          <div className="overflow-y-auto px-5 pb-5" style={{ maxHeight: '45vh' }}>

            {/* Search tab */}
            {activeSection === 'search' && (
              <div className="space-y-3 pt-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/25" />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search any city, state or country…"
                    className="input-field pl-9"
                  />
                  {isSearching && (
                    <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/25 animate-spin" />
                  )}
                </div>

                {searchResults.length > 0 ? (
                  <div className="space-y-0.5">
                    {searchResults.map(city => (
                      <CityRow key={city.id} city={city} onSelect={selectCity} />
                    ))}
                  </div>
                ) : query.trim().length >= 2 && !isSearching ? (
                  <p className="text-xs text-white/30 text-center py-4">No cities found for "{query}"</p>
                ) : query.trim().length === 0 ? (
                  <p className="text-xs text-white/20 text-center py-4">Type a city name to search worldwide</p>
                ) : null}
              </div>
            )}

            {/* Featured locations tab */}
            {activeSection === 'featured' && (
              <div className="pt-3 space-y-4">
                {featuredSections.map(section => (
                  <div key={section}>
                    <p className="text-2xs font-semibold uppercase tracking-widest text-white/25 mb-2 px-1">{section}</p>
                    <div className="space-y-0.5">
                      {FEATURED_LOCATIONS.filter(l => l.section === section).map(city => (
                        <CityRow key={city.id} city={city} onSelect={selectCity} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Coordinates tab */}
            {activeSection === 'coordinates' && (
              <div className="pt-3 space-y-3">
                <p className="text-xs text-white/35">
                  Enter latitude and longitude. The city name will be resolved automatically.
                </p>
                <input
                  value={coordInput}
                  onChange={e => setCoordInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleCoordinateSubmit()}
                  placeholder="e.g. 19.076, 72.877 or 51.5074, -0.1278"
                  className="input-field"
                />
                {coordError && (
                  <p className="text-xs text-danger-400">{coordError}</p>
                )}
                <button
                  onClick={handleCoordinateSubmit}
                  disabled={!coordInput.trim() || isSearching}
                  className="btn-primary text-sm w-full justify-center disabled:opacity-50"
                >
                  {isSearching ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Resolving…</>
                  ) : (
                    <><MapPin className="w-4 h-4" /> Set Location</>
                  )}
                </button>
                <p className="text-2xs text-white/20">
                  Supported formats: 19.076, 72.877 · 19°N 72°E · -6.2088 106.8456
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}

// ── Compact location display button (for header/navbar) ───────────────────────
export function LocationButton({ className }: { className?: string }) {
  const { location, setPickerOpen } = useLocationStore()

  const sourceIcon = location.source === 'gps'
    ? '📍'
    : location.source === 'manual'
    ? '🌍'
    : '🏙️'

  return (
    <button
      onClick={() => setPickerOpen(true)}
      className={cn(
        'flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all hover:scale-[1.02]',
        className
      )}
      style={{ background: 'rgba(53,198,232,0.06)', border: '1px solid rgba(53,198,232,0.15)' }}
      title="Change location"
    >
      <MapPin className="w-3.5 h-3.5 text-cyan-400" />
      <span className="text-white/70 font-medium truncate max-w-[140px]">
        {sourceIcon} {location.city}
        {location.country && location.country !== 'India' ? `, ${location.countryCode}` : ''}
      </span>
      <ChevronRight className="w-3 h-3 text-white/25 flex-shrink-0" />
    </button>
  )
}
