"""
Extrai seus dados do MyFitnessPal para JSON bruto (uso pessoal).

O que extrai:
  - metas diárias de calorias e macros (do dia mais recente consultado)
  - alimentos lançados no diário, com quantidades e nutrientes (para reconstruir
    seus alimentos personalizados e os da "Paula Dieta Flex" que você usa)
  - receitas salvas, quando a biblioteca conseguir lê-las

Por que JSON bruto: a biblioteca usada (python-myfitnesspal) é não oficial e pode
parar de funcionar se o MFP mudar o site. Guardando o bruto agora, a conversão para
o CSV de importação do Fit Happens pode ser feita depois, mesmo sem o MFP.

Requisitos:
  python -m venv .venv && source .venv/bin/activate   (Windows: .venv\\Scripts\\activate)
  pip install myfitnesspal browser-cookie3

Autenticação: a biblioteca lê o cookie de sessão do navegador. Entre em
https://www.myfitnesspal.com no Chrome/Firefox antes de rodar.

Uso:
  python extrair_mfp.py --inicio 2025-01-01 --fim 2026-12-06
Saída: scripts/migracao-mfp/saida/mfp-bruto-AAAAMMDD.json (pasta ignorada pelo git)
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from pathlib import Path

try:
    import myfitnesspal
except ImportError:
    sys.exit("Instale as dependências: pip install myfitnesspal browser-cookie3")


def daterange(start: dt.date, end: dt.date):
    day = start
    while day <= end:
        yield day
        day += dt.timedelta(days=1)


def entry_to_dict(entry) -> dict:
    return {
        "nome": entry.name,
        "quantidade": getattr(entry, "quantity", None),
        "unidade": getattr(entry, "unit", None),
        "nutrientes": dict(entry.totals),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Extrai dados do MyFitnessPal para JSON bruto.")
    parser.add_argument("--inicio", required=True, type=dt.date.fromisoformat, help="AAAA-MM-DD")
    parser.add_argument("--fim", default=dt.date.today(), type=dt.date.fromisoformat, help="AAAA-MM-DD")
    args = parser.parse_args()

    client = myfitnesspal.Client()
    saida: dict = {"extraidoEm": dt.datetime.now().isoformat(), "metas": None, "diario": [], "receitas": []}

    print(f"Lendo o diário de {args.inicio} a {args.fim}...")
    for day in daterange(args.inicio, args.fim):
        try:
            d = client.get_date(day)
        except Exception as exc:  # um dia com erro não deve abortar a extração
            print(f"  {day}: erro ({exc}), pulando")
            continue
        refeicoes = [
            {"refeicao": meal.name, "itens": [entry_to_dict(e) for e in meal.entries]}
            for meal in d.meals
            if meal.entries
        ]
        if refeicoes:
            saida["diario"].append({"data": day.isoformat(), "refeicoes": refeicoes})
        if d.goals:
            saida["metas"] = {"data": day.isoformat(), **dict(d.goals)}

    print("Lendo receitas...")
    try:
        for recipe_id, nome in client.get_recipes().items():
            try:
                saida["receitas"].append({"id": recipe_id, "nome": nome, "detalhes": client.get_recipe(recipe_id)})
            except Exception as exc:
                saida["receitas"].append({"id": recipe_id, "nome": nome, "erro": str(exc)})
    except Exception as exc:
        print(f"  Não foi possível listar receitas: {exc}")

    pasta = Path(__file__).parent / "saida"
    pasta.mkdir(exist_ok=True)
    arquivo = pasta / f"mfp-bruto-{dt.date.today():%Y%m%d}.json"
    arquivo.write_text(json.dumps(saida, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    print(f"Pronto: {arquivo} ({len(saida['diario'])} dias, {len(saida['receitas'])} receitas)")


if __name__ == "__main__":
    main()
