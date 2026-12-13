// REQORA design tokens: Midnight x Turquoise (light content, dark hero and panels).
// Neutral cloud surfaces, midnight black for dark panels and primary buttons, turquoise as the single accent.
// Legacy token names are kept so every screen shares one vocabulary: cobalt and teal = turquoise,
// midnight = brand black, ivory/surface = cloud. Purple stays reserved for AI features.
const blue = { DEFAULT: '#00838F', 50: '#ECFBFC', 100: '#B0EEF3', 200: '#7FE0E8', 300: '#00838F', 600: '#006E78', 700: '#00565E', bright: '#00B1C0' };
const teal = { DEFAULT: '#0A7C86', 50: '#ECFBFC', 100: '#D9F8FA', 200: '#A8EDF2', 600: '#086770', 700: '#06535A' };
const amber = { DEFAULT: '#B26A0A', light: '#FFF7E6', dark: '#9A5B07' };

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Surfaces: Cloud White page, Pure White cards
        ivory: { DEFAULT: 'rgb(var(--c-page) / <alpha-value>)', 50: 'rgb(var(--c-card) / <alpha-value>)', 100: 'rgb(var(--c-page) / <alpha-value>)', 200: 'rgb(var(--c-card2) / <alpha-value>)', 300: 'rgb(var(--c-card3) / <alpha-value>)' },
        pearl: 'rgb(var(--c-page) / <alpha-value>)',
        surface: { DEFAULT: 'rgb(var(--c-card) / <alpha-value>)', 2: 'rgb(var(--c-card2) / <alpha-value>)', 3: 'rgb(var(--c-card3) / <alpha-value>)' },
        // Deep Indigo stays dark for the few deliberate contrast panels (order hero, callouts)
        midnight: { DEFAULT: '#111111', 600: '#006E78', 700: '#00565E', 800: '#171C1F', 900: '#0B0D0E' },
        // Text
        heading: 'rgb(var(--c-heading) / <alpha-value>)',
        graphite: 'rgb(var(--c-heading) / <alpha-value>)',
        slate: { DEFAULT: 'rgb(var(--c-slate) / <alpha-value>)', light: 'rgb(var(--c-faint) / <alpha-value>)' },
        ink: { DEFAULT: 'rgb(var(--c-ink) / <alpha-value>)', soft: 'rgb(var(--c-slate) / <alpha-value>)', faint: 'rgb(var(--c-faint) / <alpha-value>)' },
        // Lines
        line: { DEFAULT: 'rgb(var(--c-line) / <alpha-value>)', strong: 'rgb(var(--c-line2) / <alpha-value>)' },
        mist: 'rgb(var(--c-card2) / <alpha-value>)',
        mistblue: { DEFAULT: '#D9F8FA', light: '#ECFBFC', dark: teal.DEFAULT },
        stone: { DEFAULT: '#A3ADB2', light: '#E1E6E9' },
        // Accents
        cobalt: blue,
        teal,
        harbor: { DEFAULT: teal.DEFAULT, dark: teal[700], light: teal[50] },
        ai: { DEFAULT: '#7C3AED', light: '#EDE9FE', dark: '#6D28D9' },
        brass: amber,
        turquoise: { DEFAULT: '#00B1C0', ice: '#D9F8FA', ink: '#00838F' },
        offer: amber,
        // Status: success green, error red
        emerald: { 50: '#F0FDF4', 100: '#DCFCE7', 200: '#BBF7D0', 300: '#86EFAC', 400: '#4ADE80', 500: '#16A34A', 600: '#15803D', 700: '#15803D', 800: '#166534', 900: '#14532D' },
        rose: { 50: '#FEF2F2', 100: '#FEE2E2', 200: '#FECACA', 300: '#FCA5A5', 400: '#F87171', 500: '#EF4444', 600: '#DC2626', 700: '#B91C1C', 800: '#991B1B', 900: '#7F1D1D' },
      },
      fontFamily: {
        // Headings, body, buttons and numbers: Manrope. Urdu text falls through to Noto Sans Arabic.
        serif: ['"Manrope"', '"Noto Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['"Manrope"', '"Noto Sans Arabic"', 'system-ui', 'sans-serif'],
        sans: ['"Manrope"', '"Noto Sans Arabic"', 'system-ui', 'sans-serif'],
        urdu: ['"Noto Sans Arabic"', '"Manrope"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        hair: '0 1px 2px rgba(17,17,17,.05)',
        lift: '0 1px 2px rgba(17,17,17,.05), 0 12px 28px -14px rgba(17,17,17,.16)',
        deep: '0 2px 6px rgba(17,17,17,.06), 0 28px 56px -24px rgba(17,17,17,.24)',
        glow: '0 0 0 3px rgba(0,177,192,.16)',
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
