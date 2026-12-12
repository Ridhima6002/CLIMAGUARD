import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { Users, Building2, Stethoscope, Droplet, Wind, ArrowRight, Shield, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useFadeInOnScroll } from '@/hooks/useScrollAnimation'

const FACILITY_TYPES = [
  { type: 'shelter',  label: 'Shelters',     icon: Building2,   color: '#35C6E8' },
  { type: 'hospital', label: 'Hospitals',    icon: Stethoscope, color: '#FF5364' },
  { type: 'water',    label: 'Water Points', icon: Droplet,     color: '#1CAFD2' },
  { type: 'cooling',  label: 'Cooling',      icon: Wind,        color: '#32D6A0' },
  { type: 'relief',   label: 'Relief',       icon: Users,       color: '#FFB547' },
  { type: 'resp',     label: 'Responders',   icon: Shield,      color: '#FF8A00' },
]

const WORKFLOW = [
  { n: '01', title: 'Citizens report incidents', desc: 'Submit flooding, waterlogging, medical emergencies and other events directly from the citizen portal. No registration required.', color: '#35C6E8' },
  { n: '02', title: 'Authorities review and assign', desc: 'Authority dashboard shows all reports. Administrators validate, prioritise and assign verified responders.', color: '#FFB547' },
  { n: '03', title: 'Responders accept and act', desc: 'Responders see assigned incidents, explicitly accept, then update progress. Incidents only show as attended after acceptance.', color: '#32D6A0' },
]

export function CommunitySection() {
  const sectionRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start end', 'end start'] })
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '-15%'])
  const contentOpacity = useTransform(scrollYProgress, [0, 0.2, 0.8, 1], [0, 1, 1, 0])
  const headerRef = useFadeInOnScroll({ y: 40 })
  const cardsRef  = useFadeInOnScroll({ y: 30, stagger: 0.08 })

  return (
    <section ref={sectionRef} id="community" className="relative min-h-screen py-24 overflow-hidden">
      <motion.div
        style={{ y: bgY, background: 'linear-gradient(180deg, #030810 0%, #040A18 50%, #050C1A 100%)' }}
        className="absolute inset-0 w-full h-[115%]" />

      <div className="absolute inset-0 bg-grid-lines opacity-20 pointer-events-none" />

      {/* City glow bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-64 pointer-events-none"
        style={{ background: 'linear-gradient(to top, rgba(53,198,232,0.04), transparent)' }} />

      {/* Stars for night feel */}
      <div className="absolute inset-0 opacity-50 pointer-events-none">
        <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          {Array.from({ length: 50 }, (_, i) => (
            <circle key={i} cx={`${(i * 163) % 100}%`} cy={`${(i * 61) % 60}%`}
              r={Math.random() + 0.5} fill="white" opacity={0.2 + (i % 3) * 0.15} />
          ))}
        </svg>
      </div>

      <div className="absolute bottom-0 left-0 right-0 h-32 pointer-events-none"
        style={{ background: 'linear-gradient(to top, #02050C, transparent)' }} />

      <motion.div style={{ opacity: contentOpacity }} className="relative z-10 container-platform">
        {/* Header */}
        <div ref={headerRef} className="max-w-3xl mb-14">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-5 h-5 text-emerald-400" />
            <span className="section-eyebrow" style={{ color: '#32D6A0', textShadow: '0 0 12px rgba(50,214,160,0.5)' }}>Community Response</span>
          </div>
          <h2 className="text-4xl sm:text-5xl font-black text-white/90 leading-tight">
            Intelligence that connects
            <br />
            <span className="bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">people to assistance.</span>
          </h2>
          <p className="text-base text-white/40 mt-5 max-w-xl leading-relaxed">
            CLIMAGUARD links risk intelligence to real-world response — helping citizens find essential facilities,
            submit incident reports, and connect with responders when it matters most.
          </p>
        </div>

        {/* Facility types */}
        <div ref={cardsRef} className="grid grid-cols-3 sm:grid-cols-6 gap-3 mb-10">
          {FACILITY_TYPES.map(f => (
            <div key={f.type} className="p-4 rounded-2xl text-center group cursor-pointer transition-all hover:translate-y-[-2px]"
              style={{ background: `${f.color}08`, border: `1px solid ${f.color}18` }}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center mx-auto mb-2.5"
                style={{ background: `${f.color}15`, border: `1px solid ${f.color}25` }}>
                <f.icon className="w-4 h-4" style={{ color: f.color }} />
              </div>
              <p className="text-xs font-semibold text-white/60 group-hover:text-white/80 transition-colors">{f.label}</p>
              <p className="text-2xs text-white/20 mt-0.5">Sample data</p>
            </div>
          ))}
        </div>

        {/* Workflow steps */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          {WORKFLOW.map(w => (
            <div key={w.n} className="p-5 rounded-2xl" style={{ background: 'rgba(5,8,15,0.7)', border: '1px solid rgba(255,255,255,0.06)', backdropFilter: 'blur(12px)' }}>
              <p className="text-4xl font-black tabular-nums mb-3 opacity-20" style={{ color: w.color }}>{w.n}</p>
              <h3 className="text-sm font-semibold text-white/80 mb-2">{w.title}</h3>
              <p className="text-xs text-white/35 leading-relaxed">{w.desc}</p>
            </div>
          ))}
        </div>

        {/* Critical rule */}
        <div className="p-5 rounded-2xl mb-8" style={{ background: 'rgba(5,8,15,0.7)', border: '1px solid rgba(53,198,232,0.15)', backdropFilter: 'blur(12px)' }}>
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-cyan-400 mb-1">Assignment acceptance is explicit and mandatory</p>
              <p className="text-sm text-white/40 leading-relaxed">
                An incident is never shown as actively attended until the assigned responder explicitly accepts the assignment.
                This prevents false reassurance to citizens and maintains operational accuracy.
              </p>
            </div>
          </div>
        </div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-3">
          <Link to="/portal" className="btn-primary">
            Citizen Portal <ArrowRight className="w-4 h-4" />
          </Link>
          <Link to="/incidents/submit" className="btn-secondary">Submit a Report</Link>
          <Link to="/facilities" className="btn-ghost text-white/40">Find Facilities</Link>
        </div>
      </motion.div>
    </section>
  )
}
