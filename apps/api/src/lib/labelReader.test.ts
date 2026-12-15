import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { HttpError } from "./http.ts";
import { TINY_JPEG } from "./labelReader.fixture.ts";
import { checkImage, FAKE_LABEL, LabelUnreadableError, parseLabel, readLabel, setLabelReaderForTests } from "./labelReader.ts";

const raw = (patch: Record<string, unknown> = {}, values: Record<string, unknown> = {}) => ({
  ...structuredClone(FAKE_LABEL),
  ...patch,
  values: { ...FAKE_LABEL.values, ...values },
});

const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof HttpError ? e.status : -1;
  }
  return 0;
};

describe("leitura da tabela: validação da resposta do modelo", () => {
  test("aceita a leitura completa e mantém os valores da porção", () => {
    const label = parseLabel(raw());
    assert.equal(label.name, "Granola tradicional");
    assert.equal(label.servingAmount, 40);
    assert.equal(label.servingUnit, "g");
    assert.equal(label.servingName, "½ xícara");
    assert.equal(label.values.kcal, 176);
    assert.equal(label.values.fat, 5.6);
    assert.equal(label.values.potassiumMg, null);
    assert.deepEqual(label.uncertain, ["addedSugars", "fiber"]);
  });

  test("limpa textos, arredonda números e ignora chaves incertas desconhecidas", () => {
    const label = parseLabel(raw({ name: "  Leite   integral ", servingName: "   ", servingUnit: "ml", servingAmount: 200.004, uncertain: ["kcal", "kcal", "vitaminaZ"] }, { protein: 6.456 }));
    assert.equal(label.name, "Leite integral");
    assert.equal(label.servingName, null);
    assert.equal(label.servingUnit, "ml");
    assert.equal(label.servingAmount, 200);
    assert.equal(label.values.protein, 6.46);
    assert.deepEqual(label.uncertain, ["kcal"]);
  });

  test("sem unidade da porção, assume gramas", () => {
    assert.equal(parseLabel(raw({ servingUnit: null })).servingUnit, "g");
  });

  test("foto que não é tabela, sem porção ou sem calorias: 422", () => {
    assert.equal(status(() => parseLabel(raw({ readable: false }))), 422);
    assert.equal(status(() => parseLabel(raw({ servingAmount: null }))), 422);
    assert.equal(status(() => parseLabel(raw({ servingAmount: 0 }))), 422);
    assert.equal(status(() => parseLabel(raw({}, { kcal: null }))), 422);
    assert.ok(new LabelUnreadableError().message.includes("tabela"));
  });

  test("formato inesperado: 502", () => {
    assert.equal(status(() => parseLabel(null)), 502);
    assert.equal(status(() => parseLabel("texto")), 502);
    assert.equal(status(() => parseLabel(raw({}, { kcal: "176" }))), 502);
    assert.equal(status(() => parseLabel(raw({}, { kcal: -1 }))), 502);
    assert.equal(status(() => parseLabel(raw({ servingUnit: "xícara" }))), 502);
    const { sodiumMg: _, ...withoutSodium } = FAKE_LABEL.values;
    assert.equal(status(() => parseLabel({ ...FAKE_LABEL, values: withoutSodium })), 502);
  });
});

describe("leitura da tabela: foto", () => {
  test("aceita JPEG em base64, com ou sem prefixo data:", () => {
    assert.equal(checkImage(TINY_JPEG), TINY_JPEG);
    assert.equal(checkImage(`data:image/jpeg;base64,${TINY_JPEG}`), TINY_JPEG);
  });

  test("recusa o que não é JPEG, base64 inválido e foto grande demais", () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(200)]).toString("base64");
    assert.equal(status(() => checkImage(png)), 400);
    assert.equal(status(() => checkImage("não é base64 ".repeat(20))), 400);
    assert.equal(status(() => checkImage("abc")), 400);
    assert.equal(status(() => checkImage("A".repeat(4_000_004))), 413);
  });
});

describe("leitura da tabela: leitor", () => {
  afterEach(() => {
    setLabelReaderForTests(undefined);
    delete process.env.LABEL_READER;
  });

  test("LABEL_READER=fake devolve os valores fixos sem rede", async () => {
    process.env.LABEL_READER = "fake";
    const label = await readLabel(TINY_JPEG);
    assert.equal(label.values.kcal, 176);
    assert.equal(label.servingName, "½ xícara");
  });

  test("leitor injetado recebe a foto sem prefixo e passa pela validação", async () => {
    let received = "";
    setLabelReaderForTests(async (img) => {
      received = img;
      return raw({ readable: false });
    });
    await assert.rejects(readLabel(`data:image/jpeg;base64,${TINY_JPEG}`), (e: unknown) => e instanceof HttpError && e.status === 422);
    assert.equal(received, TINY_JPEG);
  });
});

import { extractJson } from "./labelReader";

describe("extractJson", () => {
  test("aceita JSON puro, com cerca de código e com texto em volta", () => {
    assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
    assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
    assert.deepEqual(extractJson('Aqui está: {"a":{"b":2}} pronto'), { a: { b: 2 } });
  });
  test("recusa texto sem JSON", () => {
    assert.throws(() => extractJson("não consegui"), /formato inesperado/);
    assert.throws(() => extractJson("{quebrado"), /formato inesperado/);
  });
});
