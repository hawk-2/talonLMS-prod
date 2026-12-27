import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { version } from "../package.json";
import { extensionZip } from "./extension-zip.ts";

/** The parts of the sign-in proxy that have to be files of their own. */
function signInFiles(): Plugin {
  const require = createRequire(import.meta.url);
  const folder = (name: string) => dirname(require.resolve(name));
  const proxy = folder("@mercuryworkshop/scramjet");
  const controller = folder("@mercuryworkshop/scramjet-controller");
  const files = () =>
    new Map<string, string | Buffer>([
      ...["scramjet.js", "scramjet.wasm"].map(
        (name) => [`signin/proxy/${name}`, readFileSync(join(proxy, name))] as const,
      ),
      ...["controller.api.js", "controller.inject.js", "controller.sw.js"].map(
        (name) => [`signin/proxy/${name}`, readFileSync(join(controller, name))] as const,
      ),
      // Empty means this copy can't link that service from a hosted page, or show Google's list of
      // files. All three values are public.
      [
        "signin/config.json",
        JSON.stringify({
          relay: process.env.TALON_RELAY ?? "",
          google: process.env.TALON_GOOGLE_CLIENT ?? "",
          picker: process.env.TALON_GOOGLE_PICKER ?? "",
        }),
      ],
    ]);
  const type = (name: string) =>
    name.endsWith(".js")
      ? "text/javascript"
      : name.endsWith(".wasm")
        ? "application/wasm"
        : "application/json";
  return {
    name: "sign-in-files",
    generateBundle() {
      for (const [fileName, source] of files()) this.emitFile({ type: "asset", fileName, source });
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const name = (request.url ?? "").split("?")[0]!.slice(1);
        const file = files().get(name);
        if (file === undefined) return next();
        response.setHeader("content-type", type(name));
        response.end(file);
      });
    },
  };
}

/** Puts /boot.js inside the page, so the first frame doesn't wait for another request. */
function bootInPage(): Plugin {
  const tag = '<script src="/boot.js"></script>';
  return {
    name: "boot-in-page",
    transformIndexHtml: {
      order: "post",
      handler: (html) =>
        html.replace(tag, () => {
          const code = readFileSync(resolve(import.meta.dirname, "public/boot.js"), "utf8");
          return `<script>\n${code}</script>`;
        }),
    },
  };
}

/**
 * Downloads the school linking code alongside the first screen, without making that screen wait for it.
 * It's asked for as soon as Talon starts.
 */
function linkingAhead(): Plugin {
  return {
    name: "linking-ahead",
    transformIndexHtml: {
      order: "post",
      handler: (html, { bundle, path }) => {
        if (path !== "/index.html") return;
        const chunk = Object.values(bundle ?? {}).find(
          (file) => file.type === "chunk" && file.facadeModuleId?.endsWith("/src/ui/hosted.ts"),
        );
        if (chunk?.type !== "chunk") return;
        return [chunk.fileName, ...chunk.imports]
          .filter((file) => !html.includes(file))
          .map((file) => ({
            tag: "link",
            attrs: {
              rel: "modulepreload",
              crossorigin: true,
              fetchpriority: "low",
              href: `/${file}`,
            },
            injectTo: "head" as const,
          }));
      },
    },
  };
}

/** The browser extension, ready to download from Settings. */
function extensionDownload(): Plugin {
  const fileName = "talon-extension.zip";
  const zip = () => extensionZip(resolve(import.meta.dirname, "../extension"));
  return {
    name: "extension-download",
    generateBundle() {
      this.emitFile({ type: "asset", fileName, source: zip() });
    },
    configureServer(server) {
      server.middlewares.use(`/${fileName}`, (_request, response) => {
        response.setHeader("content-type", "application/zip");
        response.end(zip());
      });
    },
  };
}

/** Names the release in the page source, so a live copy can be matched to CHANGELOG.md. */
function versionInPage(): Plugin {
  return {
    name: "version-in-page",
    transformIndexHtml: () => [
      { tag: "meta", attrs: { name: "talon-version", content: version }, injectTo: "head" },
    ],
  };
}

export default defineConfig({
  plugins: [bootInPage(), versionInPage(), linkingAhead(), signInFiles(), extensionDownload()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        signin: resolve(import.meta.dirname, "signin/index.html"),
        google: resolve(import.meta.dirname, "google/index.html"),
        privacy: resolve(import.meta.dirname, "privacy/index.html"),
      },
    },
  },
});
