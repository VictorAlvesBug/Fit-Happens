"""
Converte a planilha oficial da TACO (4ª edição, NEPA/UNICAMP, 2011) para
data/taco.json, no formato de nutrientes do app (por 100 g, chaves em inglês).

Uso:
    pip install xlrd
    python scripts/taco/converter_taco.py caminho/Taco_4a_edicao_2011.xls

Regras (legenda da TACO):
- "NA" (não aplicável, ex.: colesterol no arroz, fibra no peixe) -> 0
- "Tr" (traço) -> 0
- "*" (amostra em reanálise) e célula vazia -> null (não informado)
- Alimentos sem kcal, carboidrato, gordura ou proteína ficam de fora (listados ao final).
- O carboidrato da TACO já inclui a fibra, igual à convenção do app (carbsTotal).
- A TACO calcula o carboidrato por diferença; em 4 alimentos isso dá valores como
  -0,03 g (arredondamento). Valores negativos viram 0.

Nutrientes gravados (por 100 g): kcal, carboidrato, gordura, proteína, fibra (g),
colesterol, sódio, potássio, cálcio, ferro (mg), vitaminas A (µg RAE) e C (mg) da aba
"CMVCol taco3"; gorduras saturadas, monoinsaturadas, poli-insaturadas e trans (g) da
aba "AGtaco3" (trans = 18:1t + 18:2t).
- Alimento sem linha na aba de ácidos graxos: os quatro ficam ausentes (não informado),
  exceto quando a gordura total é 0 (ou traço): aí os ácidos graxos também são 0.
- Açúcar não existe na TACO: "sugars" fica null (não informado).
"""

import json
import sys
from pathlib import Path

import xlrd

SAIDA = Path(__file__).resolve().parents[2] / "data" / "taco.json"

# Planilha "CMVCol taco3" (composição centesimal, minerais e vitaminas): índice da coluna.
COLUNAS = {
    "kcal": 3,
    "protein": 5,
    "fat": 6,
    "cholesterolMg": 7,
    "carbsTotal": 8,
    "fiber": 9,
    "calciumMg": 11,
    "ironMg": 16,
    "sodiumMg": 17,
    "potassiumMg": 18,
    "vitaminAMcg": 23,  # RAE (equivalente de atividade de retinol)
    "vitaminCMg": 28,
}
# Planilha "AGtaco3" (ácidos graxos).
COLUNAS_AG = {"saturatedFat": 2, "monounsaturatedFat": 3, "polyunsaturatedFat": 4}
COLUNAS_TRANS = (23, 24)  # 18:1t e 18:2t
OBRIGATORIOS = ("kcal", "carbsTotal", "fat", "protein")


def valor(celula):
    if isinstance(celula, float):
        return celula
    texto = str(celula).strip()
    if texto in ("NA", "Tr"):
        return 0.0
    if texto in ("", "*"):
        return None
    try:
        # A planilha tem pelo menos um valor digitado como ",0,02".
        return float(texto.strip(",").replace(",", "."))
    except ValueError:
        return None


def arredonda(v, casas=2):
    return None if v is None else max(0.0, round(v, casas))


def linhas_de_alimentos(planilha):
    """Gera (número, descrição, categoria, linha) pulando cabeçalhos repetidos."""
    categoria = None
    for i in range(3, planilha.nrows):
        linha = planilha.row_values(i)
        primeira, descricao = linha[0], str(linha[1]).strip()
        if isinstance(primeira, float):
            yield int(primeira), " ".join(descricao.split()), categoria, linha
        elif isinstance(primeira, str) and primeira.strip() and not descricao and primeira.strip() not in ("Número do", "Alimento"):
            categoria = primeira.strip()


def main(caminho_xls):
    livro = xlrd.open_workbook(caminho_xls)
    cmv, ag = livro.sheet_by_name("CMVCol taco3"), livro.sheet_by_name("AGtaco3")

    graxos = {}
    for numero, _, _, linha in linhas_de_alimentos(ag):
        dados = {campo: arredonda(valor(linha[col])) for campo, col in COLUNAS_AG.items()}
        trans = [valor(linha[col]) for col in COLUNAS_TRANS]
        dados["transFat"] = None if all(t is None for t in trans) else arredonda(sum(t or 0 for t in trans))
        graxos[numero] = dados

    alimentos, ignorados = [], []
    for numero, descricao, categoria, linha in linhas_de_alimentos(cmv):
        por100g = {campo: valor(linha[col]) for campo, col in COLUNAS.items()}
        if any(por100g[c] is None for c in OBRIGATORIOS):
            ignorados.append(f"{numero} {descricao}")
            continue
        por100g = {c: arredonda(v, 0 if c == "kcal" else 2) for c, v in por100g.items()}
        if numero in graxos:
            por100g.update(graxos[numero])
        elif por100g["fat"] == 0:
            por100g.update({campo: 0.0 for campo in (*COLUNAS_AG, "transFat")})
        por100g["sugars"] = None
        alimentos.append({"sourceRef": str(numero), "name": descricao, "category": categoria, "per100g": por100g})

    saida = {
        "fonte": "Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição revisada e ampliada. NEPA/UNICAMP, 2011.",
        "convencao": "Valores por 100 g da parte comestível. carbsTotal inclui fibra. NA e Tr da TACO = 0; '*' (em reanálise) e vazio = null. Sem açúcar (sugars = null). Ácidos graxos ausentes = não analisados (0 quando a gordura total é 0).",
        "ignorados": ignorados,
        "alimentos": alimentos,
    }
    SAIDA.write_text(json.dumps(saida, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(alimentos)} alimentos gravados em {SAIDA}")
    print(f"{len(ignorados)} ignorados por falta de macros: {', '.join(ignorados)}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
