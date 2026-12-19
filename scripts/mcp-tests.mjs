import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
import { buildMcp, externalNpmSpecifier, portableMcpPlugin } from "./mcp-build.mjs";

test("Windows, UNC and POSIX local paths are not external npm packages", () => {
  const versions = { "@lovable.dev/mcp-js": "3.1.1", "@supabase/supabase-js": "2.75.0" };
  for (const file of ["C:\\work\\project\\src\\lib\\mcp\\index.ts", "C:/work/project/index.ts", "\\\\server\\share\\index.ts", "/work/project/index.ts", "./tools/list-hosting-services"]) {
    assert.equal(externalNpmSpecifier(file, versions), null);
  }
  assert.equal(externalNpmSpecifier("@lovable.dev/mcp-js/stacks/supabase", versions), "npm:@lovable.dev/mcp-js@3.1.1/stacks/supabase");
  assert.throws(() => externalNpmSpecifier("unapproved-package", versions));
  assert.throws(() => externalNpmSpecifier("@lovable.dev/mcp-js", {}));
});

test("MCP builds reproducibly from local sources and exact locked external versions", async () => {
  const first = await buildMcp(), second = await buildMcp();
  assert.equal(first.code, second.code);
  assert.equal(first.code, await readFile("supabase/functions/mcp/index.ts", "utf8"));
  assert.ok(first.inputs.some((file) => /list-hosting-services\.ts$/.test(file)));
  assert.ok(first.inputs.some((file) => /[/\\]mcp[/\\]supabase\.ts$/.test(file)));
  const ast = ts.createSourceFile("mcp.ts", first.code, ts.ScriptTarget.Latest, true);
  assert.equal(ast.parseDiagnostics.length, 0);
  const imports = ast.statements.filter(ts.isImportDeclaration).map((node) => node.moduleSpecifier.text);
  const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
  assert.equal(imports.length, 4);
  for (const specifier of imports) {
    const name = specifier.startsWith("npm:@lovable.dev/mcp-js@") ? "@lovable.dev/mcp-js" : "@supabase/supabase-js";
    assert.ok(specifier.startsWith(`npm:${name}@${lock.packages[`node_modules/${name}`].version}`));
  }
  assert.doesNotMatch(first.code, /npm:[A-Za-z]:|[A-Za-z]:\\|file:\/\/|import\.meta\.env/);
});

test("bundled tool retains authentication and scopes reads with the caller token", async () => {
  const { code } = await buildMcp();
  const tools = [];
  let served, clientOptions, selected, fromTable, reads = 0;
  const query = {
    select(fields) { selected = fields; return this; },
    order() { return this; },
    async limit() { reads++; return { data: [{ id: "owned", service_name: "Owned service", status: "active", panel_type: "hosting" }], error: null }; },
  };
  const executable = code.replace(/^import .*;\r?\n/gm, "");
  new Function("auth", "defineMcp", "defineTool", "createClient", "createSupabaseHandler", "Deno", executable)(
    { oauth: { issuer: (config) => config } },
    (config) => config,
    (tool) => { tools.push(tool); return tool; },
    (_url, _key, options) => { clientOptions = options; return { from: (table) => { fromTable = table; return query; } }; },
    (config, options) => { assert.equal(options.functionName, "mcp"); assert.equal(config.auth.acceptedAudiences, "authenticated"); return () => {}; },
    { serve: (handler) => { served = handler; } },
  );
  assert.equal(typeof served, "function");
  assert.equal(tools[0].name, "list_hosting_services");
  const denied = await tools[0].handler({}, { isAuthenticated: () => false });
  assert.equal(denied.isError, true);
  assert.equal(reads, 0);
  await assert.rejects(() => tools[0].handler({}, { isAuthenticated: () => true, getToken: () => null }));
  assert.equal(reads, 0);
  const originalUrl = process.env.SUPABASE_URL, originalKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  process.env.SUPABASE_URL = "https://example.test";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-public-key";
  try {
    const result = await tools[0].handler({}, { isAuthenticated: () => true, getToken: () => "caller-test-token" });
    assert.equal(clientOptions.global.headers.Authorization, "Bearer caller-test-token");
    assert.equal(fromTable, "hosting_services");
    assert.doesNotMatch(selected, /password|secret|card/i);
    assert.equal(result.structuredContent.services[0].id, "owned");
  } finally {
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = originalKey;
  }
});

test("Vite regeneration keeps the portable output intact", async () => {
  const plugin = portableMcpPlugin();
  await plugin.configResolved({ root: process.cwd() });
  const before = await readFile("supabase/functions/mcp/index.ts", "utf8");
  await plugin.buildStart();
  assert.equal(await readFile("supabase/functions/mcp/index.ts", "utf8"), before);
  assert.equal(plugin.api.urlPath, "/functions/v1/mcp");
});
