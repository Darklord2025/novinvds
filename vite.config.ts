import { fetchMarketSnapshot } from "./supabase/functions/_shared/market-data";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { createHash } from "node:crypto";
import { componentTagger } from "lovable-tagger";
import { portableMcpPlugin } from "./scripts/mcp-build.mjs";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Linked worktrees can share node_modules, but not optimized React modules.
  cacheDir: path.join("node_modules", ".vite", createHash("sha256").update(__dirname).digest("hex").slice(0, 16)),
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    mode === "development" && {
      name: "local-market-rates",
      configureServer(server: any) {
        server.middlewares.use(
          "/api/market-rates",
          async (_req: any, res: any) => {
            try {
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(await fetchMarketSnapshot()));
            } catch {
              res.statusCode = 503;
              res.end("{}");
            }
          },
        );
      },
    },
    portableMcpPlugin(),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
