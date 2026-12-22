/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      // `font-semibold` is weight 600, and on the test phone (Samsung SM-G781B, React Native 0.88) text at exactly 600 loses
      // its last word when it is wider than a few words: "Book this slot today" drew as "Book this slot". 400, 500, 700 and
      // 800 all draw in full. So semibold is mapped to 700 here, once, and every `font-semibold` in the app is safe.
      fontWeight: { semibold: '700' },
    },
  },
  plugins: [],
};
