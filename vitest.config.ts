import { quickpickle } from "quickpickle";
import { defineConfig } from "vitest/config";

// The scenarios (tests/features/), Gherkin run by quickpickle on vitest, in
// jsdom for the panel. The drawing (src/draw.ts) needs WebGL, which jsdom
// has not: the example page is how it is seen. The LCOV report goes to the
// CI's sonar job (coverage/lcov.info).
export default defineConfig({
  plugins: [quickpickle()],
  test: {
    environment: "jsdom",
    include: ["tests/features/*.feature"],
    setupFiles: ["tests/setup.ts", "tests/pgraph.steps.ts"],
    server: { deps: { inline: ["quickpickle"] } },
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/draw.ts"],
      reporter: ["text-summary", "lcov"],
      reportsDirectory: "coverage",
    },
  },
});
