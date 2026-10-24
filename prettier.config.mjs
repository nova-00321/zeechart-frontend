export default {
  semi: true,
  singleQuote: true,
  trailingComma: 'all',
  printWidth: 100,
  tabWidth: 2,
  endOfLine: 'lf',
  plugins: ['prettier-plugin-tailwindcss'],
  // Tailwind v4: tells the class sorter where the theme (custom tokens) lives.
  tailwindStylesheet: './src/shared/theme/index.css',
};
