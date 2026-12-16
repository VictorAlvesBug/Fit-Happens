/**
 * Console para consultar e alterar o MongoDB do Fit Happens.
 *
 *   npm run db:console -w @fit-happens/api              # modo interativo
 *   npm run db:console -w @fit-happens/api -- listar foods '{"ownerId":"abc"}' --limite 5
 *
 * Usa MONGODB_URI (e MONGODB_DB) do ambiente ou de apps/api/.env.local. A URI nunca é exibida.
 * Gravações mostram o que vai mudar e pedem confirmação (use --yes para pular). Não há comando de exclusão.
 */
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { EJSON } from "bson";
import type { Db } from "mongodb";
import { closeDb, getDb } from "../src/lib/mongodb.ts";
import { parseJson, splitArgs, tokenize, toFilter } from "./console/parse.ts";
import { type FoodLike, type Group, type Ingredient, candidates, findByText, isOld, norm, pickReplacement, swapIngredients } from "./console/trocar.ts";
import { type Serving, padronizarPorcoes } from "./console/porcoes-case.ts";

const AJUDA = `Comandos:
  colecoes                                  lista as coleções e quantos registros têm
  contar <col> [filtro]                     conta registros
  listar <col> [filtro] [--limite 20] [--campos a,b] [--ordem campo[:-1]] [--pular N]
  ver <col> <id|filtro>                     mostra um registro completo
  inserir <col> <json>                      grava um registro novo (sem _id, gera um UUID)
  alterar <col> <id|filtro> <json>          altera campos ($set) dos registros que casam com o filtro
  porcoes <col> <filtro> {"servings":[{"name":"xícara","grams":128}]}
                                            junta porções aos registros: mesmo nome é substituído, o resto fica
  porcoes-case [filtro]                     padroniza Xícara e Colher de sopa/chá/café (1ª maiúscula) nos SEUS alimentos
  duplicados <col> <filtro>                 entre os SEUS que casam, mantém o mais completo válido e põe " (old)"
                                            nos outros; se todos já são (old), reativa o mais completo
  trocar-old [--mapa arquivo]               troca, nas suas receitas, alimentos "(old)" pelo válido equivalente;
                                            ajustes à mão em ./scripts/trocas-manuais.txt ("De => Para", "De => -", "De => reativar")
  alimento <json>                           cria um alimento seu: {"name","per100g":{kcal,carbsTotal,fiber,fat,protein,…},"servings":[…]}
  executar <arquivo>                        roda os comandos de um arquivo (um por linha; # comenta)
  ajuda | sair
O filtro é um JSON ({"ownerId":"u1","name":{"$regex":"arroz","$options":"i"}}) ou só o _id.
Em filtros, "@eu" vira o id do dono dos seus alimentos. Datas: {"$date":"2026-12-16T00:00:00Z"}. Opções: --yes (não pede confirmação), --simular (só mostra o que casaria).`;

let mainOwner: string | undefined;
/** O dono dos seus alimentos: o usuário com mais alimentos cadastrados (os outros costumam ser contas de teste). */
async function ownerId(db: Db): Promise<string> {
  if (mainOwner) return mainOwner;
  const owners = await db
    .collection("foods")
    .aggregate<{ _id: string; n: number }>([{ $match: { ownerId: { $type: "string" } } }, { $group: { _id: "$ownerId", n: { $sum: 1 } } }, { $sort: { n: -1 } }])
    .toArray();
  if (owners.length === 0) throw new Error("Nenhum alimento de usuário encontrado.");
  mainOwner = owners[0]!._id;
  console.log(`Dono dos alimentos: ${mainOwner} (${owners[0]!.n} alimentos)${owners.length > 1 ? `; ignorando ${owners.slice(1).map((o) => `${o._id} (${o.n})`).join(", ")}` : ""}`);
  return mainOwner;
}

