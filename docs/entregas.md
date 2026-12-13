# Entregas a partir dos wireframes

Wireframes: canvas "Fit Happens – wireframes" (claude.ai). Cada entrega gera um APK testado no emulador.

| # | Entrega | Telas | Infra nova |
|---|---------|-------|------------|
| 1 | Fundação: menu inferior, tema, componentes, Ajustes e Conta | 19, 19a, 19b, menu | — |
| 2 | Diário completo: resumo com barras, saldo por refeição, nota do dia, ações do item, seleção múltipla, mover/copiar/agrupar/excluir com desfazer, copiar refeições, diário vazio | 1, 1a–1d, 2, 3, 3a–3e | — |
| 3 | Busca e lançamento: abas, quantidade com porções, adição rápida, busca sem resultado, código de barras | 4, 4a, 5, 6, 8, 8a | — |
| 4 | Meus itens: alimentos (porções, qualidade, criar cópia), receitas aninhadas e receita lançada desatualizada | 9, 9a, 10, 10a, 11, 12 | — |
| 5 | Metas e primeiro acesso: metas do dia e por refeição, refeições, onboarding | 17, 18, 22a | — |
| 6 | Progresso: macros, micronutrientes, períodos, nutrientes do dia | 13, 13a, 13b, 14 | Reimportar a TACO com micronutrientes |
| 7 | Corpo: registros, fotos, gráfico, comparar | 15, 16, 16a, 16b | Armazenamento de fotos (Vercel Blob) |
| 8 | Leitura da tabela nutricional pela câmera | 6a, 7 | Chave da API de visão (Claude) |
| 9 | Importar/exportar CSV e excluir conta | 20, 20a, 19a | — |
| 10 | Sem conexão (fila local e sincronização) | 1c | Banco local no celular (SQLite) |
| 11 | Publicação na Play Store | — | Conta de desenvolvedor Google Play |

## Entrega 4: receita lançada desatualizada

O lançamento de uma receita guarda a composição do momento em que foi lançado. Quando a receita original muda depois:

- **Nome ou descritivo mudou:** o lançamento acompanha (nome e descritivo atualizados), sem marcar nada.
- **Ingredientes, quantidades, rendimento ou peso pronto mudaram:** o lançamento fica *desatualizado*. Os valores dele não mudam sozinhos.
- O aviso aparece **só no painel do item** (ao tocar no lançamento), não na lista do Diário.
- No painel do item desatualizado:
  - **Atualizar o lançamento:** troca a composição pela da receita atual, mantendo os gramas.
  - **Ver receita original:** abre a receita como está hoje em Minhas Receitas.
  - **Salvar versão lançada:** cria uma receita nova em Minhas Receitas com a composição do lançamento, sem mexer na original.
- Editar a quantidade ou os ingredientes do lançamento sempre parte da composição lançada, não da receita atual.
- **Receita original excluída:** o painel mostra "Receita original excluída" e oferece só salvar a versão lançada.
- **Receita ou alimento meu usado como ingrediente:** se os valores mudam, as receitas lançadas que o usam ficam desatualizadas; se só o texto muda (nome, marca), o nome acompanha na composição do lançamento (e no alimento lançado direto no Diário).
- Depois de "Salvar versão lançada", o lançamento passa a apontar para a receita nova (e deixa de ficar desatualizado).

### Composição ajustada num lançamento

- Ajustar a composição de uma receita lançada muda o peso do lançamento: soma dos ingredientes do prato × (peso pronto ÷ peso cru da receita). O lançamento vira "1 porção" desse peso.
- As abas Quantidade e Composição ficam ligadas: ao trocar de aba, a outra já mostra o valor novo.
- Mudar a quantidade depois escala os ingredientes do prato juntos.

### Ajustes no Diário e nos detalhes (pedidos durante os testes)

- **Seleção múltipla:** além de Mover/Copiar, dá para arrastar os selecionados pela alça (setas em cruz) e soltar sobre outra refeição. Na seleção, refeições vazias aparecem compactas ("Arraste itens para cá").
- **Painel do item:** botão **Detalhes** ao lado do ⋯ (abre o alimento ou a receita; lá dá para editar, se é seu, ou criar uma cópia). Saíram do ⋯: Selecionar vários (segurar o item já entra na seleção), Informações nutricionais, Editar e Criar cópia.
- **Receita:** mostra os nutrientes (por 100 g e por porção), como os alimentos.

