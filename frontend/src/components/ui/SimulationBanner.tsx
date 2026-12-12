import { FlaskConical, AlertTriangle } from 'lucide-react'

/**
 * SIMULATION ACTIVE banner.
 * Fixed to top. Cannot be dismissed. Always visible during simulation.
 * Uses a warning-stripe pattern to maximise visibility.
 */
export function SimulationBanner() {
  return (
    <div
      role="alert"
      aria-label="Simulation mode is active. All data shown is simulated."
      className="fixed top-0 left-0 right-0 z-[100] simulation-banner"
    >
      <FlaskConical className="w-3.5 h-3.5" />
      <span className="font-black tracking-widest text-xs uppercase">SIMULATION MODE ACTIVE</span>
      <span className="opacity-70 font-normal text-xs hidden sm:inline">
        — All values, alerts and incidents are simulated. Not real operational data.
      </span>
      <AlertTriangle className="w-3.5 h-3.5" />
    </div>
  )
}
