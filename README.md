# toollint

Point `toollint` at a folder of tool-calling schemas and it tells you which ones will confuse the model: required keys that are not declared, parameters without a type, duplicate tool names across bundles. Pure Node, no dependencies, runs straight from source with type stripping.

## Quick start

```sh
node --experimental-strip-types src/cli.ts examples/tools
```

```text
examples/tools/search.json: parameters.required [error] required-unknown: "query" is required but missing from properties
examples/tools/search.json: parameters.properties.limit [warn] property-type-missing: property declares no type or composition keyword
2 tools, 1 errors, 1 warnings
```

Exit code 1 means at least one error. Warnings alone exit 0 unless `--strict` is set. A file may hold a single tool, an array of tools, or an object with a `tools` array; directories expand to `*.json`.

## Flags

| flag | effect |
| --- | --- |
| `--json` | emit one JSON report with files, tools and issues |
| `--strict` | promote warnings to errors |
| `--help` | print usage |

## Rules

| rule | severity | catches |
| --- | --- | --- |
| `tool-name` | error | name missing or outside `[A-Za-z0-9_-]{1,64}` |
| `tool-description` | warn | description too short to guide a call |
| `parameters-object` | error | parameters missing or not `type: object` |
| `required-unknown` | error | required key absent from properties |
| `required-duplicate` | warn | same key listed twice |
| `property-type-missing` | warn | property without type or composition keyword |
| `object-without-properties` | warn | nested object with no properties |
| `duplicate-tool-name` | error | same name loaded from two files |
| `parse-error` | error | file is not valid JSON |

## How it works

1. `collectFiles` expands each argument; directories are read in sorted order so reports are stable.
2. `parseBundle` normalises the three bundle shapes into a flat list of `{ file, tool }` pairs.
3. `lintAll` runs the per-tool rules, then compares names across files and reports the later file.

Reports are plain lines by default so they pipe into `grep`. JSON mode prints the same issues with `file`, `path`, `rule`, `severity` and `message` keys.

## Layout

```text
src/schema.ts   bundle parsing, file collection
src/lint.ts     rule set and severity summary
src/cli.ts      flag parsing and report output
tests/          node:test cases per rule
```

## Tests

```sh
node --test --experimental-strip-types tests/
```

Each rule has a positive and a negative case. Fixtures are built inline, so there is no data directory to keep in sync.

## Limitations

Only the part of JSON Schema that tool definitions actually use is inspected: `type`, `properties`, `required`, `items`, `enum`, `const` and the composition keywords. Remote `$ref` targets are not resolved.

Released under the MIT license; see `LICENSE`.
