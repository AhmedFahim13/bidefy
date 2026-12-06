import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersCacheConfig } from "@vinext/cloudflare/cache/config";

const cache = await createWorkersCacheConfig();

export default defineConfig({
  worker: defineWorker({
    ...cache,
    name: "bidefy-web",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-06",
    // The API is another Worker on the same workers.dev account. Without this flag Cloudflare
    // refuses that fetch with error 1042; with it the request goes over the public internet.
    compatibilityFlags: ["global_fetch_strictly_public"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...cache.env,
      ASSETS: bindings.assets(),
    },
  }),
});
