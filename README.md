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
npm test               # testes unitários (shared e API)
```

> As versões em `apps/mobile/package.json` foram escritas à mão; o `npx expo install --fix`
> corrige qualquer divergência com a SDK atual do Expo.

## API

| Rota | O que faz |
| --- | --- |
| `GET /api/health` | API no ar e MongoDB acessível |
| `POST /api/auth/google` | `{ idToken }` do Google → `{ token, user }`; cria o usuário no primeiro login |
| `GET /api/me` | Usuário logado e configurações |
| `PATCH /api/me/settings` | Altera tema, idioma, modo de carboidrato, refeições e metas (só os campos enviados) |
| `GET /api/foods/barcode/:code` | Produto pelo código de barras (alimentos do usuário, cache e Open Food Facts) |
| `GET /api/progress?from&to&group=day\|week\|month` | Progresso: totais por dia (ou médias por semana/mês) com a meta de cada linha e o resumo do período; médias só com dias lançados, dados parciais marcados. Sem `from`, desde o primeiro lançamento |

Todas, exceto `health` e `auth/google`, exigem `Authorization: Bearer <token>`.

### Banco

```bash
npm run db:setup -w @fit-happens/api                                  # índices + TACO (idempotente; atualiza os alimentos já importados)
npm run db:import-personal -w @fit-happens/api -- voce@gmail.com      # alimentos pessoais (após o 1º login)
```

Os dois leem `apps/api/.env.local`. Também dá para rodar pelo GitHub, sem nada instalado:
Actions > **Preparar banco** > Run workflow (precisa do secret `MONGODB_URI` no repositório e
do acesso de rede `0.0.0.0/0` liberado no Atlas).

### Testes

`npm test` roda os testes unitários. Os de integração (rotas + MongoDB) rodam no CI com um
MongoDB em container; localmente, defina `MONGODB_URI_TEST=mongodb://localhost:27017`.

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
