import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("every spreadsheet read and write requires the dashboard login", () => {
  const source = readFileSync(new URL("./sheets.functions.ts", import.meta.url), "utf8");
  const declarations = source.split("createServerFn(").slice(1);
  assert.ok(declarations.length >= 6);
  for (const declaration of declarations) {
    const beforeHandler = declaration.slice(0, declaration.indexOf(".handler("));
    assert.match(beforeHandler, /\.middleware\(\[requireDashboardAuth\]\)/);
  }
});
