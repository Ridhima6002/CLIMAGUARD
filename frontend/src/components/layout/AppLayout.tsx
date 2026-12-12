import { Link, Outlet, useLocation, Navigate } from 'react-router-dom'
import {
  LayoutDashboard, Map, AlertTriangle, Users, FileText,
  Building2, FlaskConical, BarChart3, Settings, Bell,
  User, Moon, Sun, Menu, X, LogIn, LogOut, Shield,
  ChevronRight, MessageSquare
} from 'lucide-react'
import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { cn } from '@/lib/utils'
import { useTheme } from '@/hooks/useTheme'
import { useAppStore } from '@/stores/appStore'
import { useAuthStore } from '@/stores/authStore'
import { SimulationBanner } from '@/components/ui/SimulationBanner'
import { LocationButton } from '@/components/location/LocationPicker'
import { APP_NAME, APP_MOTTO } from '@/lib/constants'
import { ErrorBoundary } from '@/components/ErrorBoundary'

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  badge?: string
  section?: string
}

const NAV_SECTIONS = [
  {
    section: 'Monitor',
    items: [
      { href: '/dashboard',  label: 'Command Centre', icon: LayoutDashboard },
      { href: '/map',        label: 'Live Risk Map',  icon: Map },
      { href: '/analytics',  label: 'Analytics',      icon: BarChart3 },
    ],
  },
  {
    section: 'Response',
    items: [
      { href: '/alerts',     label: 'Alerts',         icon: AlertTriangle },
      { href: '/incidents',  label: 'Incidents',      icon: FileText },
      { href: '/responders', label: 'Responders',     icon: Shield },
    ],
  },
  {
    section: 'Platform',
    items: [
      { href: '/facilities', label: 'Facilities',     icon: Building2 },
      { href: '/assistant',  label: 'AI Assistant',   icon: MessageSquare },
      { href: '/simulation', label: 'Simulation',     icon: FlaskConical },
    ],
  },
]

const PUBLIC_PAGES = ['/map', '/facilities']

