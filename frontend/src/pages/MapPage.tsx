import { useRef, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Layers, CloudRain, Thermometer, FileText, Building2,
  Info, AlertTriangle, MapPin, ChevronRight, X, Zap
} from 'lucide-react'
import { useWeather } from '@/hooks/useWeather'
import { useAppStore } from '@/stores/appStore'
import { computeFloodRisk, computeHeatRisk } from '@/services/riskEngine'
import { RiskBadge, RiskMeter } from '@/components/ui/RiskBadge'
import { formatTemperature, formatPrecipitation, cn } from '@/lib/utils'
import { DEFAULT_CITY, MUMBAI_PILOT_LOCALITIES } from '@/lib/constants'

type LayerType = 'flood' | 'heat' | 'incidents' | 'facilities'

const LAYER_CONFIG = {
  flood:     { label: 'Flood Risk', icon: CloudRain,    color: 'text-cyan-400',    accent: 'rgba(53,198,232,0.3)' },
  heat:      { label: 'Heat Risk',  icon: Thermometer,  color: 'text-amber-400',   accent: 'rgba(255,181,71,0.3)' },
  incidents: { label: 'Incidents',  icon: FileText,     color: 'text-orange-400',  accent: 'rgba(255,138,0,0.3)' },
  facilities:{ label: 'Facilities', icon: Building2,    color: 'text-emerald-400', accent: 'rgba(50,214,160,0.3)' },
} as const

