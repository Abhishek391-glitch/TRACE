/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // SIGNAL Editorial Design System
        ivory: '#F5F3ED',
        stone: '#E5E2DA',
        'stone-dark': '#D5D0C5',
        paper: '#FFFFFF',
        ink: '#111111',
        'ink-soft': '#242424',
        muted: '#666666',
        signal: '#FF5126',
        'signal-text': '#C93812',
        'signal-soft': '#FFE9E3',
        recovery: '#25865A',
        'recovery-soft': '#E4F3EC',
        amber: '#C47F17',
        'amber-soft': '#FBF2E1',
        danger: '#C92A2A',
        'danger-soft': '#FCEBEB',
        // Selective cinematic dark stage
        obsidian: '#0D0E11',
        'obsidian-elevated': '#17191E',
        'obsidian-line': '#292C34',
      },
      fontFamily: {
        headline: ['"Space Grotesk"', 'sans-serif'],
        display: ['"Space Grotesk"', 'sans-serif'],
        body: ['"Manrope"', '"Inter"', 'sans-serif'],
        label: ['"Manrope"', '"Inter"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      borderRadius: {
        none: '0px',
        sm: '4px',
        DEFAULT: '6px',
        md: '10px',
        lg: '14px',
        xl: '20px',
        full: '9999px',
      },
      transitionTimingFunction: {
        editorial: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
