import type { Config } from 'tailwindcss'
import forms from '@tailwindcss/forms'
import typography from '@tailwindcss/typography'

const config: Config = {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // ----------------------------------------------------------------
        // CLIMAGUARD Design System — Dark (Night) Palette
        // ----------------------------------------------------------------
        navy: {
          950: '#02050C',
          900: '#05080F',   // Deepest background
          800: '#0A1220',   // Surface
          700: '#0E1A2E',   // Elevated surface
          600: '#142338',
          500: '#1A2E46',
          400: '#204055',
        },
        // ----------------------------------------------------------------
        // Accent colours
        // ----------------------------------------------------------------
        cyan: {
          DEFAULT: '#35C6E8',
          50: '#E8F9FD',
          100: '#C5F0F9',
          200: '#8DE2F4',
          300: '#56D4EE',
          400: '#35C6E8',
          500: '#1CAFD2',
          600: '#1590B1',
          700: '#0E7290',
          800: '#085470',
          900: '#043650',
        },
        emerald: {
          DEFAULT: '#32D6A0',
          400: '#32D6A0',
          500: '#1ABF89',
          600: '#13A874',
        },
        amber: {
          DEFAULT: '#FFB547',
          400: '#FFB547',
          500: '#F5A020',
          600: '#E08A00',
        },
        danger: {
          DEFAULT: '#FF5364',
          400: '#FF5364',
          500: '#F03347',
          600: '#D91F33',
        },
        // ----------------------------------------------------------------
        // Risk level colours
        // ----------------------------------------------------------------
        risk: {
          low: '#32D6A0',
          moderate: '#FFB547',
          high: '#FF8A00',
          critical: '#FF5364',
        },
        // ----------------------------------------------------------------
        // Light palette (day mode)
        // ----------------------------------------------------------------
        light: {
          bg: '#F4F6F9',
          surface: '#FFFFFF',
          elevated: '#EDF0F5',
          border: '#D0D7E3',
          text: {
            primary: '#0F1E30',
            secondary: '#3D5168',
            muted: '#7D8FA6',
          },
        },
      },
      fontFamily: {
        sans: ['Inter', 'Manrope', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.625rem', { lineHeight: '0.875rem' }],
      },
      fontVariantNumeric: ['tabular-nums'],
      animation: {
        'fade-in': 'fadeIn 0.4s ease-out',
        'fade-up': 'fadeUp 0.5s ease-out',
        'slide-in-right': 'slideInRight 0.3s ease-out',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
        'rain': 'rain 1.2s linear infinite',
        'lightning': 'lightning 4s ease-in-out infinite',
        'float': 'float 6s ease-in-out infinite',
        'scan-line': 'scanLine 3s linear infinite',
        'blink': 'blink 1s step-end infinite',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(16px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          from: { opacity: '0', transform: 'translateX(24px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        rain: {
          from: { transform: 'translateY(-100%)' },
          to: { transform: 'translateY(100vh)' },
        },
        lightning: {
          '0%, 90%, 100%': { opacity: '0' },
          '92%, 96%': { opacity: '0.08' },
          '94%': { opacity: '0.04' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        scanLine: {
          from: { transform: 'translateY(-100%)' },
          to: { transform: 'translateY(100%)' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' },
        },
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
        'city-night': 'linear-gradient(180deg, #04090F 0%, #081524 40%, #0D1F35 100%)',
        'city-day': 'linear-gradient(180deg, #A8C8E8 0%, #C5DFF0 40%, #E8F4FF 100%)',
        'flood-gradient': 'linear-gradient(135deg, #0A1628 0%, #0E2240 50%, #0A3356 100%)',
        'heat-gradient': 'linear-gradient(135deg, #1A0A00 0%, #2D1500 50%, #3D2200 100%)',
      },
      boxShadow: {
        'glow-cyan': '0 0 24px rgba(53, 198, 232, 0.35)',
        'glow-emerald': '0 0 24px rgba(50, 214, 160, 0.35)',
        'glow-amber': '0 0 24px rgba(255, 181, 71, 0.35)',
        'glow-danger': '0 0 24px rgba(255, 83, 100, 0.35)',
        'card-dark': '0 8px 32px rgba(0, 0, 0, 0.6)',
        'card-elevated': '0 12px 40px rgba(0, 0, 0, 0.5)',
        'inner-top': 'inset 0 1px 0 rgba(255,255,255,0.05)',
        'command': '0 0 80px rgba(53, 198, 232, 0.08), 0 20px 60px rgba(0,0,0,0.8)',
      },
      backdropBlur: {
        xs: '2px',
      },
      screens: {
        xs: '480px',
      },
      zIndex: {
        '60': '60',
        '70': '70',
        '80': '80',
        '90': '90',
        '100': '100',
      },
    },
  },
  plugins: [forms, typography],
}

export default config
