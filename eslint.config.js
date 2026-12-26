// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const words = require('./scripts/eslintWords');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    files: ['src/**/*.{ts,tsx,js}'],
    ignores: [
      'src/**/*.test.*',
      'src/model/i18n.js',
      'src/lib/i18n/en/**',
      // 화면에 보이지 않는 한글: 웹뷰에 넣는 코드의 주석 · 자음으로 이름 찾기
      'src/model/trackDecoder.js',
      'src/features/editor/panels/nameSearch.ts',
    ],
    plugins: { formplay: { rules: { words } } },
    rules: { 'formplay/words': 'error' },
  },
]);
