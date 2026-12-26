/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        obsidian: {
          DEFAULT: '#111111',
          elevated: '#1B1A19',
          border: '#262422',
          hover: '#1F1E1C',
        },
        blush: '#F1E7E1',
        surface: {
          DEFAULT: '#FCF8F4',
          muted: '#F6EFE9',
          tint: '#F3EAE4',
        },
        accent: {
          DEFAULT: '#F27645',
          hover: '#E96335',
          soft: '#FDECE4',
          ring: '#F6A786',
        },
        ink: {
          heading: '#242321',
          body: '#55514D',
          secondary: '#89817B',
          muted: '#AAA19A',
        },
        line: {
          DEFAULT: '#E9DCD5',
          strong: '#DCCDC5',
        },
        status: {
          success: '#78AD83',
          'success-soft': '#ECF4EE',
          warning: '#E6B95F',
          'warning-soft': '#FBF3E1',
          danger: '#D97868',
          'danger-soft': '#FAEBE8',
          info: '#78A6D5',
          'info-soft': '#EBF2F9',
          lavender: '#B58DD1',
          'lavender-soft': '#F3ECF8',
        },
        // Harmonize existing brand-* utilities with the warm orange primary accent
        brand: {
          50: '#FEF4EF',
          100: '#FDECE4',
          200: '#FAD5C5',
          300: '#F6B79D',
          400: '#F4956E',
          500: '#F27645',
          600: '#F27645',
          700: '#E96335',
          800: '#C94F24',
          900: '#9A3B1B',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(36, 35, 33, 0.04), 0 6px 18px -10px rgba(36, 35, 33, 0.06)',
        'card-hover': '0 4px 10px rgba(36, 35, 33, 0.06), 0 12px 28px -12px rgba(36, 35, 33, 0.1)',
        pill: '0 2px 8px rgba(242, 118, 69, 0.25)',
      },
      borderRadius: {
        panel: '1.25rem',
      },
    },
  },
  plugins: [],
};
