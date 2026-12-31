import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import vue from 'eslint-plugin-vue'
import globals from 'globals'
import ts from 'typescript-eslint'

export default defineConfig([
  { ignores: ['dist/', 'coverage/'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...vue.configs['flat/recommended'],
  { rules: { curly: ['error', 'all'] } },
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: { parser: ts.parser },
    },
  },
  {
    files: ['src/**/*.{ts,vue}', 'tests/fixtures/**/*.ts'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/**/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['vue', 'vue/**', '@vue/**', 'konva', 'konva/**', '**/*.vue'],
          message: 'Keep Vue and Konva at the UI boundary.',
        }],
      }],
    },
  },
  {
    files: ['eslint.config.js', 'vite.config.ts', 'server/**/*.js'],
    languageOptions: { globals: globals.node },
  },
])
