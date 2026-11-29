import { defineConfig, devices } from "@playwright/test";

// Runs the browser half of the determinism check: the same scenario must
// produce byte-identical saves in Node, Chromium and Firefox.
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  reporter: process.env.CI ? "github" : "list",
  webServer: {
    command: "pnpm --filter @scaling-law/client preview --port 4173 --strictPort",
    url: "http://localhost:4173/determinism.html",
    reuseExistingServer: !process.env.CI,
  },
  use: { baseURL: "http://localhost:4173" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  ],
});
