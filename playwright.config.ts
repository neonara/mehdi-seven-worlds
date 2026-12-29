import { defineConfig } from '@playwright/test';

const PORT = 4317;

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  // The tests render in software so they run anywhere. That is only a few frames
  // per second, and movement is capped per frame, so walking takes a while.
  timeout: 120_000,
  expect: { timeout: 25_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // New Game plays the opening film by default; the specs that are not about it go straight into the game.
    storageState: {
      cookies: [],
      origins: [{ origin: `http://127.0.0.1:${PORT}`, localStorage: [{ name: 'mehdi.opening', value: 'never' }] }],
    },
    // Software by default so the tests run anywhere. PW_GPU=1 uses the graphics card.
    launchOptions: {
      args: process.env.PW_GPU
        ? // The blocklist flag also forces hardware video decoding, which crashes on the opening film here.
          ['--use-angle=gl', '--ignore-gpu-blocklist', '--disable-accelerated-video-decode']
        : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
  },
});
