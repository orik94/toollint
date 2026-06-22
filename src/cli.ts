import { pathToFileURL } from "node:url";

import { collectFiles, loadTools, SchemaParseError, type LoadedTool } from "./schema.ts";
import { lintAll, summarize, type Issue } from "./lint.ts";

const USAGE = [
  "usage: toollint [--json] [--strict] <file-or-dir>...",
  "",
  "  --json    print one JSON report",
  "  --strict  treat warnings as errors",
  "  --help    show this message",
].join("\n");

export interface Options {
  targets: string[];
  json: boolean;
  strict: boolean;
  help: boolean;
}

export function parseArgs(argv: string[]): Options {
  const options: Options = { targets: [], json: false, strict: false, help: false };
  for (const arg of argv) {
    if (arg === "--json") options.json = true;
    else if (arg === "--strict") options.strict = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg.startsWith("-")) throw new Error(`unknown flag: ${arg}`);
    else options.targets.push(arg);
  }
  return options;
}

export function formatIssue(issue: Issue): string {
  return `${issue.file}: ${issue.path} [${issue.severity}] ${issue.rule}: ${issue.message}`;
}

export function run(argv: string[], write: (line: string) => void): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    write((error as Error).message);
    write(USAGE);
    return 2;
  }
  if (options.help) {
    write(USAGE);
    return 0;
  }
  if (options.targets.length === 0) {
    write(USAGE);
    return 2;
  }
  const files = collectFiles(options.targets);
  const tools: LoadedTool[] = [];
  const issues: Issue[] = [];
  for (const file of files) {
    try {
      tools.push(...loadTools(file));
    } catch (error) {
      if (!(error instanceof SchemaParseError)) throw error;
      issues.push({ file, path: "-", rule: "parse-error", message: error.message, severity: "error" });
    }
  }
  issues.push(...lintAll(tools));
  const reported: Issue[] = options.strict
    ? issues.map((issue) => (issue.severity === "warn" ? { ...issue, severity: "error" as const } : issue))
    : issues;
  if (options.json) {
    write(JSON.stringify({ files: files.length, tools: tools.length, issues: reported }, null, 2));
  } else {
    for (const issue of reported) write(formatIssue(issue));
  }
  const counts = summarize(reported);
  if (!options.json) write(`${tools.length} tools, ${counts.errors} errors, ${counts.warnings} warnings`);
  return counts.errors > 0 ? 1 : 0;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = run(process.argv.slice(2), (line) => console.log(line));
}
