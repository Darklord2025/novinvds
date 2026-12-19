import type { Plugin } from "vite";

export interface McpBuildOptions {
  root?: string;
  projectRef?: string;
}
export interface McpBuildResult {
  code: string;
  inputs: string[];
}
export function externalNpmSpecifier(specifier: string, versions: Record<string, string | undefined>): string | null;
export function buildMcp(options?: McpBuildOptions): Promise<McpBuildResult>;
export function writeMcp(options?: McpBuildOptions): Promise<McpBuildResult>;
export function portableMcpPlugin(): Plugin & { api: { readonly mcpEntry: string; urlPath: string } };
