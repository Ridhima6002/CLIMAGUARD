import { Link } from 'react-router-dom'
import { ArrowLeft, Compass } from 'lucide-react'

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4"
      style={{ background: 'linear-gradient(135deg, #02050C 0%, #040C18 100%)' }}>
      <div className="absolute inset-0 bg-grid-lines opacity-25 pointer-events-none" />
      <div className="text-center relative z-10 max-w-sm">
        <div className="text-8xl font-black mb-4" style={{ color: 'rgba(53,198,232,0.15)' }}>404</div>
        <Compass className="w-12 h-12 text-cyan-400/40 mx-auto mb-4" />
        <h1 className="text-xl font-black text-white/70 mb-2">Page not found</h1>
        <p className="text-sm text-white/30 mb-8">The page you're looking for doesn't exist or has been moved.</p>
        <Link to="/" className="btn-primary inline-flex">
          <ArrowLeft className="w-4 h-4" /> Return to CLIMAGUARD
        </Link>
      </div>
    </div>
  )
}
