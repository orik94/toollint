import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface PropertySchema {
  type?: string;
  description?: string;
  enum?: JsonValue[];
  const?: JsonValue;
  $ref?: string;
  anyOf?: PropertySchema[];
  items?: PropertySchema;
  properties?: Record<string, PropertySchema>;
  required?: string[];
}

export interface ToolSchema {
  name?: string;
  description?: string;
  parameters?: PropertySchema;
}

export interface LoadedTool {
  file: string;
  tool: ToolSchema;
}

export class SchemaParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchemaParseError";
  }
}

export function parseBundle(file: string, text: string): LoadedTool[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new SchemaParseError(`invalid JSON: ${(error as Error).message}`);
  }
  const holder = parsed as { tools?: unknown } | null;
  const entries: unknown[] = Array.isArray(parsed)
    ? parsed
    : holder && typeof holder === "object" && Array.isArray(holder.tools)
      ? holder.tools
      : [parsed];
  return entries.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new SchemaParseError(`entry ${index} is not a tool object`);
    }
    return { file, tool: entry as ToolSchema };
  });
}

export function loadTools(file: string): LoadedTool[] {
  return parseBundle(file, readFileSync(file, "utf8"));
}

export function collectFiles(targets: string[]): string[] {
  const files: string[] = [];
  for (const target of targets) {
    let isDir = false;
    try {
      isDir = statSync(target).isDirectory();
    } catch {
      isDir = false;
    }
    if (!isDir) {
      files.push(target);
      continue;
    }
    for (const entry of readdirSync(target).sort()) {
      if (entry.endsWith(".json")) files.push(join(target, entry));
    }
  }
  return files;
}