/** Troca "@eu" pelo id do dono principal em qualquer parte do filtro. */
async function resolveMe<T>(value: T, db: Db): Promise<T> {
  if (value === "@eu") return (await ownerId(db)) as T;
  if (Array.isArray(value)) return (await Promise.all(value.map((v) => resolveMe(v, db)))) as T;
  if (value && typeof value === "object" && value.constructor === Object) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = await resolveMe(v, db);
    return out as T;
  }
  return value;
}

/** Lê os grupos de "mesmo alimento" (padrões de nome) das linhas `porcoes foods …` de um arquivo. */
async function loadGroups(file: string): Promise<Group[]> {
  const toRe = (v: unknown): RegExp | undefined =>
    v && typeof v === "object" && "pattern" in v ? new RegExp(String((v as { pattern: string }).pattern), String((v as { options?: string }).options ?? "")) : undefined;
  const groups: Group[] = [];
  for (const line of (await readFile(file, "utf8")).split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("porcoes foods ")) continue;
    const f = toFilter(tokenize(t)[2]) as { name?: unknown; brand?: unknown };
    const name = toRe(f.name);
    if (name) groups.push({ name, ...(toRe(f.brand) ? { brand: toRe(f.brand)! } : {}) });
    else if (typeof f.name === "string") groups.push({ name: /^/, exactName: f.name, ...(toRe(f.brand) ? { brand: toRe(f.brand)! } : {}) });
  }
  return groups;
}

let ask: (q: string) => Promise<string> = async () => "n";

const show = (v: unknown) => console.log(EJSON.stringify(v as never, undefined, 2, { relaxed: true }));

async function confirm(msg: string, flags: Record<string, string | true>): Promise<boolean> {
  if (flags.yes) return true;
  return /^(s|sim|y|yes)$/i.test((await ask(`${msg} [s/N] `)).trim());
}

