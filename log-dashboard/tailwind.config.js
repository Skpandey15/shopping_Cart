/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        severity: {
          critical: '#dc2626',
          'critical-bg': '#fef2f2',
          'critical-border': '#fca5a5',
          high: '#ea580c',
          'high-bg': '#fff7ed',
          'high-border': '#fdba74',
          medium: '#ca8a04',
          'medium-bg': '#fefce8',
          'medium-border': '#fde047',
          low: '#2563eb',
          'low-bg': '#eff6ff',
          'low-border': '#93c5fd',
        },
        service: {
          auth: '#7c3aed',
          gateway: '#0891b2',
          order: '#2563eb',
          inventory: '#7c3aed',
          payment: '#059669',
        },
        sidebar: '#1e293b',
      },
      animation: {
        'pulse-fast': 'pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.2s ease-in-out',
        'slide-down': 'slideDown 0.3s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideDown: {
          '0%': { maxHeight: '0', opacity: '0' },
          '100%': { maxHeight: '500px', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
}
