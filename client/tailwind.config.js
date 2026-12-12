// REQORA design tokens: Royal Blue x Deep Teal (light mode first).
// 60% neutral surfaces, 30% Royal Blue, 10% Deep Teal. Purple is reserved for AI features.
// Legacy token names (ivory, pearl, midnight, cobalt, brass...) map onto this palette
// so every screen shares one vocabulary.
const blue = { DEFAULT: '#1D4ED8', 50: '#DBEAFE', 100: '#BFDBFE', 200: '#93C5FD', 300: '#1D4ED8', 600: '#1E40AF', 700: '#1E3A8A' };
const teal = { DEFAULT: '#0F766E', 50: '#F0FDFA', 100: '#CCFBF1', 200: '#99F6E4', 600: '#0D5F59', 700: '#115E59' };
const amber = { DEFAULT: '#D97706', light: '#FEF3C7', dark: '#B45309' };

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Surfaces: Cloud White page, Pure White cards
        ivory: { DEFAULT: '#FAFAF9', 50: '#FFFFFF', 100: '#FAFAF9', 200: '#F5F5F4', 300: '#E7E5E4' },
        pearl: '#FAFAF9',
        surface: { DEFAULT: '#FFFFFF', 2: '#F5F5F4', 3: '#E7E5E4' },
        // Midnight Navy stays dark for the few deliberate contrast panels (order hero, callouts)
        midnight: { DEFAULT: '#0F172A', 600: '#334155', 700: '#1E293B', 800: '#0B1222', 900: '#020617' },
        // Text
        heading: '#0F172A',
        graphite: '#0F172A',
        slate: { DEFAULT: '#475569', light: '#64748B' },
        ink: { DEFAULT: '#1E293B', soft: '#475569', faint: '#64748B' },
        // Lines
        line: { DEFAULT: '#E7E5E4', strong: '#D6D3D1' },
        mist: '#F5F5F4',
        mistblue: { DEFAULT: '#DBEAFE', light: '#EFF6FF', dark: teal.DEFAULT },
        stone: { DEFAULT: '#94A3B8', light: '#E7E5E4' },
        // Accents
        cobalt: blue,
        teal,
        harbor: { DEFAULT: teal.DEFAULT, dark: teal[700], light: teal[50] },
        ai: { DEFAULT: '#7C3AED', light: '#EDE9FE', dark: '#6D28D9' },
        brass: amber,
        offer: amber,
        // Status: success green, error red
        emerald: { 50: '#F0FDF4', 100: '#DCFCE7', 200: '#BBF7D0', 300: '#86EFAC', 400: '#4ADE80', 500: '#16A34A', 600: '#15803D', 700: '#15803D', 800: '#166534', 900: '#14532D' },
        rose: { 50: '#FEF2F2', 100: '#FEE2E2', 200: '#FECACA', 300: '#FCA5A5', 400: '#F87171', 500: '#EF4444', 600: '#DC2626', 700: '#B91C1C', 800: '#991B1B', 900: '#7F1D1D' },
      },
      fontFamily: {
        // Headings: Plus Jakarta Sans. Body, buttons and numbers: Inter. Urdu text falls through to Noto Sans Arabic.
        serif: ['"Plus Jakarta Sans"', '"Inter"', '"Noto Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Inter"', '"Noto Sans Arabic"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', '"Noto Sans Arabic"', 'system-ui', 'sans-serif'],
        urdu: ['"Noto Sans Arabic"', '"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        hair: '0 1px 2px rgba(15,23,42,.05)',
        lift: '0 1px 2px rgba(15,23,42,.05), 0 12px 28px -14px rgba(15,23,42,.16)',
        deep: '0 2px 6px rgba(15,23,42,.06), 0 28px 56px -24px rgba(15,23,42,.24)',
        glow: '0 0 0 3px rgba(29,78,216,.16)',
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
