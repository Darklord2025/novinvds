import { fetchMarketSnapshot } from "./supabase/functions/_shared/market-data";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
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
        const builtAt = new Date().toISOString();
        const version = JSON.parse(readFileSync(path.join(__dirname, "package.json"), "utf8")).version;
        const git = (args:string[]) => promisify(execFile)("git",args,{cwd:__dirname,timeout:3500,windowsHide:true}).then(r=>r.stdout.trim());
        server.middlewares.use("/__novin_version", async (req:any,res:any)=>{
          res.setHeader("Cache-Control","no-store");
          if(req.method!=="GET" || !["::1","127.0.0.1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress)){
            res.statusCode=404;
            return res.end();
          }
          res.setHeader("Content-Type","application/json");
          try {
            const [branch,sha,status]=await Promise.all([
              git(["branch","--show-current"]),git(["rev-parse","HEAD"]),git(["status","--porcelain"])
            ]);
            res.end(JSON.stringify({version,branch:branch||"HEAD",sha,builtAt,dirty:!!status,environment:mode}));
          } catch {
            res.statusCode=503;
            res.end("{}");
          }
        });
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
