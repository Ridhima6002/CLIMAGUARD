import { useWeather } from '@/hooks/useWeather'
import { useTheme } from '@/hooks/useTheme'
import { useAppStore } from '@/stores/appStore'
import { computeFloodRisk, computeHeatRisk } from '@/services/riskEngine'
import { HeroSection } from '@/components/landing/HeroSection'
import { FloodIntelSection } from '@/components/landing/FloodIntelSection'
import { HeatIntelSection } from '@/components/landing/HeatIntelSection'
import { CommunitySection } from '@/components/landing/CommunitySection'
import { EnterPlatformSection } from '@/components/landing/EnterPlatformSection'
import { SimulationBanner } from '@/components/ui/SimulationBanner'
import { DEFAULT_CITY } from '@/lib/constants'

export function LandingPage() {
  const { resolvedTheme, isNight, dayNightMode, setDayNightMode } = useTheme()
  const { simulation } = useAppStore()
  const { data: weatherData, isLoading, error } = useWeather({
    lat: DEFAULT_CITY.coordinates.lat,
    lng: DEFAULT_CITY.coordinates.lng,
  })

  // Compute risk assessments from live weather
  const observation = weatherData?.observation ?? null

  const floodRisk = observation
    ? computeFloodRisk('mumbai-city', 'Mumbai', observation, weatherData?.hourlyForecast?.[5]?.precipitation ?? 0)
    : null

  const heatRisk = observation
    ? computeHeatRisk('mumbai-city', 'Mumbai', observation)
    : null

  // Toggle between day/night
  function handleToggleTheme() {
    if (dayNightMode === 'auto') {
      // If auto, switch to explicit opposite of current
      setDayNightMode(isNight ? 'day' : 'night')
    } else if (dayNightMode === 'day') {
      setDayNightMode('night')
    } else {
      setDayNightMode('day')
    }
  }

  return (
    <div className={`min-h-screen ${isNight ? 'dark' : ''}`}>
      {/* Simulation banner — always at top if active */}
      {simulation.isActive && <SimulationBanner />}

      <main className={simulation.isActive ? 'pt-10' : ''}>
        {/* Scene 1: Hero — The City */}
        <HeroSection
          weatherData={weatherData}
          isWeatherLoading={isLoading}
          weatherError={error}
          isNight={isNight}
          onToggleTheme={handleToggleTheme}
        />

        {/* Scene 2: Flood Intelligence */}
        <FloodIntelSection
          floodRisk={floodRisk}
          observation={observation}
          isNight={isNight}
        />

        {/* Scene 3: Heat Intelligence */}
        <HeatIntelSection
          heatRisk={heatRisk}
          observation={observation}
          isNight={isNight}
        />

        {/* Scene 4: Community Response */}
        <CommunitySection />

        {/* Scene 5: Enter CLIMAGUARD */}
        <EnterPlatformSection />
      </main>
    </div>
  )
}
