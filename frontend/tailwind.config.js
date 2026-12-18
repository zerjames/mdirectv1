export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        muamalat: {
          plum: '#2D124D',
          plumDark: '#250F40',
          royal: '#5B2C91',
          active: '#4A1E7A',
          gold: '#C59B48',
          tint: '#FAF8FD',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

