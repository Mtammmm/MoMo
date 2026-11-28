import type { Config } from 'tailwindcss';

const v = (name: string) => `var(--${name})`;

export default {
  content: ['./src/**/*.{ts,tsx,js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: v('color-primary'),
          hover: v('color-primary-hover'),
          soft: v('color-primary-soft'),
          on: v('color-primary-on'),
          bright: v('color-primary-bright'),
        },
        bg: v('color-bg'),
        surface: v('color-surface'),
        border: v('color-border'),
        divider: v('color-divider'),
        text: { DEFAULT: v('color-text'), 2: v('color-text-2'), 3: v('color-text-3') },
        disabled: v('color-disabled'),
        success: { DEFAULT: v('color-success'), soft: v('color-success-soft'), ink: '#0E7A40' },
        warning: { DEFAULT: v('color-warning'), soft: v('color-warning-soft'), ink: '#8A5300' },
        error: { DEFAULT: v('color-error'), soft: v('color-error-soft'), ink: '#B3171A' },
        info: { DEFAULT: v('color-info'), soft: v('color-info-soft'), ink: '#1F4FB8' },
        'agent-bubble': v('color-agent-bubble'),
        'user-bubble': v('color-user-bubble'),
      },
      fontFamily: {
        sans: ['var(--font-be-vietnam-pro)', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        display: ['28px', { lineHeight: '34px', fontWeight: '700' }],
        'title-1': ['22px', { lineHeight: '28px', fontWeight: '700' }],
        'title-2': ['18px', { lineHeight: '24px', fontWeight: '600' }],
        body: ['15px', { lineHeight: '22px', fontWeight: '400' }],
        'body-strong': ['15px', { lineHeight: '22px', fontWeight: '600' }],
        caption: ['13px', { lineHeight: '18px', fontWeight: '400' }],
        micro: ['11px', { lineHeight: '14px', fontWeight: '500' }],
        amount: ['17px', { lineHeight: '22px', fontWeight: '700' }],
      },
      spacing: { 'screen-x': '16px' },
      borderRadius: { sm: '8px', md: '12px', lg: '16px', xl: '24px', pill: '999px' },
      boxShadow: { card: v('shadow-card'), sheet: v('shadow-sheet') },
      transitionDuration: { fast: '120ms', base: '200ms', slow: '320ms' },
      transitionTimingFunction: { standard: 'cubic-bezier(.2,.8,.2,1)' },
      keyframes: {
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        dot: { '0%, 80%, 100%': { opacity: '.25' }, '40%': { opacity: '1' } },
      },
      animation: {
        'sheet-up': 'sheet-up 320ms cubic-bezier(.2,.8,.2,1)',
        'fade-in': 'fade-in 200ms ease-out',
        dot: 'dot 1.2s infinite ease-in-out',
      },
    },
  },
  plugins: [],
} satisfies Config;
