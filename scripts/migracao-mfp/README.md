# Migração do MyFitnessPal (uso pessoal)

Script para extrair **os seus próprios dados** do MyFitnessPal. Ele não faz parte do
app: usa a biblioteca não oficial [python-myfitnesspal](https://github.com/coddingtonbear/python-myfitnesspal),
que depende do cookie de sessão do navegador e pode quebrar se o MFP mudar o site.

## Estratégia em duas fases

1. **Agora:** rodar `extrair_mfp.py` e guardar o JSON bruto (na pasta `saida/`, ignorada pelo git).
2. **Quando o app tiver importação:** converter o JSON bruto para o CSV de importação do
   Fit Happens. Essa conversão não depende do MFP, então funciona mesmo se a biblioteca quebrar.

## Como rodar

```bash
cd scripts/migracao-mfp
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install myfitnesspal browser-cookie3
# entre em https://www.myfitnesspal.com no navegador antes
python extrair_mfp.py --inicio 2025-01-01
```

## Limitações conhecidas

- Receitas e alimentos personalizados podem vir incompletos; o diário traz nome, quantidade
  e nutrientes de cada item lançado, o que permite reconstruir os alimentos que você usa.
- Os alimentos da "Paula Dieta Flex" entram só como alimentos **privados** seus (uso pessoal);
  não podem ser publicados na base pública do app.