## Entrega 7: Corpo

- **Um registro por dia** (peso obrigatório). Tipos: "Apenas peso" (padrão), "Bioimpedância" (BF, massa magra, massa muscular, gordura visceral 1–59, massa gorda, água) e "Densitometria (DEXA)" (BF, massa magra, massa gorda, massa óssea, gordura visceral em gramas).
- **Peso:** roleta vertical (quilos e décimos) que abre no último peso; "Digitar" troca por um campo.
- **Fotos:** frente, lado e costas, da câmera ou da galeria, reduzidas no app (lado maior 1600 px, JPEG) e enviadas na hora. Ficam no Vercel Blob com acesso privado; o app só as vê pela API (GET /api/body/photos/:id), que confere o dono. Sem `BLOB_READ_WRITE_TOKEN` (CI, testes), ficam numa coleção do MongoDB. Máximo de 4 MB por foto (limite da Vercel é 4,5 MB por requisição).
- **Excluir** não pede confirmação; "Desfazer" vale por 10 minutos. Depois disso o registro e as fotos são apagados de vez. Fotos enviadas e nunca salvas num registro são apagadas depois de 1 dia.
- **Gráfico:** um ponto por registro, na data real; dias sem registro não têm ponto. Peso, BF ou massa magra; 3 meses, 6 meses, 1 ano ou Tudo.

## Entrega 9: importar/exportar CSV e excluir conta

Formato dos arquivos (genérico, para quem vem de qualquer app; definido em `packages/shared/src/csv.ts`):

- UTF-8 (com ou sem BOM), separador `;`, vírgula decimal (ponto também é aceito), datas dd/MM/aaaa.
- `alimentos.csv`: `nome;marca;codigo_barras;kcal;carb;gord;prot;fibra;acucar;gord_sat;sodio_mg;porcoes`, valores por 100 g, porções como `colher de sopa=15|pote=500`. Colunas extras opcionais: `gord_mono;gord_poli;gord_trans;colesterol_mg;potassio_mg;calcio_mg;ferro_mg;acucar_adic`. Viram alimentos próprios do usuário.
- `receitas.csv`: uma linha por ingrediente, `receita;porcoes;peso_pronto_g;ingrediente;quantidade;unidade;descricao`. A `descricao` (modo de preparo, observações; até 4.000 letras) vai na primeira linha da receita; vale a primeira preenchida. O ingrediente é achado pelo nome exato (sem diferenciar acentos e maiúsculas) entre os alimentos do usuário, as receitas do mesmo arquivo, as receitas do usuário e a TACO, ou pelo código de barras. Unidade `g` (ou `kg`, `ml` = g) ou o nome de uma porção do alimento (`porção` para receitas). Uma linha com erro tira a receita inteira (e as que usam ela).
- `lancamentos.csv`: `data;refeicao;alimento;quantidade;unidade;kcal;carb;gord;prot;anotacao`. A `anotacao` (opcional, até 1.000 letras) de cada lançamento entra na nota do dia, recuada embaixo do alimento. Cada refeição de cada dia vira **uma adição rápida** ("Importado · N itens") com C, G e P somados (calorias calculadas como na adição rápida), e a lista dos alimentos (peso, calorias e macros) é acrescentada à nota do dia. Linhas só com calorias entram só na nota. Refeição que não existe: a conferência pergunta se cria ou usa outra.

Importar: a API faz a prévia (`dryRun`) com linhas prontas, com aviso e com erro e as decisões; linhas com erro ficam de fora e podem ser baixadas num CSV com a coluna `erro`. Exportar tudo gera os arquivos (alimentos, receitas, lançamentos e peso) no mesmo formato (no export os lançamentos saem um por linha, com kcal e macros calculados). Excluir conta pede para digitar EXCLUIR e apaga, de toda coleção, os documentos com `ownerId` do usuário, e o próprio usuário.
