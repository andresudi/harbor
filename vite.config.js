import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'vendor-three', test: /node_modules\/three/ }],
        },
      },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.js'],
  },
});
