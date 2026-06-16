import type { LoadedTool, PropertySchema } from "./schema.ts";

export type Severity = "error" | "warn";

export interface Issue {
  file: string;
  path: string;
  rule: string;
  message: string;
  severity: Severity;
}

const NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const SHAPE_KEYS = ["type", "$ref", "anyOf", "oneOf", "allOf", "const", "enum"];

function hasShape(prop: PropertySchema): boolean {
  return SHAPE_KEYS.some((key) => key in prop);
}

function checkRequired(
  file: string,
  path: string,
  required: string[] | undefined,
  props: Record<string, PropertySchema>,
  issues: Issue[],
): void {
  if (!required) return;
  const seen = new Set<string>();
  for (const name of required) {
    if (typeof name !== "string" || name.trim().length === 0) {
      issues.push({ file, path, rule: "required-invalid", message: "required entry must be a non-empty string", severity: "error" });
      continue;
    }
    if (seen.has(name)) {
      issues.push({ file, path, rule: "required-duplicate", message: `"${name}" is listed twice`, severity: "warn" });
      continue;
    }
    seen.add(name);
    if (!(name in props)) {
      issues.push({ file, path, rule: "required-unknown", message: `"${name}" is required but missing from properties`, severity: "error" });
    }
  }
}

function checkProperty(file: string, path: string, prop: PropertySchema, issues: Issue[]): void {
  if (!hasShape(prop)) {
    issues.push({ file, path, rule: "property-type-missing", message: "property declares no type or composition keyword", severity: "warn" });
  }
  if (prop.type === "object") {
    const props = prop.properties ?? {};
    if (Object.keys(props).length === 0) {
      issues.push({ file, path, rule: "object-without-properties", message: "object schema has no properties", severity: "warn" });
    }
    checkRequired(file, `${path}.required`, prop.required, props, issues);
    for (const [key, child] of Object.entries(props)) {
      checkProperty(file, `${path}.properties.${key}`, child, issues);
    }
  }
  if (prop.type === "array" && prop.items) {
    checkProperty(file, `${path}.items`, prop.items, issues);
  }
}

export function lintTool(loaded: LoadedTool): Issue[] {
  const { file, tool } = loaded;
  const issues: Issue[] = [];
  if (typeof tool.name !== "string" || !NAME_PATTERN.test(tool.name)) {
    issues.push({ file, path: "name", rule: "tool-name", message: "name missing or not matching [A-Za-z0-9_-]{1,64}", severity: "error" });
  }
  if (typeof tool.description !== "string" || tool.description.trim().length < 8) {
    issues.push({ file, path: "description", rule: "tool-description", message: "description should say when the model may call this tool", severity: "warn" });
  }
  const params = tool.parameters;
  if (!params || params.type !== "object") {
    issues.push({ file, path: "parameters", rule: "parameters-object", message: "parameters must be an object schema", severity: "error" });
    return issues;
  }
  checkRequired(file, "parameters.required", params.required, params.properties ?? {}, issues);
  for (const [key, child] of Object.entries(params.properties ?? {})) {
    checkProperty(file, `parameters.properties.${key}`, child, issues);
  }
  return issues;
}

export function lintAll(tools: LoadedTool[]): Issue[] {
  const issues: Issue[] = [];
  const seen = new Map<string, string[]>();
  for (const loaded of tools) {
    issues.push(...lintTool(loaded));
    const name = loaded.tool.name;
    if (typeof name === "string" && name.length > 0) {
      const files = seen.get(name) ?? [];
      files.push(loaded.file);
      seen.set(name, files);
    }
  }
  for (const [name, files] of seen) {
    for (const file of files.slice(1)) {
      issues.push({ file, path: "name", rule: "duplicate-tool-name", message: `"${name}" already declared in ${files[0]}`, severity: "error" });
    }
  }
  return issues;
}

export function summarize(issues: Issue[]): { errors: number; warnings: number } {
  let errors = 0;
  let warnings = 0;
  for (const issue of issues) {
    if (issue.severity === "error") errors += 1;
    else warnings += 1;
  }
  return { errors, warnings };
}
