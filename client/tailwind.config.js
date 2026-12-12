// REQORA design tokens: Midnight Navy + Electric Blue (pure dark theme).
// Legacy token names (ivory, pearl, midnight, cobalt, brass...) are mapped onto the dark palette
// so every screen shares one vocabulary.
const blue = { DEFAULT: '#3478F6', 50: '#122445', 100: '#173061', 200: '#204283', 300: '#8DB4FF', 600: '#2766E0', 700: '#9EC0FF' };
const amber = { DEFAULT: '#D9A54C', light: '#2A2213', dark: '#F0C47A' };

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Surfaces
        ivory: { DEFAULT: '#090F1C', 50: '#0F1828', 100: '#090F1C', 200: '#152136', 300: '#233047' },
        pearl: '#0F1828',
        surface: { DEFAULT: '#0F1828', 2: '#152136', 3: '#1F2F4C' },
        midnight: { DEFAULT: '#0E1729', 600: '#233047', 700: '#152136', 800: '#0D1526', 900: '#070B15' },
        // Text
        heading: '#F1F4FA',
        graphite: '#F1F4FA',
        slate: { DEFAULT: '#A7B4C9', light: '#8C9AB1' },
        ink: { DEFAULT: '#F1F4FA', soft: '#A7B4C9', faint: '#8C9AB1' },
        // Lines
        line: { DEFAULT: '#233047', strong: '#2F4262' },
        mist: '#0F1828',
        mistblue: { DEFAULT: '#1E3156', light: '#0F1A30', dark: '#4C6FA8' },
        stone: { DEFAULT: '#3A4A64', light: '#233047' },
        // Accents
        cobalt: blue,
        harbor: { DEFAULT: blue.DEFAULT, dark: blue[700], light: blue[50] },
        brass: amber,
        offer: amber,
        // Status palettes tuned for dark surfaces (light shades become tints, dark shades become readable text).
        emerald: { 50: '#0F2A22', 100: '#123528', 200: '#1C4A38', 300: '#34D399', 400: '#34D399', 500: '#22C55E', 600: '#16A34A', 700: '#5EE3A1', 800: '#6EE7B7', 900: '#A7F3D0' },
        rose: { 50: '#2D141C', 100: '#3A1822', 200: '#4F1F2C', 300: '#FDA4AF', 400: '#FB7185', 500: '#F43F5E', 600: '#E11D48', 700: '#FDA4AF', 800: '#FECDD3', 900: '#FFE4E6' },
      },
      fontFamily: {
        serif: ['"Inter"', 'system-ui', 'sans-serif'],
        display: ['"Inter"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        hair: '0 1px 0 rgba(255,255,255,.02) inset, 0 1px 2px rgba(0,0,0,.25)',
        lift: '0 1px 2px rgba(0,0,0,.3), 0 14px 32px -16px rgba(0,0,0,.6)',
        deep: '0 2px 6px rgba(0,0,0,.35), 0 32px 64px -28px rgba(0,0,0,.75)',
        glow: '0 0 0 3px rgba(52,120,246,.18)',
      },
      borderRadius: { xl2: '14px' },
      keyframes: {
        rise: { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'none' } },
        fade: { from: { opacity: 0 }, to: { opacity: 1 } },
        sheet: { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'none' } },
        drawer: { from: { transform: 'translateX(-100%)' }, to: { transform: 'none' } },
        flow: { to: { strokeDashoffset: '-120' } },
        pulse2: { '0%,100%': { opacity: .25, transform: 'scale(1)' }, '50%': { opacity: .7, transform: 'scale(1.6)' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
        spinslow: { to: { transform: 'rotate(360deg)' } },
        shimmer: { from: { backgroundPosition: '-400px 0' }, to: { backgroundPosition: '400px 0' } },
      },
      animation: {
        rise: 'rise .45s ease-out both',
        fade: 'fade .4s ease-out both',
        sheet: 'sheet .28s cubic-bezier(.2,.7,.2,1) both',
        drawer: 'drawer .28s cubic-bezier(.2,.7,.2,1) both',
        flow: 'none',
        pulse2: 'pulse2 3.2s ease-in-out infinite',
        shimmer: 'shimmer 1.4s linear infinite',
        float: 'none',
        spinslow: 'none',
      },
    },
  },
  plugins: [],
};
