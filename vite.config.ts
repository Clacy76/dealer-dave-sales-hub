// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
import { liveVoiceDev } from "./live-vite-plugin";
import path from "node:path";

export default defineConfig({
  vite: {
    resolve: {
      alias: {
        "entities/lib/decode.js": path.resolve(process.cwd(), "node_modules/entities/lib/decode.js"),
        "entities/lib/encode.js": path.resolve(process.cwd(), "node_modules/entities/lib/encode.js"),
        entities: path.resolve(process.cwd(), "node_modules/entities"),
      },
    },
    plugins: [
      liveVoiceDev(),
      VitePWA({
        strategies: "generateSW",
        registerType: "autoUpdate",
        injectRegister: null, // src/lib/pwa/register.ts is the only registrar
        manifest: false, // per-experience manifests live in /public
        devOptions: { enabled: false },
        includeAssets: ["offline.html", "icon-192.png"],
        workbox: {
          swDest: "sw.js",
          globPatterns: ["**/*.{js,css,woff2}"],
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          // Only HTML navigations (NetworkFirst, offline page fallback) and hashed static assets.
          // API, server functions, auth and storage responses are never cached, so no dealership or shopper data is stored by the worker.
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) => request.mode === "navigate" && !url.pathname.startsWith("/~oauth") && !url.pathname.startsWith("/api/"),
              handler: "NetworkFirst",
              options: { cacheName: "dealeriq-pages", networkTimeoutSeconds: 6, expiration: { maxEntries: 1 }, precacheFallback: { fallbackURL: "/offline.html" }, plugins: [{ cacheWillUpdate: async () => null }] },
            },
          ],
          additionalManifestEntries: [{ url: "/offline.html", revision: "1" }, { url: "/icon-192.png", revision: "1" }],
        },
      }),
    ],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
