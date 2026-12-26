import { useCallback, useEffect, useRef, useState } from "react";
import { nextCopyName } from "@fit-happens/shared";
import type { Food } from "@fit-happens/shared";
import { useAuth } from "@/auth";

export interface MyNames {
  foods: { id: string; name: string; brand: string }[];
  recipes: { id: string; name: string }[];
}

/**
 * Nomes dos meus alimentos e receitas (para avisar de nome repetido enquanto a pessoa digita e para
 * abrir cópias já com o nome certo). As mesmas regras do servidor: alimento x alimento = nome + marca;
 * receita x receita e receita x alimento = só o nome (texto idêntico).
 */
export function useMyNames(): MyNames | null {
  const { call } = useAuth();
  const [names, setNames] = useState<MyNames | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const load = useCallback(async () => {
    try {
      const [f, r] = await Promise.all([call<{ foods: Food[] }>("/api/foods"), call<{ recipes: { _id: string; name: string }[] }>("/api/recipes")]);
      if (alive.current) {
        setNames({
          foods: f.foods.map((x) => ({ id: x._id, name: x.name, brand: (x.brand ?? "").trim() })),
          recipes: r.recipes.map((x) => ({ id: x._id, name: x.name })),
        });
      }
    } catch {
      // sem conexão: o servidor continua conferindo ao salvar
    }
  }, [call]);
  useEffect(() => {
    void load();
  }, [load]);
  return names;
}

/** O nome (e a marca, se for alimento) já é de outro item meu? `exceptId` é o item aberto. */
export function nameConflict(names: MyNames | null, kind: "food" | "recipe", name: string, brand: string, exceptId?: string): boolean {
  const n = name.trim();
  if (!names || !n) return false;
  const b = brand.trim();
  const recipeHit = names.recipes.some((r) => r.name === n && r.id !== exceptId);
  const foodHit = names.foods.some((f) => f.name === n && f.id !== exceptId && (kind === "recipe" || f.brand === b));
  return recipeHit || foodHit;
}

/** "Arroz (cópia 2)": o primeiro nome de cópia livre. */
export const copyNameFor = (names: MyNames | null, kind: "food" | "recipe", name: string, brand: string): string =>
  nextCopyName(name, (candidate) => nameConflict(names, kind, candidate, brand));