export function AppLayout() {
  const location = useLocation()
  const { isNight, dayNightMode, setDayNightMode } = useTheme()
  const { simulation, operatingMode } = useAppStore()
  const { user, isAuthenticated, logout } = useAuthStore()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  const isPublicPage = PUBLIC_PAGES.some(p => location.pathname.startsWith(p))
  if (!isAuthenticated && !isPublicPage) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  const currentLabel = NAV_SECTIONS.flatMap(s => s.items).find(
    n => location.pathname === n.href || (n.href !== '/dashboard' && location.pathname.startsWith(n.href))
  )?.label ?? 'Platform'

  return (
    <div className={cn('flex h-screen overflow-hidden bg-[var(--bg-primary)]', isNight ? 'dark' : '')}>
      {simulation.isActive && <SimulationBanner />}

      {/* ── Premium sidebar ── */}
      <motion.aside
        animate={{ width: collapsed ? 68 : 240 }}
        transition={{ duration: 0.25, ease: 'easeInOut' }}
        className={cn(
          'hidden lg:flex flex-col flex-shrink-0 relative z-30',
          'border-r border-[var(--border)]',
          simulation.isActive ? 'mt-10' : '',
        )}
        style={{ background: 'rgba(5, 8, 15, 0.95)', backdropFilter: 'blur(20px)' }}
      >
        {/* Cyan accent line at top */}
        <div className="absolute top-0 left-0 right-0 h-px"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(53,198,232,0.6), transparent)' }} />

        {/* Logo */}
        <div className={cn(
          'flex items-center border-b border-[var(--border)] flex-shrink-0 h-16',
          collapsed ? 'px-3 justify-center' : 'px-4 gap-3'
        )}>
          <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 relative"
            style={{
              background: 'linear-gradient(135deg, rgba(53,198,232,0.2), rgba(53,198,232,0.05))',
              border: '1px solid rgba(53,198,232,0.3)',
              boxShadow: '0 0 16px rgba(53,198,232,0.15)'
            }}>
            <span className="text-cyan-400 font-black text-sm">CG</span>
          </div>
          <AnimatePresence>
            {!collapsed && (
              <motion.div
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.15 }}
                className="flex-1 min-w-0"
              >
                <p className="text-sm font-bold text-[var(--text-primary)] tracking-wider leading-none">{APP_NAME}</p>
                <p className="text-2xs text-[var(--text-muted)] mt-0.5 truncate">{APP_MOTTO}</p>
              </motion.div>
            )}
          </AnimatePresence>
          {/* Collapse toggle */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={cn('btn-icon flex-shrink-0', collapsed && 'mx-auto')}
            title={collapsed ? 'Expand' : 'Collapse'}
          >
            <ChevronRight className={cn('w-3.5 h-3.5 transition-transform duration-200', !collapsed && 'rotate-180')} />
          </button>
        </div>

        {/* Operating mode badge */}
        <AnimatePresence>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mx-3 mt-3 mb-1"
            >
              <div className={cn(
                'flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold',
                operatingMode === 'simulation'
                  ? 'bg-amber-400/10 text-amber-400 border border-amber-400/20'
                  : 'bg-emerald-400/5 text-emerald-400 border border-emerald-400/15'
              )}>
                <span className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  operatingMode === 'simulation' ? 'bg-amber-400 animate-pulse' : 'status-dot-live'
                )} />
                {operatingMode === 'simulation' ? 'SIMULATION ACTIVE' : 'LIVE OPERATIONAL'}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
          {NAV_SECTIONS.map(({ section, items }) => (
            <div key={section}>
              <AnimatePresence>
                {!collapsed && (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="px-3 mb-1 text-2xs font-semibold uppercase tracking-[0.15em] text-[var(--text-muted)]"
                  >
                    {section}
                  </motion.p>
                )}
              </AnimatePresence>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const isActive = location.pathname === item.href ||
                    (item.href !== '/dashboard' && location.pathname.startsWith(item.href))
                  return (
                    <li key={item.href}>
                      <Link
                        to={item.href}
                        title={collapsed ? item.label : undefined}
                        className={cn(
                          'nav-item w-full',
                          isActive && 'active',
                          collapsed && 'justify-center px-0'
                        )}
                      >
                        <item.icon className="w-4 h-4 flex-shrink-0" />
                        <AnimatePresence>
                          {!collapsed && (
                            <motion.span
                              initial={{ opacity: 0, x: -4 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.12 }}
                              className="flex-1 truncate"
                            >
                              {item.label}
                            </motion.span>
                          )}
                        </AnimatePresence>
                        {item.href === '/simulation' && simulation.isActive && !collapsed && (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse ml-auto" />
                        )}
                        {isActive && collapsed && (
                          <span className="absolute right-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-l bg-cyan-400" />
                        )}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}

          {/* Secondary links */}
          <div className={cn('pt-2 border-t border-[var(--border)]', collapsed ? 'flex flex-col items-center gap-1' : 'space-y-0.5')}>
            <Link to="/portal" title="Citizen Portal" className={cn('nav-item w-full', collapsed && 'justify-center px-0')}>
              <User className="w-4 h-4" />
              <AnimatePresence>
                {!collapsed && (
                  <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                    Citizen Portal
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>
            <Link to="/settings" title="Settings" className={cn('nav-item w-full', collapsed && 'justify-center px-0')}>
              <Settings className="w-4 h-4" />
              <AnimatePresence>
                {!collapsed && (
                  <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                    Settings
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>
          </div>
        </nav>

        {/* Footer — user + theme */}
        <div className="border-t border-[var(--border)] p-2 flex-shrink-0 space-y-1">
          {/* Theme toggle */}
          <button
            onClick={() => setDayNightMode(dayNightMode === 'night' ? 'day' : 'night')}
            title={isNight ? 'Day mode' : 'Night mode'}
            className={cn('nav-item w-full', collapsed && 'justify-center px-0')}
          >
            {isNight
              ? <Sun className="w-4 h-4 text-amber-400 flex-shrink-0" />
              : <Moon className="w-4 h-4 text-indigo-400 flex-shrink-0" />}
            <AnimatePresence>
              {!collapsed && (
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                  {isNight ? 'Day Mode' : 'Night Mode'}
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          {/* User chip */}
          {isAuthenticated && user ? (
            <div className={cn('flex items-center gap-2 px-2 py-2', collapsed && 'justify-center')}>
              <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-xs text-cyan-400"
                style={{ background: 'rgba(53,198,232,0.1)', border: '1px solid rgba(53,198,232,0.25)' }}>
                {user.displayName?.charAt(0).toUpperCase() ?? '?'}
              </div>
              <AnimatePresence>
                {!collapsed && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{user.displayName}</p>
                    <p className="text-2xs text-[var(--text-muted)] capitalize">{user.role}</p>
                  </motion.div>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {!collapsed && (
                  <motion.button
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    onClick={logout}
                    className="btn-icon flex-shrink-0 text-danger-400 hover:bg-danger-400/10"
                    title="Sign out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Link to="/login" className={cn('nav-item w-full text-cyan-400', collapsed && 'justify-center px-0')}>
              <LogIn className="w-4 h-4 flex-shrink-0" />
              <AnimatePresence>
                {!collapsed && (
                  <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                    Sign in
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>
          )}
        </div>
      </motion.aside>

      {/* ── Mobile drawer ── */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: -260 }} animate={{ x: 0 }} exit={{ x: -260 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className={cn(
                'fixed inset-y-0 left-0 z-50 w-64 flex flex-col lg:hidden',
                'border-r border-[var(--border)]',
                simulation.isActive && 'top-10'
              )}
              style={{ background: 'rgba(5, 8, 15, 0.98)', backdropFilter: 'blur(24px)' }}
            >
              <div className="flex items-center gap-3 px-4 py-4 border-b border-[var(--border)]">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ background: 'rgba(53,198,232,0.1)', border: '1px solid rgba(53,198,232,0.3)' }}>
                  <span className="text-cyan-400 font-black text-sm">CG</span>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-[var(--text-primary)]">{APP_NAME}</p>
                  <p className="text-2xs text-[var(--text-muted)]">{APP_MOTTO}</p>
                </div>
                <button onClick={() => setSidebarOpen(false)} className="btn-icon">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-4">
                {NAV_SECTIONS.map(({ section, items }) => (
                  <div key={section}>
                    <p className="px-3 mb-1 text-2xs font-semibold uppercase tracking-[0.15em] text-[var(--text-muted)]">{section}</p>
                    <ul className="space-y-0.5">
                      {items.map(item => {
                        const isActive = location.pathname === item.href ||
                          (item.href !== '/dashboard' && location.pathname.startsWith(item.href))
                        return (
                          <li key={item.href}>
                            <Link to={item.href} onClick={() => setSidebarOpen(false)} className={cn('nav-item w-full', isActive && 'active')}>
                              <item.icon className="w-4 h-4 flex-shrink-0" />
                              <span>{item.label}</span>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </nav>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ── Main content area ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top header bar */}
        <header
          className={cn(
            'flex items-center gap-3 px-4 h-14 flex-shrink-0 relative z-20',
            'border-b border-[var(--border)]',
            simulation.isActive && 'mt-10'
          )}
          style={{ background: 'rgba(5, 8, 15, 0.9)', backdropFilter: 'blur(20px)' }}
        >
          {/* Mobile hamburger */}
          <button onClick={() => setSidebarOpen(true)} className="btn-icon lg:hidden">
            <Menu className="w-4 h-4" />
          </button>

          {/* Breadcrumb */}
          <div className="flex items-center gap-2">
            <span className="text-2xs text-[var(--text-muted)] hidden sm:inline">CLIMAGUARD</span>
            <ChevronRight className="w-3 h-3 text-[var(--text-muted)] hidden sm:block" />
            <span className="text-sm font-semibold text-[var(--text-primary)]">{currentLabel}</span>
          </div>

          {/* Location button */}
          <LocationButton className="hidden sm:flex" />

          <div className="flex-1" />

          {/* Live indicator */}
          {operatingMode === 'simulation' ? (
            <span className="text-xs font-bold text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <FlaskConical className="w-3 h-3" />
              <span className="hidden sm:inline">SIMULATION</span>
            </span>
          ) : (
            <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
              <span className="status-dot-live w-1.5 h-1.5 rounded-full" />
              <span className="hidden sm:inline">LIVE</span>
            </span>
          )}

          {/* Notifications */}
          <button className="btn-icon relative">
            <Bell className="w-4 h-4" />
          </button>

          {/* Settings or sign-in */}
          {isAuthenticated ? (
            <Link to="/settings" className="btn-icon">
              <Settings className="w-4 h-4" />
            </Link>
          ) : (
            <Link to="/login" className="btn-primary text-xs py-1.5 px-3">
              <Shield className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign in</span>
            </Link>
          )}
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          {/* Page-level boundary keeps the sidebar/header visible if a page crashes */}
          <ErrorBoundary variant="page" name={currentLabel} resetKeys={[location.pathname]}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
