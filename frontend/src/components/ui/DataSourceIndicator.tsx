import { AlertCircle, CheckCircle2, Clock, WifiOff } from 'lucide-react'
import { cn, formatTimeAgo } from '@/lib/utils'
import type { DataSourceStatus } from '@/types'

interface DataSourceIndicatorProps {
  source: DataSourceStatus
  compact?: boolean
  className?: string
}

export function DataSourceIndicator({ source, compact = false, className }: DataSourceIndicatorProps) {
  const isLive = source.isAvailable && !source.isStale

  if (compact) {
    return (
      <span className={cn('inline-flex items-center gap-1.5 text-xs', className)}
        title={isLive ? `${source.name} — Live` : `${source.name} — ${source.isAvailable ? 'Stale' : 'Offline'}: ${source.errorMessage ?? ''}`}>
        <span className={cn(
          'w-1.5 h-1.5 rounded-full',
          isLive ? 'status-dot-live' : source.isStale ? 'status-dot-stale' : 'status-dot-offline'
        )} />
        <span className="text-white/35">
          {isLive ? 'Live' : source.isStale ? 'Stale' : 'Offline'}
        </span>
      </span>
    )
  }

  return (
    <div className={cn('flex items-start gap-3 p-3 rounded-xl', className)}
      style={{ background: 'rgba(53,198,232,0.03)', border: '1px solid rgba(53,198,232,0.08)' }}>
      <div className="mt-0.5">
        {isLive
          ? <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          : source.isStale
            ? <Clock className="w-4 h-4 text-amber-400" />
            : <WifiOff className="w-4 h-4 text-danger-400" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-white/70">{source.name}</span>
          <span className={cn(
            'text-2xs font-bold uppercase tracking-wider',
            isLive ? 'text-emerald-400' : source.isStale ? 'text-amber-400' : 'text-danger-400'
          )}>
            {isLive ? 'Live' : source.isStale ? 'Stale' : 'Offline'}
          </span>
        </div>
        {source.lastSuccessfulFetch && (
          <p className="text-2xs text-white/30 mt-0.5">
            Last update: {formatTimeAgo(source.lastSuccessfulFetch)}
          </p>
        )}
        {!source.isAvailable && source.errorMessage && (
          <p className="text-2xs text-danger-400/70 mt-0.5 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" />
            {source.errorMessage}
          </p>
        )}
      </div>
    </div>
  )
}
