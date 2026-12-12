import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

// Respect prefers-reduced-motion
function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// -----------------------------------------------------------------------------
// Fade-in with optional upward translate on scroll into view
// -----------------------------------------------------------------------------
export function useFadeInOnScroll(options?: {
  y?: number
  duration?: number
  delay?: number
  stagger?: number
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current || prefersReducedMotion()) return

    const { y = 30, duration = 0.7, delay = 0, stagger = 0 } = options ?? {}

    const ctx = gsap.context(() => {
      const targets = stagger > 0 ? ref.current!.children : [ref.current]

      gsap.fromTo(
        targets,
        { opacity: 0, y },
        {
          opacity: 1,
          y: 0,
          duration,
          delay,
          stagger,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: ref.current,
            start: 'top 85%',
            toggleActions: 'play none none none',
          },
        }
      )
    }, ref)

    return () => ctx.revert()
  }, [options])

  return ref
}

// -----------------------------------------------------------------------------
// Parallax background movement on scroll
// -----------------------------------------------------------------------------
export function useParallax(speed = 0.3) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current || prefersReducedMotion()) return

    const ctx = gsap.context(() => {
      gsap.to(ref.current, {
        yPercent: -50 * speed,
        ease: 'none',
        scrollTrigger: {
          trigger: ref.current,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
        },
      })
    }, ref)

    return () => ctx.revert()
  }, [speed])

  return ref
}

// -----------------------------------------------------------------------------
// Pin a section while content inside scrolls
// -----------------------------------------------------------------------------
export function useStickySection(durationPercent = 150) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current || prefersReducedMotion()) return

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: ref.current,
        start: 'top top',
        end: `+=${durationPercent}%`,
        pin: true,
        pinSpacing: true,
      })
    }, ref)

    return () => ctx.revert()
  }, [durationPercent])

  return ref
}

// -----------------------------------------------------------------------------
// Progressive reveal for text lines
// -----------------------------------------------------------------------------
export function useTextReveal() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current || prefersReducedMotion()) return

    const ctx = gsap.context(() => {
      const lines = ref.current!.querySelectorAll('[data-reveal]')

      gsap.fromTo(
        lines,
        { opacity: 0, y: 20, clipPath: 'inset(0 0 100% 0)' },
        {
          opacity: 1,
          y: 0,
          clipPath: 'inset(0 0 0% 0)',
          stagger: 0.12,
          duration: 0.8,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: ref.current,
            start: 'top 80%',
            toggleActions: 'play none none none',
          },
        }
      )
    }, ref)

    return () => ctx.revert()
  }, [])

  return ref
}

// -----------------------------------------------------------------------------
// Scene transition — cross-fade between sections on scroll
// -----------------------------------------------------------------------------
export function useSceneFade(sceneIndex: number) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current || prefersReducedMotion()) return

    const ctx = gsap.context(() => {
      gsap.fromTo(
        ref.current,
        { opacity: 0 },
        {
          opacity: 1,
          duration: 1,
          ease: 'power2.inOut',
          scrollTrigger: {
            trigger: ref.current,
            start: 'top 70%',
            end: 'top 20%',
            scrub: 0.5,
          },
        }
      )
    }, ref)

    return () => ctx.revert()
  }, [sceneIndex])

  return ref
}
