import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f97316', // Royal Orange Primary
          600: '#ea580c', // Royal Orange Hover / Accent
          700: '#c2410c',
          800: '#9a3412',
          900: '#7c2d12',
          dark: '#09090b', // Obsidian Black Accent
        },
        obsidian: {
          50: '#f4f4f5',
          100: '#e4e4e7',
          200: '#d4d4d8',
          700: '#3f3f46',
          800: '#27272a',
          900: '#18181b',
          950: '#09090b',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        'glow-orange': '0 0 20px -3px rgba(249, 115, 22, 0.35)',
        'subtle': '0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.03)',
        'card': '0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 4px 12px -2px rgba(0, 0, 0, 0.04)',
        'bento': '0 2px 8px -2px rgba(0, 0, 0, 0.05), 0 12px 28px -6px rgba(0, 0, 0, 0.06)',
      }
    },
  },
  plugins: [],
};
export default config;
