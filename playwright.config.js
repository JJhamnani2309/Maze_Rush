import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 65000,
  workers: 2,
  webServer: {
    command: "node apps/server/index.js",
    port: 4317,
    env: { PORT: "4317", NODE_ENV: "test", TEST_SCALE: "0.095" },
  },
  use: { baseURL: "http://127.0.0.1:4317", screenshot: "only-on-failure" },
  outputDir: "output/playwright",
  projects: ["chromium", "firefox"].map((browserName) => ({
    name: browserName,
    use: { browserName },
  })),
});
