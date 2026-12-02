import { defineConfig } from "vite";

function getOutDir() {
  console.log("process.env.SAITURI_ENV", process.env.SAITURI_ENV);
  if (process.env.SAITURI_ENV === "test") {
    console.log("returning test dist");
    return "../../dist-test";
  }
  return "../../dist";
}

export default defineConfig({
  publicDir: "../../public",
  cacheDir: `../../vite-cache/${process.env.SAITURI_ENV ?? "development"}`,
  build: {
    outDir: getOutDir(),
    rolldownOptions: {
      onwarn(warning, defaultHandler) {
        // react-router marks its modules with "use client" for React Server Components, irrelevant in an SPA
        if (warning.code === "MODULE_LEVEL_DIRECTIVE" && warning.message.includes('"use client"')) {
          return;
        }
        defaultHandler(warning);
      },
    },
  },
  server: {
    port: 1234,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
      },
    },
  },
});