async function run(line: string): Promise<boolean> {
  const tokens = tokenize(line);
  const cmd = tokens.shift()?.toLowerCase();
  if (!cmd) return true;
  const { positional: p, flags } = splitArgs(tokens);
  if (cmd === "ajuda" || cmd === "help") return console.log(AJUDA), true;
  if (cmd === "sair" || cmd === "exit") return false;
  const db = await getDb();
  const col = () => {
    if (!p[0]) throw new Error("Informe a coleção. Use 'colecoes' para ver as existentes.");
    return db.collection(p[0]);
  };

  switch (cmd) {
    case "colecoes": {
      for (const c of (await db.listCollections().toArray()).sort((a, b) => a.name.localeCompare(b.name)))
        console.log(`${c.name.padEnd(18)} ${await db.collection(c.name).estimatedDocumentCount()}`);
      return true;
    }
    case "contar":
      console.log(await col().countDocuments(await resolveMe(toFilter(p[1]), db)));
      return true;
    case "listar": {
      const limit = Math.min(Number(flags.limite ?? 20) || 20, 200);
      const projection = typeof flags.campos === "string" ? Object.fromEntries(flags.campos.split(",").map((f) => [f.trim(), 1])) : undefined;
      let cursor = col().find(await resolveMe(toFilter(p[1]), db), { projection }).limit(limit).skip(Number(flags.pular ?? 0) || 0);
      if (typeof flags.ordem === "string") {
        const [f, d] = flags.ordem.split(":");
        cursor = cursor.sort({ [f!]: d === "-1" ? -1 : 1 });
      }
      const docs = await cursor.toArray();
      show(docs);
      console.log(`(${docs.length} registro(s), limite ${limit})`);
      return true;
    }
    case "ver": {
      const doc = await col().findOne(await resolveMe(toFilter(p[1]), db));
      if (doc) show(doc);
      else console.log("Nada encontrado.");
      return true;
    }
    case "inserir": {
      if (!p[1]) throw new Error("Uso: inserir <col> <json>");
      const doc = parseJson(p[1], "Registro");
      doc._id ??= crypto.randomUUID();
      show(doc);
      if (!(await confirm(`Gravar em ${p[0]}?`, flags))) return console.log("Cancelado."), true;
      await col().insertOne(doc as never);
      console.log(`Gravado: ${String(doc._id)}`);
      return true;
    }
    case "alterar": {
      if (!p[1] || !p[2]) throw new Error("Uso: alterar <col> <id|filtro> <json com os campos novos>");
      const filter = await resolveMe(toFilter(p[1]), db);
      if (Object.keys(filter).length === 0) throw new Error("Filtro vazio: alterar tudo não é permitido.");
      const set = parseJson(p[2], "Alteração");
      if ("_id" in set) throw new Error("Não é possível alterar o _id.");
      const matched = await col().countDocuments(filter);
      if (matched === 0) return console.log("Nenhum registro casa com o filtro."), true;
      const sample = await col().find(filter).limit(3).toArray();
      console.log(`Antes (${Math.min(3, matched)} de ${matched}):`);
      show(sample);
      console.log("Vai aplicar:"), show(set);
      if (!(await confirm(`Alterar ${matched} registro(s) em ${p[0]}?`, flags))) return console.log("Cancelado."), true;
      const r = await col().updateMany(filter, { $set: set });
      console.log(`${r.modifiedCount} alterado(s) de ${r.matchedCount}.`);
      return true;
    }
    case "porcoes": {
      if (!p[1] || !p[2]) throw new Error('Uso: porcoes <col> <filtro> {"servings":[{"name":"xícara","grams":128}]}');
      const filter = await resolveMe(toFilter(p[1]), db);
      if (Object.keys(filter).length === 0) throw new Error("Filtro vazio não é permitido.");
      const raw = parseJson(p[2], "Porções").servings;
      if (!Array.isArray(raw) || raw.length === 0) throw new Error('Informe {"servings":[{"name":"...","grams":N}, ...]}.');
      const servings = raw.map((x) => {
        const o = x as { name?: unknown; grams?: unknown };
        if (typeof o.name !== "string" || !o.name.trim() || typeof o.grams !== "number" || !(o.grams > 0) || o.grams > 10000)
          throw new Error(`Porção inválida: ${JSON.stringify(x)} (precisa de name e grams > 0).`);
        return { name: o.name.trim(), grams: o.grams };
      });
      const names = servings.map((x) => x.name);
      const hits = await col().find(filter, { projection: { name: 1, brand: 1 } }).limit(15).toArray();
      const total = await col().countDocuments(filter);
      const label = (d: Record<string, unknown>) => `${String(d.name)}${d.brand ? ` (${String(d.brand)})` : ""}`;
      console.log(`${total} registro(s)${total ? ": " + hits.map(label).join("; ") + (total > hits.length ? "; …" : "") : ""}`);
      if (total === 0 || flags.simular) return true;
      if (!(await confirm(`Juntar ${names.join(", ")} em ${total} registro(s)?`, flags))) return console.log("Cancelado."), true;
      const r = await col().updateMany(filter, [
        {
          $set: {
            servings: {
              $concatArrays: [
                { $filter: { input: { $ifNull: ["$servings", []] }, cond: { $not: [{ $in: ["$$this.name", names] }] } } },
                servings,
              ],
            },
          },
        },
      ]);
      console.log(`${r.modifiedCount} alterado(s).`);
      return true;
    }
    case "porcoes-case": {
      const extra = p[0] ? toFilter(p[0]) : {};
      const filter = await resolveMe({ ...extra, ownerId: "@eu" }, db);
      const foods = db.collection("foods");
      const docs = await foods.find({ ...filter, "servings.0": { $exists: true } }, { projection: { name: 1, brand: 1, servings: 1 } }).toArray();
      const plano = docs
        .map((d) => ({ d, r: padronizarPorcoes((d.servings ?? []) as Serving[]) }))
        .filter((x): x is { d: (typeof docs)[number]; r: NonNullable<typeof x.r> } => x.r !== null);
      for (const { d, r } of plano) console.log(`${String(d.name)}${d.brand ? ` (${String(d.brand)})` : ""}: ${r.mudancas.join("; ")}`);
      console.log(`${plano.length} alimento(s) seriam alterados (de ${docs.length} com porções).`);
      if (plano.length === 0 || flags.simular) return true;
      if (!(await confirm(`Padronizar as porções em ${plano.length} alimento(s)?`, flags))) return console.log("Cancelado."), true;
      let n = 0;
      for (const { d, r } of plano) n += (await foods.updateOne({ _id: d._id }, { $set: { servings: r.servings, updatedAt: new Date().toISOString() } })).modifiedCount;
      console.log(`${n} alterado(s).`);
      return true;
    }
    case "duplicados": {
      if (!p[1]) throw new Error("Uso: duplicados <col> <filtro>");
      const filter = await resolveMe(toFilter(p[1]), db);
      if (Object.keys(filter).length === 0) throw new Error("Filtro vazio não é permitido.");
      if (p[0] === "foods" && !("ownerId" in filter)) throw new Error('Inclua "ownerId":"@eu" no filtro: só alimentos seus podem ser marcados.');
      const OLD = /\s*\(old\)\s*$/i;
      const all = await col().find(filter).toArray();
      const valid = all.filter((d) => !OLD.test(String(d.name ?? "")));
      const old = all.filter((d) => OLD.test(String(d.name ?? "")));
      const score = (d: Record<string, unknown>) =>
        Object.values((d.per100g ?? {}) as Record<string, unknown>).filter((v) => v != null).length * 10 +
        (Array.isArray(d.servings) ? d.servings.length : 0) +
        (d.brand ? 1 : 0);
      const best = (list: typeof all) =>
        [...list].sort((a, b) => score(b) - score(a) || String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
      const label = (d: Record<string, unknown>) => `${String(d.name)}${d.brand ? ` (${String(d.brand)})` : ""} [${score(d)} pts]`;
      const now = new Date().toISOString();
      if (all.length === 0) return console.log("Nenhum alimento seu casa com o filtro."), true;
      if (valid.length === 0) {
        // Só sobraram (old): precisa ficar pelo menos um válido, então reativa o mais completo.
        const [back] = best(old);
        console.log(`Todos estão como (old). Reativa: ${label(back!)}`);
        if (flags.simular) return true;
        if (!(await confirm("Tirar o (old) deste?", flags))) return console.log("Cancelado."), true;
        await col().updateOne({ _id: back!._id } as never, { $set: { name: String(back!.name).replace(OLD, "").trim(), updatedAt: now } });
        console.log("Reativado.");
        return true;
      }
      if (valid.length === 1) return console.log(`Já está certo: só ${label(valid[0]!)} válido.`), true;
      const [keep, ...extra] = best(valid);
      console.log(`Fica válido: ${label(keep!)}`);
      for (const d of extra) console.log(`Marca (old):  ${label(d)}`);
      if (flags.simular) return true;
      if (!(await confirm(`Marcar ${extra.length} como (old)?`, flags))) return console.log("Cancelado."), true;
      for (const d of extra) await col().updateOne({ _id: d._id } as never, { $set: { name: `${String(d.name).trim()} (old)`, updatedAt: now } });
      console.log(`${extra.length} marcado(s).`);
      return true;
    }
    case "trocar-old": {
      const owner = await ownerId(db);
      const foods = (await db.collection("foods").find({ ownerId: owner }).toArray()) as unknown as FoodLike[];
      const recipes = await db.collection("recipes").find({ ownerId: owner }).toArray();
      const used = new Set(recipes.flatMap((r) => ((r.ingredients ?? []) as Ingredient[]).filter((i) => i.type === "food").map((i) => i.refId)));
      const OLD_SUFFIX = /\s*\(old\)\s*$/i;
      // Ajustes à mão: "De => Para", "De => -" (não trocar) ou "De => reativar" (tira o (old) dele).
      const manual = new Map<string, string>();
      const mapFile = typeof flags.mapa === "string" ? flags.mapa : "./scripts/trocas-manuais.txt";
      for (const line of (await readFile(mapFile, "utf8").catch(() => "")).split(/\r?\n/)) {
        const t = line.trim();
        if (!t || t.startsWith("#")) continue;
        const [de, para] = t.split("=>").map((x) => x.trim());
        if (!de || !para) {
          console.log(`Linha ignorada (use "De => Para"): ${t}`);
          continue;
        }
        manual.set(de, para);
      }
      const revive = new Set<string>();
      for (const [de, para] of manual) {
        if (para.toLowerCase() !== "reativar") continue;
        const hit = findByText(de, foods).filter(isOld);
        if (hit.length === 0) console.log(`Não achei "${de}" entre os (old) para reativar.`);
        for (const h of hit) revive.add(h._id);
      }
      // Reativados passam a valer como válidos (só no plano; o nome é gravado ao aplicar).
      const valid = foods.filter((f) => !isOld(f) || revive.has(f._id)).map((f) => (revive.has(f._id) ? { ...f, name: f.name.replace(OLD_SUFFIX, "").trim() } : f));
      const oldUsed = foods.filter((f) => isOld(f) && !revive.has(f._id) && used.has(f._id));
      if (oldUsed.length === 0 && revive.size === 0) return console.log("Nenhuma receita usa alimento (old)."), true;
      const groups = await loadGroups(typeof flags.grupos === "string" ? flags.grupos : "./scripts/porcoes-caseiras.txt").catch(() => [] as Group[]);
      const map = new Map<string, FoodLike>();
      const lost: FoodLike[] = [];
      const kcal = (f: FoodLike) => Number((f.per100g as { kcal?: number } | null)?.kcal ?? NaN);
      const nm = (f: FoodLike) => `${f.name}${f.brand ? ` (${f.brand})` : ""}`;
      const usedBy = (id: string) => recipes.filter((r) => ((r.ingredients ?? []) as Ingredient[]).some((i) => i.type === "food" && i.refId === id)).length;
      for (const id of revive) console.log(`REATIVA: ${nm(foods.find((f) => f._id === id)!)}`);
      for (const o of oldUsed) {
        const rule = [...manual].find(([de]) => findByText(de, [o]).length > 0);
        if (rule && rule[1] === "-") {
          console.log(`MANTIDO (pedido seu): ${nm(o)} (${usedBy(o._id)} receita(s))`);
          continue;
        }
        let pick = rule ? undefined : pickReplacement(o, valid, groups);
        let why = pick?.why as string | undefined;
        if (rule) {
          const hits = findByText(rule[1], valid);
          if (hits.length === 0) console.log(`Não achei "${rule[1]}" entre os válidos (regra "${rule[0]}").`);
          else {
            pick = pickReplacement({ ...o, name: hits[0]!.name, brand: hits[0]!.brand }, hits, []);
            why = "regra sua";
          }
        }
        if (!pick) {
          lost.push(o);
          continue;
        }
        map.set(o._id, pick.to);
        const a = kcal(o), b = kcal(pick.to);
        const far = Number.isFinite(a) && Number.isFinite(b) && a > 0 && Math.abs(a - b) / a > 0.15;
        console.log(`${nm(o)}  →  ${nm(pick.to)}  [${why}; ${a} → ${Math.round(b * 10) / 10} kcal/100 g${far ? "  ⚠ muito diferente" : ""}; ${usedBy(o._id)} receita(s)]`);
      }
      for (const o of lost) {
        const alt = candidates(o, valid).map(nm).join(" | ");
        console.log(`SEM CORRESPONDENTE: ${nm(o)} (${usedBy(o._id)} receita(s)): fica como está${alt ? `. Parecidos: ${alt}` : ""}`);
      }
      const changes = recipes
        .map((r) => ({ r, ...swapIngredients((r.ingredients ?? []) as Ingredient[], map) }))
        .filter((x) => x.changed > 0);
      console.log(`${changes.length} receita(s) seriam alteradas${changes.length ? ": " + changes.map((x) => String(x.r.name)).slice(0, 20).join("; ") + (changes.length > 20 ? "; …" : "") : ""}`);
      if (flags.simular || (changes.length === 0 && revive.size === 0)) return true;
      if (!(await confirm(`Aplicar: reativar ${revive.size} alimento(s) e trocar ingredientes em ${changes.length} receita(s)?`, flags))) return console.log("Cancelado."), true;
      const now = new Date().toISOString();
      for (const id of revive) {
        const f = foods.find((x) => x._id === id)!;
        await db.collection("foods").updateOne({ _id: id } as never, { $set: { name: f.name.replace(OLD_SUFFIX, "").trim(), updatedAt: now } });
      }
      for (const x of changes) await db.collection("recipes").updateOne({ _id: x.r._id } as never, { $set: { ingredients: x.ingredients, updatedAt: now } });
      console.log(`${revive.size} reativado(s); ${changes.length} receita(s) alterada(s).`);
      return true;
    }
    case "alimento": {
      if (!p[0]) throw new Error('Uso: alimento {"name":"…","per100g":{…},"servings":[{"name":"xícara","grams":240}]}');
      const raw = parseJson(p[0], "Alimento") as { name?: unknown; per100g?: Record<string, unknown>; servings?: unknown; brand?: unknown };
      const name = typeof raw.name === "string" ? raw.name.trim() : "";
      if (!name) throw new Error("Informe o name.");
      const n = raw.per100g;
      if (!n || ["kcal", "carbsTotal", "fat", "protein"].some((k) => typeof n[k] !== "number" || (n[k] as number) < 0))
        throw new Error("per100g precisa de kcal, carbsTotal, fat e protein (números ≥ 0) e fiber (número ou null).");
      if (n.kcal as number > 1000 || ["carbsTotal", "fat", "protein"].some((k) => (n[k] as number) > 101)) throw new Error("Valores acima do possível por 100 g.");
      const servings = Array.isArray(raw.servings) ? raw.servings : [];
      const db2 = db.collection("foods");
      if (await db2.findOne({ ownerId: await ownerId(db), name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") }))
        return console.log(`Já existe um alimento seu chamado "${name}": nada criado.`), true;
      const owner = await ownerId(db);
      const now = new Date().toISOString();
      const food = {
        _id: crypto.randomUUID(), ownerId: owner, visibility: "private", source: "user", name,
        ...(typeof raw.brand === "string" ? { brand: raw.brand } : {}),
        servings, per100g: { fiber: null, ...n }, referenceGrams: 100, verified: false, createdAt: now, updatedAt: now,
      };
      show(food);
      if (flags.simular) return true;
      if (!(await confirm(`Criar "${name}"?`, flags))) return console.log("Cancelado."), true;
      await db2.insertOne(food as never);
      console.log(`Criado: ${food._id}`);
      return true;
    }
    case "executar": {
      if (!p[0]) throw new Error("Uso: executar <arquivo>");
      const lines = (await readFile(p[0], "utf8")).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
      const extra = [flags.yes ? "--yes" : "", flags.simular ? "--simular" : ""].filter(Boolean).join(" ");
      for (const [i, l] of lines.entries()) {
        console.log(`\n[${i + 1}/${lines.length}] ${l.slice(0, 90)}${l.length > 90 ? "…" : ""}`);
        try {
          if (!(await run(extra ? `${l} ${extra}` : l))) break;
        } catch (e) {
          console.error(e instanceof Error ? e.message : e);
        }
      }
      return true;
    }
    default:
      console.log(`Comando desconhecido: ${cmd}. Digite 'ajuda'.`);
      return true;
  }
}

async function main() {
  const argv = process.argv.slice(2);
  try {
    if (argv.length) {
      // Uma consulta só, sem interação (em gravações, sem --yes a confirmação é negada).
      await run(argv.map((a) => (/\s/.test(a) && !a.startsWith("{") ? JSON.stringify(a) : a)).join(" "));
    } else {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      ask = (q) => rl.question(q);
      console.log(`Fit Happens – console do banco (${process.env.MONGODB_DB ?? "fit_happens"}). Digite 'ajuda'.`);
      for (;;) {
        const line = (await rl.question("db> ").catch(() => "sair")).trim();
        try {
          if (!(await run(line))) break;
        } catch (e) {
          console.error(e instanceof Error ? e.message : e);
        }
      }
      rl.close();
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

void main();
