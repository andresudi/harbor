import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Lets the budget test tell start-up JavaScript from the exhibits that load after the harbor.
    manifest: true,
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
