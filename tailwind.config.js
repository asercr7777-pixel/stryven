/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Chakra Petch"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        canvas: 'rgb(var(--bg-canvas) / <alpha-value>)',
        elevated1: 'rgb(var(--bg-elevated-1) / <alpha-value>)',
        elevated2: 'rgb(var(--bg-elevated-2) / <alpha-value>)',
        ink: {
          950: 'rgb(var(--ink-950) / <alpha-value>)',
          900: 'rgb(var(--ink-900) / <alpha-value>)',
          800: 'rgb(var(--ink-800) / <alpha-value>)',
          700: 'rgb(var(--ink-700) / <alpha-value>)',
          600: 'rgb(var(--ink-600) / <alpha-value>)',
          500: 'rgb(var(--ink-500) / <alpha-value>)',
          400: 'rgb(var(--ink-400) / <alpha-value>)',
          300: 'rgb(var(--ink-300) / <alpha-value>)',
          200: 'rgb(var(--ink-200) / <alpha-value>)',
          100: 'rgb(var(--ink-100) / <alpha-value>)',
        },
        accent: {
          400: 'rgb(var(--accent-400) / <alpha-value>)',
          500: 'rgb(var(--accent-500) / <alpha-value>)',
          600: 'rgb(var(--accent-600) / <alpha-value>)',
        },
        'accent-sec': {
          400: 'rgb(var(--accent-sec-400) / <alpha-value>)',
          500: 'rgb(var(--accent-sec-500) / <alpha-value>)',
          600: 'rgb(var(--accent-sec-600) / <alpha-value>)',
        },
        ember: {
          400: 'rgb(var(--accent-400) / <alpha-value>)',
          500: 'rgb(var(--accent-500) / <alpha-value>)',
          600: 'rgb(var(--accent-600) / <alpha-value>)',
        },
        frost: {
          400: 'rgb(var(--frost-400) / <alpha-value>)',
          500: 'rgb(var(--frost-500) / <alpha-value>)',
          600: 'rgb(var(--frost-600) / <alpha-value>)',
        },
        shadow: {
          400: 'rgb(var(--shadow-400) / <alpha-value>)',
          500: 'rgb(var(--shadow-500) / <alpha-value>)',
          600: 'rgb(var(--shadow-600) / <alpha-value>)',
        },
        gold: {
          400: 'rgb(var(--gold-400) / <alpha-value>)',
          500: 'rgb(var(--gold-500) / <alpha-value>)',
          600: 'rgb(var(--gold-600) / <alpha-value>)',
        },
        danger: { 400: '#fb7185', 500: '#f43f5e', 600: '#e11d48' },
        emerald2: { 400: '#34d399', 500: '#10b981', 600: '#059669' },
      },
      animation: {
        'fade-in': 'fadeIn 0.24s ease-out',
        'slide-up': 'slideUp 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
        shimmer: 'shimmer 2.5s linear infinite',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
    },
  },
  plugins: [],
};
