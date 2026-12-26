// Styles for the new React app. Colours match the old pages so students see one product.
module.exports = {
  content: { relative: true, files: ['./app/index.html', './apps/web/src/**/*.{ts,tsx}', './packages/ui/src/**/*.{ts,tsx}'] },
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'], card: ['"Noto Serif"', 'Charter', 'Cambria', 'Georgia', '"Noto Serif Bengali"', 'serif'] },
      colors: {
        bar: '#0d3a33',
        // Flashcard workspace.
        fc: { ivory: '#F7F6F0', mist: '#E9EFE8', sage: '#ADC2B0', forest: '#173E35', char: '#26332D' },
        brand: { DEFAULT: '#0f3e36', dark: '#0a2e28', bright: '#17705b', soft: '#e8f2ef', edge: '#8fb5aa' },
        ink: '#0d1f1c', mute: '#51625f', line: '#dfe4e2', page: '#f7f9f8',
        right: { DEFAULT: '#146c43', soft: '#e8f5ee' }, wrong: { DEFAULT: '#a3341f', soft: '#fcefeb' },
        flag: { DEFAULT: '#8c5a00', soft: '#fbf1d8' },
      },
    },
  },
};
