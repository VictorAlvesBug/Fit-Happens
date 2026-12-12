# Fit Happens: plano da v1

Diário alimentar com macros, receitas e scan de código de barras, para substituir o
MyFitnessPal. Público, com plano freemium no futuro; a v1 foca no núcleo de uso pessoal.

## 1. Decisões

| Tema | Decisão |
| --- | --- |
| Plataforma | App nativo com **Expo (React Native + TypeScript)**; **Android primeiro** |
| Backend | **Next.js (App Router) na Vercel**, só como API |
| Banco | **MongoDB Atlas, cluster gratuito (M0)**: 512 MB, até 100 operações/s |
| Login | **Google** (iOS e "Entrar com a Apple" ficam para depois) |
| Idiomas | Português e inglês (i18n desde o início) |
| Tema | Escuro por padrão, com opção de claro |
| Conexão | Só online na v1 (offline fica para depois) |
| Carboidratos | Guarda **total (com fibra) + fibra**; exibe total ou líquido conforme a preferência do usuário |
| Bases de alimentos | TACO + Open Food Facts + alimentos criados pelo usuário (privados por padrão, com opção de publicar). TBCA e FatSecret dependem de checar os termos |
| Migração do MFP | Script pessoal (`scripts/migracao-mfp`) + importação por CSV no app |
| Monetização | Freemium no futuro. Na v1 tudo é liberado, inclusive metas por dia da semana e por refeição |

## 2. Escopo

**Entra na v1**

- Diário com refeições personalizáveis (nome, ordem e meta própria)
- Saldo de calorias e macros restantes ou excedidos, no dia e por refeição
- Navegação entre dias arrastando para os lados
- Busca de alimentos: meus alimentos, recentes, TACO e Open Food Facts
- Scan de código de barras (Open Food Facts, com cache no nosso banco)
- Cadastro manual de alimento quando o código não for encontrado, com opção de enviar ao Open Food Facts
- Receitas: grupos de ingredientes ("massa", "cobertura"), observação por ingrediente, modo de preparo,
  peso da receita pronta e rendimento em porções; lançamento por porção ou por peso exato consumido
- Refeições salvas (conjuntos de itens lançados juntos)
- Metas diárias, por dia da semana e por refeição
- Peso e medidas corporais; micronutrientes na tela de detalhe
- Importação por CSV (inclui os dados extraídos do MFP)
- Tema claro/escuro, português/inglês, carboidrato total/líquido

**Fica para depois**

- Scan da tabela nutricional por IA (Claude API, com visão) e outros recursos premium
- Agente dentro do app para sugestões e dúvidas (ex.: "o que comer para fechar as proteínas de hoje?")
- Assinatura (compra dentro do app na Play Store; RevenueCat facilita)
- Comunidade (publicação e verificação de alimentos públicos)
- iOS + "Entrar com a Apple"
- API pública para Alexa e agentes de IA
- Modo offline

## 3. Princípios de design

1. **O diário é o centro.** Saldo do dia no topo e saldo de cada refeição no card dela.
2. **Tudo a no máximo dois toques do diário.** No MFP as telas de metas, refeições, receitas e
   alimentos ficam longe; aqui:
   - tocar no resumo do dia abre as **metas**;
   - tocar no cabeçalho de uma refeição abre **nome e meta da refeição**;
   - tocar num item lançado abre um menu com: editar quantidade, mover, copiar, **abrir a origem**
     (alimento, receita ou refeição salva) e salvar seleção como refeição ou receita.
3. **Ações rápidas** para mover/copiar itens entre refeições e dias, como no MFP.
4. **Escuro por padrão**, cores fixas por macro (carboidrato, gordura e proteína) em todo o app.

## 4. Telas

| Tela | Acesso | Conteúdo |
| --- | --- | --- |
| Diário | Inicial | Dias deslizáveis, resumo do saldo, refeições, ações rápidas |
| Adicionar | "+ Adicionar" na refeição | Busca (recentes, meus, TACO, OFF), botão de scan, criar alimento |
| Scan | Botão na tela Adicionar | Câmera lendo código de barras; não encontrado → cadastro manual |
| Detalhe do alimento | Item da busca ou do diário | Quantidade (porção ou gramas), macros, micronutrientes, editar se for meu |
| Receita | Item do diário, lista de receitas | Grupos, ingredientes com observação, preparo, peso pronto, porções |
| Metas | Toque no resumo do diário | Meta padrão, metas por dia da semana, metas por refeição |
| Meus itens | Aba ou atalho | Alimentos, receitas e refeições salvas, com busca |
| Corpo | Aba ou atalho | Peso e medidas com histórico |
| Configurações | Aba | Tema, idioma, carboidrato total/líquido, importação CSV, conta |

