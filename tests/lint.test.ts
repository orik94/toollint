import test from "node:test";
import assert from "node:assert/strict";

import { lintAll, lintTool, summarize } from "../src/lint.ts";
import { parseBundle, SchemaParseError } from "../src/schema.ts";

const BASE = JSON.stringify({
  name: "search_docs",
  description: "Search the documentation index.",
  parameters: {
    type: "object",
    properties: { query: { type: "string" }, limit: { type: "integer" } },
    required: ["query"],
  },
});

function load(file: string, text: string) {
  return parseBundle(file, text)[0];
}

function rules(text: string): string[] {
  return lintTool(load("tool.json", text)).map((issue) => issue.rule);
}

test("clean tool reports nothing", () => {
  assert.deepEqual(lintTool(load("search.json", BASE)), []);
});

test("required key missing from properties is an error", () => {
  const text = JSON.stringify({
    name: "a",
    description: "does a thing",
    parameters: { type: "object", properties: {}, required: ["query"] },
  });
  const issues = lintTool(load("a.json", text));
  const found = issues.find((issue) => issue.rule === "required-unknown");
  assert.ok(found);
  assert.equal(found?.severity, "error");
  assert.equal(found?.path, "parameters.required");
});

test("untyped property is a warning", () => {
  const text = JSON.stringify({
    name: "a",
    description: "does a thing",
    parameters: { type: "object", properties: { query: { description: "free text" } } },
  });
  const issues = lintTool(load("a.json", text));
  assert.ok(issues.some((issue) => issue.rule === "property-type-missing" && issue.severity === "warn"));
});

test("parameters must be an object schema", () => {
  const text = JSON.stringify({ name: "a", description: "does a thing", parameters: { type: "string" } });
  assert.deepEqual(rules(text), ["parameters-object"]);
});

test("bad tool names are rejected", () => {
  const text = JSON.stringify({ name: "has space", description: "does a thing", parameters: { type: "object", properties: {} } });
  assert.ok(rules(text).includes("tool-name"));
});

test("duplicate tool names across files", () => {
  const issues = lintAll([load("one.json", BASE), load("two.json", BASE)]);
  const dupes = issues.filter((issue) => issue.rule === "duplicate-tool-name");
  assert.equal(dupes.length, 1);
  assert.equal(dupes[0].file, "two.json");
});

test("bundle with a tools array flattens", () => {
  const text = JSON.stringify({
    tools: [
      { name: "x", description: "does x well", parameters: { type: "object", properties: { q: { type: "string" } } } },
      { name: "y", description: "does y well", parameters: { type: "object", properties: { q: { type: "string" } } } },
    ],
  });
  assert.equal(parseBundle("bundle.json", text).length, 2);
});

test("invalid json raises a parse error", () => {
  assert.throws(() => parseBundle("bad.json", "{"), SchemaParseError);
});

test("summary counts severities", () => {
  const counts = summarize([
    { file: "a.json", path: "name", rule: "tool-name", message: "m", severity: "warn" },
    { file: "b.json", path: "name", rule: "tool-name", message: "m", severity: "error" },
    { file: "c.json", path: "name", rule: "tool-name", message: "m", severity: "error" },
  ]);
  assert.deepEqual(counts, { errors: 2, warnings: 1 });
});
