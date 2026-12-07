# Dados

## alimentos-pessoais.json

17 alimentos do Victor extraídos de prints do MyFitnessPal e revisados contra a TACO
(UNICAMP). Entram como alimentos **privados** dele na primeira importação.

- Valores por 100 g.
- `carboidratosTotais` inclui as fibras (convenção do app; ver `packages/shared/src/types.ts`).
- `null` = não informado.
- Cada item tem um campo `verificacao` com status (`ok`, `corrigido`, `atencao`), referência e ajustes feitos.

## Bases públicas (a importar na etapa 1)

| Base | Uso | Licença / cuidado |
| --- | --- | --- |
| TACO (NEPA/UNICAMP) | Alimentos in natura e preparações | Reprodução permitida citando a fonte |
| Open Food Facts | Produtos com código de barras (consulta + cache) | ODbL: atribuição e compartilhamento da base derivada |
| TBCA (USP) | Complemento da TACO | Conferir termos de uso antes de importar |
| FatSecret | Complemento | API com termos que limitam armazenar dados; conferir antes |
