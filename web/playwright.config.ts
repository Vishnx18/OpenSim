import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testDir: "tests",
  reporter: process.env.GITHUB_ACTIONS ? [["line"], ["github"]] : "list",
  webServer: {
    command:
      process.platform === "win32"
        ? ".venv\\Scripts\\python.exe dev.py serve"
        : ".venv/bin/python dev.py serve",
    cwd: "..",
    url: "http://127.0.0.1:8766/api/v1/health",
    reuseExistingServer: false,
  },
  timeout: 15000,
  use: {
    baseURL: "http://127.0.0.1:8766",
    viewport: { width: 1440, height: 960 },
    launchOptions: existsSync("/usr/bin/chromium")
      ? { executablePath: "/usr/bin/chromium" }
      : {},
  },
});
