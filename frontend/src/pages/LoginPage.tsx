import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { Eye, EyeOff, AlertTriangle, Shield, ArrowLeft, Zap } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { APP_NAME, APP_MOTTO } from '@/lib/constants'
import { cn } from '@/lib/utils'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
})
type LoginForm = z.infer<typeof loginSchema>

export function LoginPage() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [showPass, setShowPass] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  })

  async function onSubmit(data: LoginForm) {
    setApiError(null)
    try {
      const user = await login(data.email, data.password)
      navigate(user.role === 'responder' ? '/responders' : '/dashboard', { replace: true })
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Login failed. Please try again.')
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 relative overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #02050C 0%, #040C18 50%, #060E1E 100%)' }}>

      {/* Background grid */}
      <div className="absolute inset-0 bg-grid-lines opacity-30 pointer-events-none" />

      {/* Ambient glows */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(53,198,232,0.06) 0%, transparent 70%)', filter: 'blur(40px)' }} />
      <div className="absolute bottom-1/4 right-1/4 w-64 h-64 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(50,214,160,0.04) 0%, transparent 70%)', filter: 'blur(40px)' }} />

      {/* Back link */}
      <div className="w-full max-w-sm mb-6 relative z-10">
        <Link to="/" className="flex items-center gap-2 text-sm text-white/30 hover:text-cyan-400 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to {APP_NAME}
        </Link>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-sm relative z-10"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 relative"
            style={{ background: 'rgba(53,198,232,0.08)', border: '1px solid rgba(53,198,232,0.25)', boxShadow: '0 0 32px rgba(53,198,232,0.15)' }}>
            <Shield className="w-7 h-7 text-cyan-400" />
            <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#02050C]"
              style={{ boxShadow: '0 0 8px rgba(50,214,160,0.8)' }} />
          </div>
          <h1 className="text-2xl font-black text-white">{APP_NAME}</h1>
          <p className="text-xs text-white/30 mt-1">{APP_MOTTO}</p>
        </div>

        {/* Card */}
        <div className="rounded-2xl p-6"
          style={{ background: 'rgba(5,8,15,0.8)', border: '1px solid rgba(53,198,232,0.1)', backdropFilter: 'blur(20px)', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>

          {/* Top accent */}
          <div className="h-px -mx-6 mb-6"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(53,198,232,0.4), transparent)' }} />

          <h2 className="text-lg font-bold text-white mb-1">Sign in</h2>
          <p className="text-xs text-white/35 mb-6">Authority, responder and researcher access</p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-white/50 mb-1.5">Email address</label>
              <input {...register('email')} type="email" autoComplete="email"
                placeholder="you@example.com"
                className={cn(
                  'input-field',
                  errors.email && 'border-danger-400/40 focus:border-danger-400/60'
                )} />
              {errors.email && <p className="text-xs text-danger-400 mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-white/50 mb-1.5">Password</label>
              <div className="relative">
                <input {...register('password')} type={showPass ? 'text' : 'password'}
                  autoComplete="current-password" placeholder="••••••••"
                  className={cn(
                    'input-field pr-10',
                    errors.password && 'border-danger-400/40'
                  )} />
                <button type="button" onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/25 hover:text-white/60 transition-colors">
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-danger-400 mt-1">{errors.password.message}</p>}
            </div>

            {/* API error */}
            {apiError && (
              <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2 p-3 rounded-xl"
                style={{ background: 'rgba(255,83,100,0.08)', border: '1px solid rgba(255,83,100,0.2)' }}>
                <AlertTriangle className="w-4 h-4 text-danger-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-danger-400">{apiError}</p>
              </motion.div>
            )}

            <button type="submit" disabled={isSubmitting} className="btn-primary w-full justify-center disabled:opacity-60">
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Signing in…
                </span>
              ) : (
                <>
                  <Zap className="w-4 h-4" />
                  Sign in to Platform
                </>
              )}
            </button>
          </form>

          <div className="mt-5 pt-5" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <p className="text-xs text-white/25 text-center mb-3">Citizens don't need an account</p>
            <Link to="/portal" className="btn-secondary w-full text-sm text-center block">
              Go to Citizen Portal
            </Link>
          </div>
        </div>

        {/* Demo credentials */}
        <div className="mt-4 p-3 rounded-xl"
          style={{ background: 'rgba(53,198,232,0.03)', border: '1px solid rgba(53,198,232,0.08)' }}>
          <p className="text-xs text-white/30 mb-1 font-semibold">Demo credentials (run seed first)</p>
          <div className="font-mono text-2xs text-white/25 space-y-0.5">
            <p>admin@climaguard.demo / AdminDemo2026!</p>
            <p>responder1@climaguard.demo / Responder2026!</p>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
