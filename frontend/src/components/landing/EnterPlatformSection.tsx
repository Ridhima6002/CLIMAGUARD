import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { Link } from 'react-router-dom'
import { ArrowRight, LayoutDashboard, User, Shield, BarChart3, FlaskConical, Zap } from 'lucide-react'
import { useFadeInOnScroll } from '@/hooks/useScrollAnimation'
import { APP_NAME, APP_MOTTO, APP_TAGLINE } from '@/lib/constants'

const portals = [
  {
    icon: User, title: 'Citizen Portal',
    desc: 'Check local risk, find facilities, submit reports, track incidents. No registration required.',
    href: '/portal', color: '#35C6E8', border: 'rgba(53,198,232,0.2)', bg: 'rgba(53,198,232,0.05)',
  },
  {
    icon: LayoutDashboard, title: 'Command Centre',
    desc: 'Live monitoring, alert management, incident review, responder coordination.',
    href: '/dashboard', color: '#FFB547', border: 'rgba(255,181,71,0.2)', bg: 'rgba(255,181,71,0.05)', badge: 'Login required',
  },
  {
    icon: Shield, title: 'Responder Portal',
    desc: 'View assignments, accept incidents, update progress, report completion.',
    href: '/responders', color: '#32D6A0', border: 'rgba(50,214,160,0.2)', bg: 'rgba(50,214,160,0.05)', badge: 'Login required',
  },
  {
    icon: BarChart3, title: 'Research & Analytics',
    desc: 'Historical data, risk model analysis, model performance, authorised exports.',
    href: '/analytics', color: '#FF8A00', border: 'rgba(255,138,0,0.2)', bg: 'rgba(255,138,0,0.05)', badge: 'Login required',
  },
]

export function EnterPlatformSection() {
  const sectionRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start end', 'end start'] })
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '-15%'])

  const headerRef = useFadeInOnScroll({ y: 40 })
  const portalRef = useFadeInOnScroll({ y: 30, stagger: 0.08 })

  return (
    <section ref={sectionRef} id="enter" className="relative min-h-screen py-20 overflow-hidden"
      style={{ background: '#02050C' }}>
      <div className="absolute inset-0 bg-grid-lines opacity-25 pointer-events-none" />
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-96 h-96 rounded-full" style={{ background: 'radial-gradient(circle, rgba(53,198,232,0.06) 0%, transparent 70%)', filter: 'blur(60px)' }} />
      </div>

      <div className="relative z-10 container-platform">
        {/* Logo + header */}
        <div ref={headerRef} className="text-center max-w-3xl mx-auto mb-16">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6"
            style={{ background: 'rgba(53,198,232,0.08)', border: '1px solid rgba(53,198,232,0.25)', boxShadow: '0 0 32px rgba(53,198,232,0.15)' }}>
            <span className="text-cyan-400 font-black text-xl">CG</span>
          </div>
          <h2 className="text-5xl sm:text-6xl font-black text-gradient-cyan mb-4">{APP_NAME}</h2>
          <p className="text-sm uppercase tracking-[0.3em] text-white/25 mb-4">{APP_TAGLINE}</p>
          <p className="text-xl font-semibold text-white/50">{APP_MOTTO}</p>
        </div>

        {/* Portal cards */}
        <div ref={portalRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
          {portals.map((portal) => (
            <Link key={portal.href} to={portal.href}
              className="flex flex-col gap-4 p-6 rounded-2xl transition-all group hover:translate-y-[-2px]"
              style={{ background: portal.bg, border: `1px solid ${portal.border}` }}>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ background: `${portal.color}18`, border: `1px solid ${portal.color}30` }}>
                <portal.icon className="w-5 h-5" style={{ color: portal.color }} />
              </div>
              <div className="flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white/80 group-hover:text-white transition-colors">{portal.title}</h3>
                  {'badge' in portal && portal.badge && (
                    <span className="text-2xs text-white/20 bg-white/5 px-1.5 py-0.5 rounded flex-shrink-0">{portal.badge}</span>
                  )}
                </div>
                <p className="text-xs text-white/35 mt-2 leading-relaxed">{portal.desc}</p>
              </div>
              <div className="flex items-center gap-1 text-xs font-medium opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ color: portal.color }}>
                Enter <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          ))}
        </div>

        {/* Simulation callout */}
        <div className="max-w-2xl mx-auto text-center rounded-2xl p-6"
          style={{ background: 'rgba(255,181,71,0.05)', border: '1px solid rgba(255,181,71,0.15)' }}>
          <div className="flex items-center justify-center gap-2 mb-3">
            <FlaskConical className="w-5 h-5 text-amber-400" />
            <span className="text-sm font-semibold text-amber-400">Simulation Mode</span>
          </div>
          <p className="text-xs text-white/35 leading-relaxed mb-4">
            Run end-to-end disaster preparedness scenarios. All simulated data is permanently labelled and never reaches real emergency channels.
          </p>
          <Link to="/simulation" className="btn-secondary text-xs inline-flex">
            <FlaskConical className="w-3.5 h-3.5" /> Launch Simulation
          </Link>
        </div>
      </div>
    </section>
  )
}
