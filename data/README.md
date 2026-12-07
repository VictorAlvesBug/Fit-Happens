# Dados

## alimentos-pessoais.json

17 alimentos do Victor extraídos de prints do MyFitnessPal e revisados contra a TACO
(UNICAMP). Entram como alimentos **privados** dele na primeira importação.

- Valores por 100 g.
- `carboidratosTotais` inclui as fibras (convenção do app; ver `packages/shared/src/types.ts`).
- `null` = não informado.
- Cada item tem um campo `verificacao` com status (`ok`, `corrigido`, `atencao`), referência e ajustes feitos.

## taco.json

TACO 4ª edição (NEPA/UNICAMP, 2011) convertida da planilha oficial por
`scripts/taco/converter_taco.py`: 592 alimentos no formato do app (por 100 g, chaves em inglês).
"NA" (não aplicável) e "Tr" (traço) viram 0; "*" (em reanálise) e vazio viram `null`;
carboidratos negativos por arredondamento viram 0. Ficam de fora 5 alimentos sem macros na
planilha (iogurte sabor abacaxi, leite desnatado UHT, leite integral, aguardente e coco verde).
Importada por `npm run db:setup -w @fit-happens/api`.

Fonte: Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição revisada e ampliada.
NEPA/UNICAMP, 2011. Reprodução permitida citando a fonte.

## Bases públicas

| Base | Uso | Licença / cuidado |
| --- | --- | --- |
| TACO (NEPA/UNICAMP) | Alimentos in natura e preparações (importada) | Reprodução permitida citando a fonte |
| Open Food Facts | Produtos com código de barras (consulta + cache) | ODbL: atribuição e compartilhamento da base derivada |
| TBCA (USP) | Complemento da TACO | Conferir termos de uso antes de importar |
| FatSecret | Complemento | API com termos que limitam armazenar dados; conferir antes |
