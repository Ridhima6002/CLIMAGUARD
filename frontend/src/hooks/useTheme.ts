import { useEffect } from 'react'
import { useAppStore } from '@/stores/appStore'

export function useTheme() {
  const { dayNightMode, resolvedTheme, setDayNightMode, refreshResolvedTheme } = useAppStore()

  // Auto-refresh theme every 5 minutes when in auto mode
  useEffect(() => {
    if (dayNightMode !== 'auto') return

    refreshResolvedTheme()

    const interval = setInterval(() => {
      refreshResolvedTheme()
    }, 5 * 60 * 1000)

    return () => clearInterval(interval)
  }, [dayNightMode, refreshResolvedTheme])

  // Apply theme to document on mount and when theme changes
  useEffect(() => {
    if (resolvedTheme === 'night') {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
  }, [resolvedTheme])

  return {
    dayNightMode,
    resolvedTheme,
    isNight: resolvedTheme === 'night',
    setDayNightMode,
  }
}
