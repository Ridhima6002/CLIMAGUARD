import { cn } from '@/lib/utils'
import type { RiskLevel } from '@/types'

// ── Visual config ─────────────────────────────────────────────────────────────
const LEVEL_CONFIG: Record<RiskLevel, {
  color: string
  glow: string
  bg: string
  border: string
  dot: string
  label: string
  hex: string
}> = {
  low: {
    color: 'text-emerald-400',
    glow: 'rgba(50, 214, 160, 0.4)',
    bg: 'bg-emerald-400/10',
    border: 'border-emerald-400/25',
    dot: 'bg-emerald-400',
    label: 'Low',
    hex: '#32D6A0',
  },
  moderate: {
    color: 'text-amber-400',
    glow: 'rgba(255, 181, 71, 0.4)',
    bg: 'bg-amber-400/10',
    border: 'border-amber-400/25',
    dot: 'bg-amber-400',
    label: 'Moderate',
    hex: '#FFB547',
  },
  high: {
    color: 'text-orange-400',
    glow: 'rgba(255, 138, 0, 0.4)',
    bg: 'bg-orange-400/10',
    border: 'border-orange-400/25',
    dot: 'bg-orange-400',
    label: 'High',
    hex: '#FF8A00',
  },
  critical: {
    color: 'text-danger-400',
    glow: 'rgba(255, 83, 100, 0.5)',
    bg: 'bg-danger-400/10',
    border: 'border-danger-400/25',
    dot: 'bg-danger-400',
    label: 'Critical',
    hex: '#FF5364',
  },
}

const SIZE_CLASSES = {
  sm: 'text-2xs px-2 py-0.5 gap-1',
  md: 'text-xs px-2.5 py-1 gap-1.5',
  lg: 'text-sm px-3 py-1.5 gap-2',
}

const DOT_SIZE_CLASSES = {
  sm: 'w-1.5 h-1.5',
  md: 'w-2 h-2',
  lg: 'w-2.5 h-2.5',
}

// ── RiskBadge ─────────────────────────────────────────────────────────────────
interface RiskBadgeProps {
  level: RiskLevel
  score?: number
  size?: 'sm' | 'md' | 'lg'
  showScore?: boolean
  className?: string
}

export function RiskBadge({ level, score, size = 'md', showScore = false, className }: RiskBadgeProps) {
  const cfg = LEVEL_CONFIG[level]
  const isCritical = level === 'critical'

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border font-semibold tracking-wide',
        cfg.color, cfg.bg, cfg.border,
        SIZE_CLASSES[size],
        isCritical && 'animate-pulse-soft',
        className
      )}
      style={{ textShadow: `0 0 10px ${cfg.glow}` }}
    >
      <span className={cn(
        'rounded-full flex-shrink-0',
        cfg.dot,
        DOT_SIZE_CLASSES[size],
        isCritical ? 'animate-pulse' : ''
      )}
        style={{ boxShadow: `0 0 6px ${cfg.hex}` }}
      />
      {cfg.label}
      {showScore && score !== undefined && (
        <span className="tabular-nums opacity-70 ml-0.5">({score})</span>
      )}
    </span>
  )
}

// ── RiskGauge — premium arc gauge ────────────────────────────────────────────
interface RiskGaugeProps {
  score: number
  size?: number
  className?: string
  showLabel?: boolean
}

export function RiskGauge({ score, size = 64, className, showLabel = false }: RiskGaugeProps) {
  const level: RiskLevel = score <= 30 ? 'low' : score <= 60 ? 'moderate' : score <= 80 ? 'high' : 'critical'
  const cfg = LEVEL_CONFIG[level]

  const radius = (size - 10) / 2
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (score / 100) * circumference

  return (
    <div
      className={cn('relative flex items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.05)"
          strokeWidth="5"
        />
        {/* Progress */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={cfg.hex}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{
            transition: 'stroke-dashoffset 0.9s cubic-bezier(0.23, 1, 0.32, 1)',
            filter: `drop-shadow(0 0 6px ${cfg.hex}80)`,
          }}
        />
      </svg>
      <div className="absolute text-center">
        <span
          className="font-black tabular-nums leading-none"
          style={{
            fontSize: size * 0.22,
            color: cfg.hex,
            textShadow: `0 0 12px ${cfg.glow}`,
          }}
        >
          {Math.round(score)}
        </span>
      </div>
    </div>
  )
}

// ── RiskMeter — horizontal meter bar ─────────────────────────────────────────
interface RiskMeterProps {
  score: number
  label?: string
  className?: string
}

export function RiskMeter({ score, label, className }: RiskMeterProps) {
  const level: RiskLevel = score <= 30 ? 'low' : score <= 60 ? 'moderate' : score <= 80 ? 'high' : 'critical'
  const cfg = LEVEL_CONFIG[level]

  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <div className="flex items-center justify-between text-xs">
          <span className="text-[var(--text-muted)]">{label}</span>
          <span className={cn('font-semibold tabular-nums', cfg.color)}>{score}</span>
        </div>
      )}
      <div className="risk-bar-track">
        <div
          className="risk-bar-fill"
          style={{
            width: `${score}%`,
            background: `linear-gradient(90deg, ${cfg.hex}99, ${cfg.hex})`,
            boxShadow: `0 0 8px ${cfg.glow}`,
          }}
        />
      </div>
    </div>
  )
}
