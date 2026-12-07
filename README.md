# Fit Happens

Diário alimentar com calorias, macros, receitas e scan de código de barras, usando
[Open Food Facts](https://world.openfoodfacts.org) e a TACO. Feito para substituir o MyFitnessPal.

O plano completo da primeira versão está em [docs/plano-v1.md](docs/plano-v1.md).

## Estrutura

```
apps/
  api/       Next.js (App Router): API REST, MongoDB Atlas, integração com Open Food Facts
  mobile/    Expo (React Native): app Android
packages/
  shared/    Tipos de domínio e regras de nutrição (com testes)
data/        Alimentos pessoais revisados para a primeira importação
docs/        Plano e decisões
scripts/
  migracao-mfp/  Extração pessoal dos dados do MyFitnessPal
```

## Primeiros passos

Requisitos: Node 22 (`nvm use`), conta no MongoDB Atlas e, para o app, o Android Studio
ou o app Expo Go no celular.

```bash
npm install                                 # instala todos os workspaces
cd apps/mobile && npx expo install --fix    # alinha as versões à SDK do Expo instalada
cd ../..

cp apps/api/.env.example apps/api/.env.local   # preencha MONGODB_URI e demais variáveis
npm run dev:api        # API em http://localhost:3000 (teste /api/health)
npm run dev:mobile     # abre o Expo
npm test               # testes do pacote compartilhado
```

> As versões em `apps/mobile/package.json` foram escritas à mão; o `npx expo install --fix`
> corrige qualquer divergência com a SDK atual do Expo.

## APK para teste

O workflow [`APK Android`](.github/workflows/android-apk.yml) gera um APK a cada push que mexe no
app (ou manualmente, em Actions > APK Android > Run workflow). Baixe em Actions > execução >
Artifacts > `fit-happens-apk`, descompacte e instale o `app-release.apk` no celular (permita
"instalar apps desconhecidos"). O APK é assinado com a chave de debug: serve para testar, não
para a Play Store.

## Convenções

- Valores nutricionais sempre **por 100 g**.
- `carbsTotal` **inclui as fibras**; o carboidrato líquido é calculado na exibição.
- `null` = não informado (diferente de 0).
- Datas do diário em `YYYY-MM-DD` (horário local).
