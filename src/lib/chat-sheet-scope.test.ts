import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readSelectedSheets, requireSelectedSheet, selectedSheetScope } from "./chat-sheet-scope";

describe("selected months are mandatory", () => {
  const months = ["NOVEMBRO", "OUTUBRO", "SETEMBRO", "AGOSTO"];
  it("uses all marked months instead of the old conversation month", () => {
    assert.deepEqual(selectedSheetScope(months, "MAIO", [...months, "MAIO"]), months);
  });
  it("reads every marked month again for every question", async () => {
    const calls: string[] = [];
    const read = async (title: string) => {
      calls.push(title);
      return title;
    };
    assert.deepEqual(await readSelectedSheets(months, read), months);
    await readSelectedSheets(months, read);
    assert.deepEqual(calls, [...months, ...months]);
  });
  it("rejects searches and actions outside the marked months", () => {
    assert.throws(() => requireSelectedSheet("MAIO", months), /meses marcados/);
    assert.doesNotThrow(() => requireSelectedSheet("OUTUBRO", months));
  });
  it("does not silently skip a missing selected month", () => {
    assert.throws(() => selectedSheetScope(months, "MAIO", ["MAIO"]), /não está disponível/);
  });
  it("does not answer with a partial selection if a selected month cannot be read", async () => {
    await assert.rejects(
      readSelectedSheets(months, async (title) => {
        if (title === "SETEMBRO") throw new Error("Falha na leitura");
        return title;
      }),
      /Falha na leitura/,
    );
  });
});
