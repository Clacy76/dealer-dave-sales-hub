// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
import { liveVoiceDev } from "./live-vite-plugin";

// ssh2 (read-only SFTP test) optionally loads two native add-ons inside try/catch and falls back to plain JavaScript,
// and starts a WebAssembly helper used only by the ChaCha20-Poly1305 cipher. The published server can load neither,
// so the build swaps the add-ons for a module that throws when required and the helper for an inert one;
// sftp-direct.server.ts never offers that cipher.
const NATIVE_STUB = "\0native-addon-unavailable";
const POLY_STUB = "\0ssh2-poly1305-unavailable";
const nativeAddonStub = {
  name: "native-addon-stub",
  apply: "build" as const,
  enforce: "pre" as const,
  resolveId(id: string, importer?: string) {
    if (id.endsWith(".node") || id === "cpu-features") return NATIVE_STUB;
    if (id.endsWith("crypto/poly1305.js") && importer?.includes("ssh2")) return POLY_STUB;
    return null;
  },
  load(id: string) {
    if (id === NATIVE_STUB) return 'throw new Error("native add-on unavailable");';
    if (id === POLY_STUB) return "module.exports = () => Promise.resolve({ _malloc: () => 0, HEAPU8: new Uint8Array(16), cwrap: () => () => { throw new Error('cipher unavailable'); } });";
    return null;
  },
};

export default defineConfig({
  vite: {
    server: {
      // Render proxies the preview/dev server; Vite blocks unknown Host headers by default.
      allowedHosts: ["dealer-dave-sales-hub.onrender.com"],
    },
    plugins: [
      nativeAddonStub,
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