## 5. Modelo de dados (MongoDB)

Tipos completos em `packages/shared/src/types.ts`. Valores nutricionais sempre por 100 g.

| Coleção | Conteúdo | Índices |
| --- | --- | --- |
| `users` | Conta Google + configurações (refeições, metas, tema, idioma, modo de carboidrato) | `googleId` único |
| `foods` | Alimentos do sistema (TACO, cache do OFF) e dos usuários | `barcode` único esparso; `ownerId + name`; texto em `name`/`brand` |
| `recipes` | Receitas com grupos de ingredientes | `ownerId + name` |
| `savedMeals` | Refeições salvas | `ownerId + name` |
| `diaryEntries` | Lançamentos: data, refeição, item de origem (`refId`), gramas e **snapshot** dos nutrientes | `ownerId + date` |
| `bodyLogs` | Registro corporal por data: peso, exame (bioimpedância/DEXA), fotos e observação | `ownerId + date` único |
| `bodyPhotos` | Metadados das fotos (os bytes ficam no Vercel Blob privado, ou em `photoFiles` sem token) | `ownerId + logId` |
| `deletedBodyLogs` | Registros excluídos, por 10 min para o "Desfazer" | `ownerId + deletedAt` |

O **snapshot** congela nome e nutrientes no lançamento, para o histórico não mudar se o alimento
for editado; o `refId` permite abrir a origem a partir do diário.

**Espaço no M0:** um lançamento ocupa ~0,5 KB. Um usuário com 15 lançamentos/dia gera ~3 MB/ano;
TACO inteira ocupa menos de 1 MB. Cabe com folga para uso pessoal e os primeiros usuários.

## 6. Arquitetura

```
apps/mobile (Expo)  ──HTTPS──▶  apps/api (Next.js, Vercel)  ──▶  MongoDB Atlas (M0)
        │                                 │
        └── Google Sign-In                └──▶ Open Food Facts API (consulta + cache)
packages/shared: tipos + regras de nutrição usados pelos dois lados
```

**Autenticação:** o app faz login com o Google e envia o ID token para a API; a API valida o
token com o Google, cria/encontra o usuário e devolve um token de sessão próprio (JWT).

## 7. Etapas

| # | Etapa | Entregas |
| --- | --- | --- |
| 0 | Setup | Monorepo (feito), cluster Atlas, projeto na Vercel, OAuth do Google, build de desenvolvimento do Expo |
| 1 | Base | Login, coleções e índices, importação da TACO e de `data/alimentos-pessoais.json` |
| 2 | Diário | Lançar, editar, mover, copiar e excluir itens; dias deslizáveis; saldos do dia e por refeição |
| 3 | Alimentos | Busca, scan de código de barras, cadastro manual, envio ao Open Food Facts |
| 4 | Receitas e refeições | Editor de receitas, refeições salvas, abrir origem a partir do diário |
| 5 | Metas | Meta padrão, por dia da semana e por refeição; atalhos a partir do diário |
| 6 | Corpo e detalhes | Peso e medidas; micronutrientes |
| 7 | Importação | CSV de importação; conversão do JSON bruto do MFP |
| 8 | Acabamento | i18n, tema claro, testes, publicação em teste interno na Play Store |

## 8. Pendências e riscos

- **Licenças:** conferir termos da TBCA e da FatSecret antes de importar. A lista da Paula
  entra só como alimentos privados do Victor.
- **TACO:** obter a planilha oficial do NEPA/UNICAMP e convertê-la para o nosso formato
  (carboidrato da TACO já inclui fibra).
- **Open Food Facts:** o carboidrato vem sem fibra (padrão europeu); o mapeamento soma a fibra.
  Exige User-Agent identificando o app.
- **Rótulos brasileiros:** confirmar na IN 75/2020 se "carboidratos" inclui fibra, antes do scan por IA.
- **Atlas M0:** limite de 512 MB e 100 operações/s; migrar de plano quando houver usuários ativos.
- **Biblioteca não oficial do MFP:** pode quebrar a qualquer momento; por isso a extração é feita já.
