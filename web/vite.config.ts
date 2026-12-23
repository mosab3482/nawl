import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const API = process.env.API_URL ?? "http://127.0.0.1:4100";
const PUBLIC = fileURLToPath(new URL("public", import.meta.url));

/** Writes the list of built files into the service worker, so the app opens without a connection. */
function offline(): Plugin {
  let out = "";
  return {
    name: "nawl-offline",
    apply: "build",
    configResolved: (config) => void (out = resolve(config.root, config.build.outDir)),
    writeBundle(_, bundle) {
      const fonts = readdirSync(`${PUBLIC}/fonts`).filter((file) => /\.(woff2|css)$/.test(file)).map((file) => `/fonts/${file}`);
      const built = Object.keys(bundle).filter((file) => file !== "index.html" && !file.endsWith(".map")).map((file) => `/${file}`);
      const files = ["/", "/boot.js", "/favicon.svg", "/manifest.webmanifest", ...fonts, ...built];
      const version = createHash("sha256").update(files.join()).update(readFileSync(`${out}/index.html`)).digest("hex").slice(0, 12);
      const worker = readFileSync(`${PUBLIC}/sw.js`, "utf8").replace('"__VERSION__"', JSON.stringify(version)).replace('["__FILES__"]', JSON.stringify(files));
      writeFileSync(`${out}/sw.js`, worker);
    },
  };
}

export default defineConfig({
  plugins: [react(), offline()],
  build: { outDir: "dist", emptyOutDir: true, assetsInlineLimit: 0 },
  server: { port: 4101, strictPort: true, proxy: { "/api": API, "/calendar": API } },
});