export function MapPage() {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const [mapLoaded, setMapLoaded] = useState(false)
  const [mapError, setMapError] = useState<string | null>(null)
  const [activeLayer, setActiveLayer] = useState<LayerType>('flood')
  const [selectedLocality, setSelectedLocality] = useState<string | null>(null)
  const { setActiveMapLayer } = useAppStore()

  const { data: weatherData } = useWeather({
    lat: DEFAULT_CITY.coordinates.lat,
    lng: DEFAULT_CITY.coordinates.lng,
  })

  const observation = weatherData?.observation ?? null
  const floodRisk = observation ? computeFloodRisk('mumbai-city', 'Mumbai', observation) : null
  const heatRisk  = observation ? computeHeatRisk('mumbai-city', 'Mumbai', observation)  : null

  const selectedLocalityData = MUMBAI_PILOT_LOCALITIES.find(l => l.id === selectedLocality)

  useEffect(() => {
    if (!mapContainerRef.current) return
    let map: any

    async function initMap() {
      try {
        const maplibregl = await import('maplibre-gl')
        const ML = maplibregl.default

        map = new ML.Map({
          container: mapContainerRef.current!,
          style: {
            version: 8,
            sources: {
              osm: {
                type: 'raster',
                tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
                tileSize: 256,
                attribution: '© OpenStreetMap contributors',
              },
            },
            layers: [{
              id: 'osm-layer',
              type: 'raster',
              source: 'osm',
              paint: {
                'raster-opacity': 0.75,
                'raster-saturation': -0.5,
                'raster-brightness-min': 0,
                'raster-brightness-max': 0.4,
                'raster-contrast': 0.1,
              },
            }],
            glyphs: 'https://fonts.openmaptiles.org/{fontstack}/{range}.pbf',
          },
          center: [DEFAULT_CITY.coordinates.lng, DEFAULT_CITY.coordinates.lat],
          zoom: 11.5,
        })

        const mapInstance = map as InstanceType<typeof ML.Map>

        mapInstance.on('load', () => {
          setMapLoaded(true)

          // Add locality markers with premium styling
          MUMBAI_PILOT_LOCALITIES.forEach((loc) => {
            const el = document.createElement('div')
            el.className = 'relative cursor-pointer group'
            el.innerHTML = `
              <div style="
                width:12px; height:12px; border-radius:50%;
                background: rgba(53,198,232,0.9);
                border: 2px solid rgba(53,198,232,1);
                box-shadow: 0 0 12px rgba(53,198,232,0.6);
                transition: all 0.2s;
              " class="locality-dot"></div>
              <div style="
                position:absolute; bottom:16px; left:50%; transform:translateX(-50%);
                background: rgba(5,8,15,0.9); border:1px solid rgba(53,198,232,0.3);
                color: rgba(255,255,255,0.8); font-size:10px; padding:3px 8px; border-radius:6px;
                white-space:nowrap; backdrop-filter:blur(8px); pointer-events:none;
                opacity:0; transition:opacity 0.15s;
              " class="locality-label">${loc.name}</div>
            `
            el.addEventListener('mouseenter', () => {
              const label = el.querySelector('.locality-label') as HTMLElement
              if (label) label.style.opacity = '1'
            })
            el.addEventListener('mouseleave', () => {
              const label = el.querySelector('.locality-label') as HTMLElement
              if (label) label.style.opacity = '0'
            })
            el.addEventListener('click', () => setSelectedLocality(id => id === loc.id ? null : loc.id))

            new ML.Marker({ element: el })
              .setLngLat([loc.lng, loc.lat])
              .addTo(mapInstance)
          })
        })

        mapInstance.on('error', (e: any) => {
          setMapError(`Map error: ${e.error?.message ?? 'Unknown error'}`)
        })
      } catch (err) {
        setMapError(err instanceof Error ? err.message : 'Unable to load map')
      }
    }

    initMap()
    return () => { try { map?.remove() } catch {} }
  }, [])

  function handleLayerChange(layer: LayerType) {
    setActiveLayer(layer)
    setActiveMapLayer(layer)
  }

  return (
    <div className="relative h-full flex flex-col" style={{ background: '#02050C' }}>
      {/* Map canvas */}
      <div ref={mapContainerRef} className="flex-1" />

      {/* Loading overlay */}
      {!mapLoaded && !mapError && (
        <div className="absolute inset-0 flex items-center justify-center z-20"
          style={{ background: 'rgba(2,5,12,0.9)' }}>
          <div className="text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-full border-2 border-cyan-400/20 border-t-cyan-400 animate-spin" />
            <p className="text-sm text-white/50">Loading map…</p>
          </div>
        </div>
      )}

      {/* Error overlay */}
      {mapError && (
        <div className="absolute inset-0 flex items-center justify-center z-20 p-4"
          style={{ background: 'rgba(2,5,12,0.9)' }}>
          <div className="card-dark p-6 max-w-sm text-center space-y-3">
            <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
            <p className="text-sm font-semibold text-white/80">Map unavailable</p>
            <p className="text-xs text-white/40">{mapError}</p>
          </div>
        </div>
      )}

      {/* ── UI overlays ── */}

      {/* Layer selector — top left */}
      <div className="absolute top-4 left-4 z-20 space-y-1.5">
        <div className="rounded-xl overflow-hidden" style={{ background: 'rgba(2,5,12,0.85)', border: '1px solid rgba(53,198,232,0.1)', backdropFilter: 'blur(16px)' }}>
          <div className="px-3 py-2 border-b" style={{ borderColor: 'rgba(53,198,232,0.08)' }}>
            <p className="text-2xs font-semibold uppercase tracking-widest text-white/30 flex items-center gap-1.5">
              <Layers className="w-3 h-3" /> Layers
            </p>
          </div>
          {(Object.entries(LAYER_CONFIG) as [LayerType, typeof LAYER_CONFIG[LayerType]][]).map(([id, cfg]) => (
            <button key={id} onClick={() => handleLayerChange(id)}
              className={cn(
                'flex items-center gap-2 w-full px-3 py-2.5 text-xs font-medium transition-all',
                activeLayer === id ? cfg.color : 'text-white/40 hover:text-white/70'
              )}
              style={activeLayer === id ? { background: `${cfg.accent.replace('0.3', '0.08')}` } : {}}>
              <cfg.icon className="w-3.5 h-3.5" />
              {cfg.label}
              {activeLayer === id && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full" style={{ background: cfg.accent.replace('0.3', '1') }} />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Risk summary — top right */}
      <div className="absolute top-4 right-4 z-20 w-52">
        <div className="rounded-xl p-4 space-y-3" style={{ background: 'rgba(2,5,12,0.85)', border: '1px solid rgba(53,198,232,0.1)', backdropFilter: 'blur(16px)' }}>
          <p className="text-2xs font-semibold uppercase tracking-widest text-white/30">Current Risk · Mumbai</p>
          {floodRisk ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-cyan-400">
                  <CloudRain className="w-3.5 h-3.5" /> Flood
                </span>
                <RiskBadge level={floodRisk.overallRisk.level} size="sm" showScore score={floodRisk.overallRisk.value} />
              </div>
              <RiskMeter score={floodRisk.overallRisk.value} />
            </div>
          ) : <div className="skeleton h-10" />}

          {heatRisk ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-amber-400">
                  <Thermometer className="w-3.5 h-3.5" /> Heat
                </span>
                <RiskBadge level={heatRisk.overallRisk.level} size="sm" showScore score={heatRisk.overallRisk.value} />
              </div>
              <RiskMeter score={heatRisk.overallRisk.value} />
            </div>
          ) : null}

          {observation && (
            <div className="pt-2 text-xs text-white/35"
              style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
              {formatTemperature(observation.temperature)} · {formatPrecipitation(observation.precipitation)}/h
            </div>
          )}
        </div>
      </div>

      {/* Attribution — bottom left */}
      <div className="absolute bottom-4 left-4 z-20">
        <div className="px-3 py-1.5 rounded-lg text-2xs text-white/25"
          style={{ background: 'rgba(2,5,12,0.7)', backdropFilter: 'blur(8px)' }}>
          © OpenStreetMap contributors · Risk: Prototype estimate only
        </div>
      </div>

      {/* Pilot localities panel — bottom right */}
      <div className="absolute bottom-4 right-4 z-20 w-52">
        <div className="rounded-xl overflow-hidden" style={{ background: 'rgba(2,5,12,0.85)', border: '1px solid rgba(53,198,232,0.1)', backdropFilter: 'blur(16px)' }}>
          <div className="px-3 py-2 border-b" style={{ borderColor: 'rgba(53,198,232,0.08)' }}>
            <p className="text-2xs font-semibold uppercase tracking-widest text-white/30 flex items-center gap-1.5">
              <MapPin className="w-3 h-3" /> Pilot Areas
            </p>
          </div>
          {MUMBAI_PILOT_LOCALITIES.map((loc) => (
            <button key={loc.id} onClick={() => setSelectedLocality(id => id === loc.id ? null : loc.id)}
              className={cn(
                'flex items-center justify-between w-full px-3 py-2 text-xs transition-all',
                selectedLocality === loc.id ? 'text-cyan-400 bg-cyan-400/5' : 'text-white/40 hover:text-white/70'
              )}>
              <span>{loc.name}</span>
              <span className="text-2xs text-white/20">Research</span>
            </button>
          ))}
          <div className="px-3 py-2 text-2xs text-white/20 italic"
            style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
            GIS layers pending
          </div>
        </div>
      </div>

      {/* Locality detail panel */}
      <AnimatePresence>
        {selectedLocality && selectedLocalityData && (
          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.2 }}
            className="absolute top-4 right-60 mr-2 z-20 w-64"
          >
            <div className="rounded-xl p-4" style={{ background: 'rgba(2,5,12,0.92)', border: '1px solid rgba(53,198,232,0.15)', backdropFilter: 'blur(20px)' }}>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm font-bold text-white/90">{selectedLocalityData.name}</p>
                  <p className="text-2xs text-white/35">Research candidate area</p>
                </div>
                <button onClick={() => setSelectedLocality(null)} className="btn-icon w-7 h-7">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="p-2.5 rounded-lg" style={{ background: 'rgba(53,198,232,0.05)', border: '1px solid rgba(53,198,232,0.1)' }}>
                  <p className="text-white/40 mb-1">Flood susceptibility</p>
                  <p className="text-white/60 italic">GIS data not yet loaded. Ward boundaries and risk layers pending.</p>
                </div>
                <div className="p-2.5 rounded-lg" style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.1)' }}>
                  <p className="text-white/40 mb-1">Heat vulnerability</p>
                  <p className="text-white/60 italic">Satellite LST and NDVI data not yet loaded.</p>
                </div>
                <p className="flex items-start gap-1.5 text-white/25">
                  <Info className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-cyan-400" />
                  These areas are research candidates, not pre-verified risk zones.
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
