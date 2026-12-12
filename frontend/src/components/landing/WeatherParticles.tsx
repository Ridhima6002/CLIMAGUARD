import { useEffect, useRef } from 'react'
import type { WeatherCondition } from '@/types'

interface WeatherParticlesProps {
  condition: WeatherCondition
  isNight: boolean
}

/**
 * Lightweight canvas-based weather particles.
 * Purely decorative — explicitly NOT measuring or displaying real rainfall/lightning.
 * Intensity is driven by weatherCondition prop, not actual measured values.
 */
export function WeatherParticles({ condition, isNight }: WeatherParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animFrameRef = useRef<number>(0)

  useEffect(() => {
    // Respect prefers-reduced-motion
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    canvas.width = width
    canvas.height = height

    const handleResize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width
      canvas.height = height
    }
    window.addEventListener('resize', handleResize)

    // Determine particle config based on condition
    type ParticleConfig = {
      count: number
      type: 'rain' | 'none'
      alpha: number
      speed: number
      length: number
    }

    function getConfig(): ParticleConfig {
      switch (condition) {
        case 'drizzle':
          return { count: 60, type: 'rain', alpha: 0.15, speed: 4, length: 10 }
        case 'rain':
          return { count: 120, type: 'rain', alpha: 0.2, speed: 7, length: 15 }
        case 'heavy_rain':
        case 'thunderstorm':
          return { count: 200, type: 'rain', alpha: 0.25, speed: 12, length: 20 }
        default:
          return { count: 0, type: 'none', alpha: 0, speed: 0, length: 0 }
      }
    }

    const config = getConfig()
    if (config.type === 'none') return

    // Initialise particles
    type Particle = { x: number; y: number; speed: number; length: number; alpha: number }

    const particles: Particle[] = Array.from({ length: config.count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height - height,
      speed: config.speed + Math.random() * 3,
      length: config.length + Math.random() * 8,
      alpha: config.alpha * (0.7 + Math.random() * 0.3),
    }))

    const rainColor = isNight ? '53, 198, 232' : '100, 160, 220'

    function draw() {
      ctx!.clearRect(0, 0, width, height)

      for (const p of particles) {
        ctx!.beginPath()
        ctx!.moveTo(p.x, p.y)
        ctx!.lineTo(p.x - 1, p.y + p.length)
        ctx!.strokeStyle = `rgba(${rainColor}, ${p.alpha})`
        ctx!.lineWidth = 1
        ctx!.stroke()

        p.y += p.speed
        if (p.y > height) {
          p.y = -p.length
          p.x = Math.random() * width
        }
      }

      animFrameRef.current = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      cancelAnimationFrame(animFrameRef.current)
      window.removeEventListener('resize', handleResize)
    }
  }, [condition, isNight])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-10"
      aria-hidden="true"
    />
  )
}
