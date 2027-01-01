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
| 12a | Refinamentos do Diário e da busca | 1, 3, 4, 5 | Chamada ao Claude para criar alimento por IA |
| 12b | Refinamentos de visão e compartilhamento: resumo, Progresso, markdown, itens públicos | 1, 13, 14 | — |
| 12c | Corpo com métricas personalizadas e "onde usei este item" | 15, 16 | — |
| 13 | Diário: nome e quantidade em linhas separadas, receita expansível, "Explodir em ingredientes", seleção com caixa "Todos", ações no lugar do menu e voltar desfaz a seleção | 1, 2, 3 | — |
| 14 | "Receitas que usam este item" nos painéis de alimento e receita, busca de receitas também pelo ingrediente e cursor já no nome ao criar item | 4 |
| 15 | Busca de receitas em dois grupos recolhíveis (nome, com começo antes do meio, e ingredientes) em Meus itens, Adicionar e ingrediente; botão "+ Novo alimento"; deslizar de lado entre Alimentos e Receitas; confirmação ao sair sem salvar em registro de Corpo, medida nova, nota do dia, lançamento, adição rápida, quantidade, metas, refeições e leitura de etiqueta | 4 |
| 10a | Sem conexão, parte 1: leituras guardadas no aparelho (Meus itens, receitas, ajustes, corpo) e ids criados no aparelho aceitos pela API | 4 |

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


## Entrega 12: refinamentos pedidos durante os testes

Dividida em três partes, uma por vez, cada uma sobre a anterior.

**12a, Diário e busca**
- Diário: nome do item numa linha e porção/quantidade em outra; espaço abaixo da barra de navegação para a barra de gestos do Android não sobrepor; receita expansível mostrando ingredientes e quantidades; "Explodir" a receita lançando os ingredientes separados.
- Seleção no Diário: menu sanduíche no lugar do ícone de mover, ícone de caixa marcada para "Todos", ações na posição da barra de navegação, voltar pede confirmação e desfaz a seleção.
- Busca: aba "Tudo" (recentes, depois meus itens, depois nativos); busca por qualquer parte do nome; botão "+" lança a última porção; a busca fica na tela e o texto é limpo depois de lançar; vale também ao adicionar ingredientes a uma receita; etiquetas de filtro do seletor de ingredientes não ficam cortadas.
- Painel de adição: link "Detalhes" (com micronutrientes) para alimentos e receitas, aba "Composição" nas receitas (personalizar antes de lançar) e "Mais nutrientes" expansível.
- Busca sem resultado: sugerir criar o alimento por IA (rascunho para conferir, marcado "estimado por IA").
- Meus itens: pressão longa seleciona vários (adicionar ao diário, agrupar em receita, excluir); busca de receitas por nome ou ingrediente; "Receitas que usam este ingrediente" a partir do painel do alimento/receita.
- Campos de texto: deslizar dentro de um campo de texto rola/troca de dia como fora dele.

**12b, visão e compartilhamento**
- Resumo do Diário e telas parecidas: "Carboidratos", "Gorduras" e "Proteínas" por extenso, com a quantidade junto do restante/excedido; alternar entre "restantes/excedidos" e "porção pelo todo" (40 g / 48 g) no resumo do Diário, nos valores da refeição e na média do Progresso.
- Progresso: setas duplas movem a janela 7 dias, setas simples 1 dia; botão para abrir o dia no Diário.
- Itens públicos ou privados (globo e cadeado) nas listas, publicar vários de uma vez; itens públicos podem ser lidos e copiados para um alimento próprio por qualquer usuário.
- Markdown (links, títulos e tópicos) na descrição das receitas, na nota do dia e na nota do registro de corpo.

**12c, Corpo e uso dos itens**
- Métricas personalizadas no registro de corpo (nome, valor decimal, unidade informada no primeiro registro), preenchíveis em qualquer registro e escolhíveis como gráfico, como peso e BF.
- "Onde usei este item": no painel do alimento ou receita, os dias em que foi lançado, direto ou dentro de uma receita lançada, sinalizando receita desatualizada; abre o Diário no dia; carrega os dias mais próximos primeiro, com botões para buscar mais antigos e mais novos.

## Entrega 45: layouts de alimento, receita e listas (desenhados nos wireframes 10i a 10p)

- **Alimento e receita (visualização e edição):** estrela e copiar na barra do topo nos dois modos; sem "Salvar" no topo nem botão largo no rodapé: **Salvar** (disquete) e **Editar** (lápis) flutuantes no canto de baixo à direita; faixa "Modo de edição" nos dois.
- **Alimento:** card 1 com nome e, na mesma linha, marca e código de barras. "Valores para" mostra sempre a **porção padrão** (sem porção padrão, 100 g), na visualização e na edição; "Normalizar para 100 g" continua só na edição. Calorias, Carboidratos, Gorduras e Proteínas empilhados (valor à esquerda, unidade à direita, borda na cor do gráfico) e o gráfico maior ao lado, acompanhando os números.
- **Receita:** ordem dos cards: nome e descrição, "Por porção" (mesmos campos compactos e gráfico; as tags de qualidade ficam na base), "Rendimento", Ingredientes, Nutrientes.
- **Linhas em 4 linhas** no Diário e nos ingredientes (nome; origem | marca; quantidade; calorias e macros) e **origem em azul + marca** nos resultados da busca (nome; origem | marca; "100 g · kcal · C · G · P" sem unidades; "Lançar: porção"). A API passa a devolver `origin` (fonte, dono, marca) nos lançamentos de alimento e nos ingredientes.
- **Lançamento desatualizado só quando a composição muda:** vale a composição por 100 g (macros e micronutrientes arredondados). Mudar só a ordem dos ingredientes, o rendimento ou trocar por um ingrediente igual não marca nada nem pergunta "Atualizar outros lançamentos?".
- **Arrastar (Diário e ingredientes):** o item arrastado some da lista; um vão cinza do tamanho do card marca onde ele cai (logo abaixo do card flutuante); o card flutuante é o mesmo componente da linha, com o tamanho medido ao segurar. Rolagem automática nas bordas.
- Saiu o aviso "Trocar aqui edita o lançamento. Para copiar, use o ⋯." do painel do lançamento.

## Entrega 46 — separador e painel de macros compacto
- Origem e marca passam a usar o pontinho: "Nativo · Do Bem" (busca, Diário e ingredientes).
- Alimento e receita (visualização e edição): rótulo "Carbos", campos de calorias e macros mais curtos (cabem 4 dígitos), anel do gráfico mais grosso (mesmo tamanho) e centralizado na área à direita.

## Entrega 47 — telas e sensação de uso
- Busca: botões de baixo com ícones (alimento, receita, raio da adição rápida).
- Painel de quantidade único (busca, lançamento, ingrediente): duas colunas (este lançamento · refeição fica / meta), tags de qualidade só no painel ampliado; ingrediente de receita com macros empilhados e gráfico.
- Diário: peso antes da origem ("200 g · Nativo · Do Bem"), adição rápida com raio, chips só com valor (um verde, um vermelho, zero é vermelho), ícone de alternar menor e em negrito.
- Anel dos gráficos com espessura intermediária (16% do diâmetro).
- Exclusão no Diário com tabela "a remover / dia fica (/ meta)".
- Skeleton loadings em listas, cartões e gráficos; seleção do Diário marca na hora e a soma aparece depois.
- Telas de alimento e receita: Voltar e Salvar sem alteração voltam à visualização; salvar com alteração também.

## Entrega 48 — nomes, nome de usuário e ajuste de macros
- Alimentos e receitas dividem uma lista de nomes por usuário (texto idêntico); criar e renomear com nome repetido é recusado (409); cópias, importação e receita feita do Diário ganham "(cópia)", "(cópia 2)"...; nomes já repetidos são renomeados no `npm run db:setup` (o mais antigo fica).
- "Seu nome de usuário": único pelo texto exato, 3 a 20 letras/números/_, sugerido a partir do nome da conta, editável em Conta (`PATCH /api/me/handle`); usado na busca, nas listas e na tela do alimento.
- Ajustes › Exibição: "Mostrar macros nos itens" (Diário e ingredientes de receita; a busca sempre mostra).

## Entrega 49 — Enviar feedback
- Ajustes › App › "Enviar feedback": tipo (Sugestão, Problema, Opinião), mensagem de várias linhas até 4.000 caracteres com contador, até 3 fotos (câmera ou galeria), envio com progresso e tela "Recebemos, obrigado!".
- Sem internet: "Guardar para enviar depois" guarda a mensagem no aparelho e envia ao abrir o app ou voltar a ele.
- API: `POST /api/feedback` (multipart), coleção `feedback`, fotos no mesmo armazenamento das fotos do Corpo, limite de 10 mensagens por dia, apagado junto com a conta.
- Quem lê: só no banco (coleção `feedback`).

## Entrega 50 — nomes: marca, cópia certa, aviso ao digitar; nome de usuário ao vivo
- Regra de nomes: alimento x alimento compara nome E marca (duas marcas do mesmo alimento podem coexistir); receita x receita e receita x alimento comparam só o nome.
- Criar cópia abre já com o primeiro nome livre ("Arroz (cópia 2)"), em alimento e receita.
- Aviso em vermelho abaixo do campo Nome enquanto a pessoa digita (alimento e receita), sem travar a digitação.
- Nome de usuário: "Disponível" / "Já está em uso" quase em tempo real (350 ms após parar de digitar, `GET /api/me/handle?value=`), e o Salvar age ao encostar o dedo (antes precisava de 2 toques com o teclado aberto).

## Entrega 51 — esqueletos, receita só para ver, avisos de campo bloqueado, 12 micronutrientes e período personalizado
- Skeletons no lugar dos círculos de carregamento: cartão de resumo do Diário, detalhes do alimento e detalhes da receita.
- Receita aberta pela lista sempre começa em visualização ("Editar receita" libera a edição); "Lançar no Diário" aparece também na visualização.
- Removidos "Escolher outro" (painel de quantidade do ingrediente) e "Remover ingrediente" (a lixeira da linha continua).
- Chips de porção dos painéis mais baixos (modo compacto).
- Toque em campo bloqueado: alimento que não é seu avisa "Este alimento não é seu. Crie uma cópia para ter a sua versão."; calorias e macros da receita avisam "Altere os ingredientes para mudar estes valores."
- Os 12 micronutrientes controlados (açúcares totais e adicionados, saturadas, trans, mono, poli, colesterol, fibra, sódio, potássio, cálcio, ferro) aparecem sempre na mesma ordem e com os mesmos nomes no painel ampliado, em Nutrientes do dia e no Progresso (os 3 sem meta de referência mostram só a média).
- Progresso: período "Personalizado" com início e fim livres; até 31 dias mostra cada dia, até ~6 meses cada semana, acima disso cada mês. « » andam a faixa inteira.

## Entrega 53 (A) — lixeira no Diário, painel de porção, tema e texto da receita
- Diário: lixeira vermelha à direita de cada lançamento (alimento, receita e adição rápida); toca, confirma e só então apaga (mesma confirmação da seleção, com "Desfazer"). Some no modo de seleção.
- Painel de porção: lista todas as porções, também ao editar; a que está aberta fica marcada "editando" e as outras só informam (ao adicionar, tocar numa preenche nome e peso).
- Tema: frase de introdução, mini-tela de prévia por opção (Automático metade claro/metade escuro), segunda linha ("Segue o celular", "Sempre claro", "Sempre escuro"), selo azul e fundo azul claro no selecionado.
- Receita: o campo passa a dizer "Peso de toda a receita pronta (g)".

## Entrega 54 (B) — painéis: unidade em dropdown, Qualidade, adição rápida e limite de 4 caracteres
- Quantidade: os chips de porção saem; a unidade é um seletor dentro do campo, à direita ("Gramas" primeiro, depois as porções do alimento, com a quantidade/peso de cada uma). Trocar de unidade sugere uma quantidade que faça sentido.
- Painéis ampliados (alimento, lançamento): as tags soltas dão lugar ao card "Qualidade" (o mesmo do cadastro, só leitura).
- Adição rápida (nova e editar): à esquerda Calorias (calculadas), Carbos, Gorduras e Proteínas nos campos coloridos; à direita como a refeição fica, com "/ meta". Sem gráfico. As calorias seguem calculadas pelos macros (4/9/4); editar as calorias à mão exige mudar o modelo e a API e ficou de fora.
- Campos coloridos (alimento, receita, quantidade, adição rápida): no máximo 4 caracteres contando a vírgula; valores altos perdem casas decimais primeiro (1234,5 → 1235; 123,45 → 123; 12,345 → 12,3), os pequenos mantêm (1,23; 0,12). A digitação não aceita o 5º caractere e a letra diminui se ainda ficar apertado. Só muda o que aparece, nunca o valor salvo.

## Entrega 55 (C) — gráficos do Progresso com hachura
- Calorias e macros: laranja abaixo da meta, verde dentro (±10%), vermelho com listras diagonais acima. Acima da meta a barra vai até o fim da trilha e não cresce mais (só a cor e a hachura contam o resto); abaixo da meta continua proporcional.
- Micronutrientes: só verde (dentro da referência) e vermelho com listras (fora); sem laranja.
- Legenda com a amostra listrada em "Acima" e "Fora".
- Também: o teste de integração do progresso passa a esperar "Açúcares adicionados" entre os parciais (12 micronutrientes).

## Entrega 60 — Progresso sem o tracinho da meta
- Saiu o tracinho vertical perto do fim das barras de calorias e macros, e o item "meta" da legenda. Nova escala: a barra cheia é a meta atingida (100%) e a barra cheia com listras é a meta excedida; abaixo da meta a barra é proporcional.

## Entrega 61 — esqueleto das refeições no Diário
- Enquanto o dia carrega, o Diário mostra um esqueleto por refeição abaixo do esqueleto do resumo; os cartões das refeições (vazios) só aparecem depois que o dia chega.

## Entrega 62 — esqueleto de alimento e receita com o desenho real
- Ao abrir um alimento ou uma receita, o carregamento mostra o desenho da tela: cartão do nome, cartão de calorias e macros com quatro campos à esquerda e o anel do gráfico (círculo vazado pulsando) à direita, e um cartão de linhas.

## Entrega 63 — "Lançar no Diário" só nas telas de visualização
- Receita: o botão "Lançar no Diário" aparece só na visualização; editando, ele some (e o aviso "Salve as mudanças..." também).
- Alimento: a visualização ganha o botão "Lançar no Diário", que abre o painel de quantidade (hoje, na primeira refeição; refeição e dia dá para trocar no painel). Editando, o botão não aparece.

## Entrega 64 — refeição sugerida pelo horário
- Ao lançar pelo botão "Lançar no Diário" do alimento e da receita, a refeição já vem marcada conforme o horário, mas é só a sugestão inicial: dá para trocar no painel antes de lançar.
- Cada refeição tem um horário típico, reconhecido pelo nome: café ~7h30, colação ~10h, almoço ~12h30, lanche (e café da tarde) ~16h, jantar ~20h, ceia ~22h30. Vale a de horário mais próximo; de madrugada (antes das 5h) conta como o fim do dia anterior. Refeições com nome desconhecido ficam entre as vizinhas, pela ordem da lista; sem nenhuma conhecida, o dia das 5h à meia-noite é dividido em partes iguais.

## Entrega 65 — refeição por horário também em Nutrientes e na leitura de tabela
- Nutrientes: a aba "Por refeição" abre na refeição do horário atual (antes, sempre na primeira).
- Leitura de tabela nutricional aberta sem refeição definida: sugere a refeição do horário (antes, a primeira da lista). Em ambos dá para trocar.

## Entrega 66 — primeiro dígito nos campos coloridos
- Os campos coloridos de calorias e macros (alimento, receita, quantidade e adição rápida) agora usam o campo de texto do app, que corrige o Android selecionando o primeiro caractere digitado (o seguinte o apagava, visto em Gorduras e Proteínas da adição rápida).
- Revisão no app inteiro: a leitura de tabela nutricional era o único lugar que ainda usava o campo padrão do sistema; passou para o campo do app. Todos os outros campos de texto já usavam o corrigido.

## Entrega 67 — refeição e dia da edição do lançamento
- Na tela de edição de um lançamento, "Refeição e dia" usa o mesmo seletor do lançamento (cada campo ocupa metade da largura), no lugar das etiquetas pequenas.

## Entrega 68 — "Lançar no Diário" da receita com o seletor grande
- O painel "Lançar no Diário" da tela da receita usa o mesmo seletor de refeição e dia do lançamento (cada campo com metade da largura), no lugar das etiquetas e do botão de dia pequenos.

## Entrega 69 — medidas do Corpo em um campo de seleção
- Na tela Corpo, a fileira de etiquetas (Peso, BF, Massa magra e medidas personalizadas) vira um campo de seleção: toque no campo, escolha a medida numa lista (a atual vem marcada). Funciona com qualquer número de medidas personalizadas.

## Entrega 70 — caixa de seleção por refeição no Diário
- No modo de seleção do Diário, cada refeição com itens ganha uma caixa antes do nome: tocar marca todos os itens dela (ou desmarca todos, se já estiverem marcados). A soma e o contador do topo acompanham.

## Entrega 71 — marcação parcial na caixa da refeição
- Com só alguns itens da refeição marcados, a caixa dela mostra um traço no meio (parcial). Um toque marca todos.

## Entrega 72 — ponto vira vírgula em todo campo numérico
- O campo de texto do app converte o ponto digitado em vírgula em todos os campos com decimais (calorias e macros, quantidade, medidas do Corpo, metas, receita, leitura de tabela...), não só nos campos coloridos.

## Entrega 73 — card de Minhas receitas com calorias e macros
- O card de receita em Meus itens passa a mostrar, como o de alimento, as calorias à direita e C, G e P embaixo (valores por porção).

## Entrega 74 — cópia de alimento e de receita não herda rascunho antigo
- O rascunho guardado no aparelho (ao ir para segundo plano com o formulário alterado) usava a mesma chave para "novo", "cópia" e "do Diário". Um rascunho velho de "novo alimento" ou "nova receita" (por exemplo com o nome repetido, de um teste) era restaurado por cima da cópia, que abria com o mesmo nome do original e o aviso de nome já usado. Agora cada origem tem seu próprio rascunho: novo, cópia de tal item, a partir de tal lançamento.

## Entrega 75 — primeiro toque nos painéis com o teclado aberto
- Nos painéis (Sheet) a rolagem passa a `keyboardShouldPersistTaps="always"`: com o teclado aberto, o primeiro toque num botão (por exemplo Salvar do nome de usuário) age na hora, em vez de só recolher o teclado e exigir um segundo toque. Tocar num espaço vazio do painel continua recolhendo o teclado: o fundo do painel é um toque que o fecha, e botões e campos ficam com o próprio toque.

## Entrega 76 — card "Qualidade" também para receitas
- No painel ampliado de uma receita (Quantidade, aberta pela busca) e de um lançamento de receita (detalhes do item no Diário), o card "Qualidade" agora aparece abaixo dos nutrientes, como já acontecia nos alimentos.
- Para receitas o card é só leitura e mostra o que foi calculado pelos ingredientes: proteína (com a explicação, por exemplo "cereal e leguminosa se completam"), carboidrato e gorduras. Não tem a linha de categoria nem as sugestões pelo nome, que não fazem sentido numa receita; os alertas por 100 g continuam.
- No lançamento a qualidade vem dos ingredientes congelados no momento do lançamento.

## Entrega 77 — período personalizado com a faixa pintada no calendário
- Progresso › Personalizado: um calendário só, que pinta a faixa inteira (como a seleção de semana pinta os 7 dias). Toca o primeiro dia, depois o último, e de novo, intercalando: o primeiro toque limpa a faixa anterior, o segundo fecha a faixa. Tocar antes do primeiro dia faz dele o novo primeiro dia. Extremos em destaque, dias do meio em tom suave.
- Os campos De/Até continuam: tocar num deles muda só aquela ponta no próximo toque, sem limpar a outra. O texto de baixo diz "Agora toque no último dia" ou quantos dias estão selecionados.

## Entrega 78 — atualizar lançamento de receita mantém as porções, não os gramas
- Antes: "Atualizar lançamento" trocava a composição pela da receita atual e mantinha os gramas. Um lançamento de 1 porção (310 g) de uma receita que passou a pesar 295 g ficava com 310 g, e o prato mostrava cada ingrediente na proporção do peso da receita nova vezes 310 g: 200, 85 e 10 g viravam 210, 89 e 11 g.
- Agora: se o lançamento era exatamente N porções da receita, ele continua sendo N porções da receita nova (os gramas acompanham o novo peso da porção: 295 g) e o prato mostra os ingredientes da receita (200, 85 e 10 g). Lançamentos por gramas (por exemplo 150 g) mantêm os gramas, como antes.
- Vale para o painel "Atualizar outros lançamentos?" (ao salvar a receita) e para o botão Atualizar do lançamento. Ao aplicar o lançamento à receita ("Atualizar a receita com este lançamento") os gramas do prato continuam como estavam.
- Teste de integração novo cobrindo 1 porção e lançamento por gramas.

## Entrega 79 — micronutrientes do Progresso sem o tracejado de meta
- Saiu a linha tracejada de meta dos mini gráficos de micronutrientes e o item "meta" da legenda: a cor (verde dentro, vermelho listrado fora) já diz se o dia ficou dentro da referência.
- A barra cheia é a referência atingida e acima dela não cresce mais (só muda a cor/hachura), como nos gráficos de calorias e macros. Abaixo da referência a barra é proporcional. Nutrientes sem referência (cinza) seguem escalados pelo maior valor.
- Nova nota abaixo da legenda: "Barra cheia = referência atingida; acima dela a barra não cresce, só muda a cor."- Cada coluna dos mini gráficos de micronutrientes ganhou um trilho cinza no fundo, como nas barras de calorias e macros: a barra ocupa parte ou todo o trilho (cheia quando a referência é atingida). Dias sem lançamento mostram só o trilho.

## Entrega 80 — foto da conta Google nos Ajustes
- A foto da conta Google (que já vem no token do login) aparece no lugar das iniciais no cartão da conta em Ajustes e na tela da conta. Sem foto, ou se ela não carregar (sem internet), ficam as iniciais, como antes.
- A API guarda só o endereço (https, servido pelo Google) e o atualiza a cada login; se o token vier sem foto, a anterior sai. Qualquer endereço que não seja https do googleusercontent.com é ignorado.
- Quem já está logado ganha a foto no próximo login (sair e entrar de novo).

## Entrega 81 — teste automático da receita restaurado
- Só teste (nada muda no app): a troca de rolagens por "rolar até Lançar no Diário", feita na entrega 72, apagou por engano um trecho do roteiro (salvar a receita e conferir no banco). Sem salvar, a receita continuava nova e o botão "Lançar no Diário" nunca aparecia; era isso que derrubava o grupo g2 do APK, não um defeito do app. O trecho foi restaurado.

## Entrega 82 — Avisos e mensagens (lado do usuário)
- Ajustes ganha "Avisos e mensagens", com ponto vermelho e a contagem de avisos e respostas não lidos.
- A tela tem duas abas: **Avisos** (da equipe para todos, do mais novo ao mais antigo, com "novo") e **Mensagens** (tudo o que você enviou em Enviar feedback, mesmo sem resposta, com o selo Aguardando envio, Enviado, Visto pela equipe ou Respondido; a resposta aparece dentro da própria mensagem). Abrir uma aba marca o que ela mostra como lido.
- API: `GET /api/inbox`, `GET /api/notices`, `POST /api/notices/read`, `GET /api/feedback` e `POST /api/feedback/read` (só os dados do próprio usuário). Teste de integração do ciclo Enviado, Visto e Respondido.
- O texto da tela de feedback deixa de prometer aviso nas novidades e passa a apontar para Ajustes › Avisos e mensagens.
- Os avisos e as respostas são criados na administração (entrega 83); até lá as abas aparecem vazias.

## Entrega 83 — Administração
- Só a conta cujo e-mail está em `ADMIN_EMAILS` (variável do servidor, fora do código e do repositório) vê a linha **Administração** em Ajustes; o servidor confere em toda chamada (as demais contas recebem 403). O administrador não vê diário, medidas, metas nem fotos do corpo de ninguém, e toda consulta fica registrada (`adminLog`).
- **Avisos:** lista (rascunhos e publicados, com quantas pessoas leram), botão flutuante "+ Novo aviso" e editor em painel de baixo (título até 80 e texto até 1.000 caracteres; Publicar pede confirmação, porque todos recebem; apagar também).
- **Caixa de feedback:** filtros Todos, Novos, Problemas, Sugestões, Tratados e Opiniões; **abrir já marca como visto** (a pessoa passa a ver "Visto pela equipe"); Marcar como tratado; **Responder em particular** (só a conta que enviou vê, na aba Mensagens; uma resposta por mensagem; marca como tratado); fotos do feedback pela API.
- **Números e contas:** cadastros, ativos em 7 dias, lançamentos de hoje e feedbacks novos (o cartão azul abre a caixa já filtrada por Novos), mais lista básica de contas com e-mail mascarado.
- API: `GET /api/admin`, `/api/admin/notices` (+`/:id`), `/api/admin/feedback` (+`/:id`, `/handle`, `/reply`, `/photo/:n`) e `/api/admin/stats`. Teste de integração de ponta a ponta.

## Entrega 84 — câmera com foto de referência
- "Tirar foto" no registro do Corpo abre a **câmera do app** (a galeria continua igual). A primeira foto da mesma pose aparece transparente por cima (40% por padrão; controle de **Transparência** de 0 a 100%), para você se encaixar no mesmo lugar.
- No topo: **✕**, o nome da pose e **trocar câmera**. Abaixo, a etiqueta "Referência: 19/11/2026 (primeira) ▾" com um **liga/desliga** (a escolha é lembrada) e, ao tocar na etiqueta, o painel para **trocar a foto de referência**, com "Usar sempre esta para a pose" e "Voltar para a primeira foto". Sem foto da pose: "Sem foto de referência para esta pose".
- **Timer** só com o ícone: tocar alterna desligado (riscado), 3, 5 e 10 s, com contagem grande na tela; tocar no botão durante a contagem cancela.
- Ajustes › Corpo › "Foto de referência na câmera" deixa a referência desligada por padrão (valem as preferências guardadas no aparelho).
- As fotos continuam reduzidas (JPEG, até 1600 px) e enviadas como antes. Só uso da câmera do aparelho: não há como testar no emulador do teste automático.

## Entrega 85 — Markdown simples nos textos
- Vale na **nota do dia**, na **observação do registro do Corpo**, na **descrição da receita** e nos **avisos** (o campo do editor de avisos e a leitura na aba Avisos).
- Aceita: título (`#`, `##`, `###`), **negrito** (`**texto**`), lista (`- item` ou `* item`) e links `https` (`https://…` ou `[texto](https://…)`), que abrem fora do app. Imagens, tabelas, HTML e itálico não existem. Textos antigos continuam valendo, sem mudança.
- Na edição a formatação aparece **no próprio campo**: os símbolos ficam esmaecidos e o texto já aparece em negrito, título ou azul. Em cima do campo, os botões **T** (título), **B** (negrito), **🔗** (link) e **• —** (lista) inserem os símbolos na linha ou na seleção.
- Na leitura (receita, Corpo, avisos) o texto sai formatado; a prévia da nota do dia, no Diário, mostra o texto sem os símbolos.
- Código: `packages/shared/src/markdown.ts` (leitor, com testes) e `apps/mobile/src/components/Markdown.tsx` (`MarkdownText`, `MarkdownInput`).


## Entrega 86 — "Personalizado" e ajuste de ingredientes ao lançar
- **Personalizado** (azul, com lápis) substitui "Desatualizado" nas **receitas**: o lançamento difere da receita salva quando foi ajustado ao lançar, foi ajustado depois, ou a receita mudou depois. Aparece como etiqueta acima do nome no Diário, na lista "Onde foi usado" e num aviso azul na tela do lançamento ("Este lançamento difere da receita salva. Os valores dele continuam como estão."), com as mesmas ações de antes. **Desatualizado** fica só para **alimentos** cujos valores por 100 g mudaram (mudar só as porções não conta).
- **Ajustar ingredientes** ao lançar uma receita (painel "Lançar no Diário" da receita e painel de quantidade vindo da busca): o botão abre a lista com o peso de cada ingrediente (kcal e macros do peso), **+ Adicionar ingrediente** (o extra leva lixeira vermelha à esquerda) e **↺ Voltar ao original**. Cada item mexido leva a etiqueta Personalizado numa linha própria, acima do nome. Mexer na quantidade com o prato ajustado escala todos os ingredientes juntos. A tabela "Este lançamento × <Refeição> fica" acompanha o prato. A receita salva não muda.
- **Refeição e dia** viram uma linha cheia, metade para cada (sem o "de"), e ficam no **topo** de todos os painéis, logo depois do cabeçalho do item.
- API: `recipeStatus` agora é `"custom"` (era `"outdated"`) e `recipeChanged` indica que a receita salva mudou; lançar com `ingredients` já nasce Personalizado.
- Código: `apps/mobile/src/components/AdjustIngredients.tsx` (hook `useAdjustIngredients` e componente), `PlaceSelector.tsx`, `Tag` (tom azul e ícone) em `ui/index.tsx`.

## Entrega 87 — macros nos itens por plano
- "Mostrar macros nos itens" (Ajustes › Exibição) passa a depender do plano. Sem o plano pago o interruptor aparece **desligado e travado, com cadeado**, e tocar abre o convite **"Quer ver os macros em cada item?"** com "Ver planos" e "Agora não". Os itens do Diário e dos ingredientes mostram só as calorias; macros seguem nos totais, nos gráficos e na busca.
- Como ainda não há cobrança, **toda conta conta como paga**: nada fica travado hoje. Quando o plano existir basta mudar `isPaid` em `apps/mobile/src/plan.ts` (o resto já pergunta por ele; `useShowItemMacros` junta plano e interruptor). "Ver planos" mostra por enquanto "Os planos chegam em breve".
- Novo ícone de cadeado (`lock`).

## Entrega 88 — "de" entre refeição e dia
- O seletor de refeição e dia volta a ter a palavra **"de"** entre os dois campos ("Almoço ▾ de Hoje ▾"), cada campo com metade da linha.
- Todos os painéis o trazem no topo: o da tabela nutricional (rótulo), que ainda o tinha na base, passa a abrir o rodapé com ele.

## Entrega 89 — nome da cópia da cópia
- Copiar um alimento ou receita quando a lista dos seus nomes já estava carregada calculava o nome sem ela e repetia "X (cópia)". Agora a cópia ganha o primeiro nome livre: "X (cópia)", "X (cópia 2)", "X (cópia 3)"... Vale ao copiar o original ou uma cópia (com "teste" e "teste (cópia)" existentes, qualquer um dos dois vira "teste (cópia 2)").

## Entrega 90 — micronutrientes sem meta em laranja amarelado
- Em Progresso › Micronutrientes, as barras dos nutrientes **sem meta de referência** (açúcares adicionados e gorduras mono e poli-insaturadas) deixam de ser cinza e usam o mesmo laranja amarelado de "Abaixo" do Calorias e macros. A legenda do final da tela ganha o item **"Sem meta"** com essa cor.

## Entrega 91 — título 3 do Markdown
- Os títulos do Markdown agora têm três tamanhos: `#` (20), `##` (17) e `###` (16), todos acima do texto comum (15). Antes o `##` e o `###` saíam do mesmo tamanho. O bloco ganha o campo `level` (testado em `markdown.test.ts`).

## Entrega 92 — editor de texto longo
- Ao editar um texto longo em tela própria (ex.: descrição da receita), o campo parava em cerca de 15 linhas e o que passava disso ficava fora da vista ou debaixo do teclado. Agora o painel **rola**, é limitado ao espaço acima do teclado e **acompanha o cursor** quando você digita no fim do texto; o campo cresce com o texto em vez de parar em 320 pontos. Novo `useKeyboardHeight`.

## Entrega 93 — "Voltar aos Ajustes" depois de enviar feedback
- O botão "Voltar aos Ajustes" da tela "Recebemos, obrigado!" só liberava a saída e não voltava (ficava parado na tela). Agora volta de verdade para os Ajustes.

## Entrega 94 — abrir a mensagem enviada num painel
- Em Ajustes › Avisos e mensagens › Mensagens, tocar numa mensagem abre um painel com o **texto inteiro**, as **fotos** anexadas (uma abaixo da outra) e a **resposta da equipe** com a data. O cartão da lista continua resumido; quem tem foto mostra "Toque para abrir". Sem internet o painel mostra o texto e "Fotos disponíveis com internet". Mensagem ainda guardada no aparelho (aguardando envio) mostra as fotos locais.
- API: `GET /api/feedback/:id/photo/:n` devolve a foto de uma mensagem **sua** (de outra conta ou inexistente: 404). Precisa de deploy da API para as fotos aparecerem.

## Entrega 95 — título curto em Administração › Contas
- O título da tela ficava cortado com reticências ("Administração › Números e contas"). Agora é "Administração › Contas". A linha em Administração continua "Números e contas".

## Entrega 96 — páginas legais (privacidade, termos e exclusão de conta)
- Três páginas públicas, em português, servidas pela própria API: `/privacidade`, `/termos` e `/excluir-conta`. Base para a ficha da Play Store (política de privacidade, formulário de segurança dos dados e página de exclusão de conta).
- A política descreve o que o app coleta de verdade (conta Google, diário, corpo e fotos, feedback, contagem de leituras) e com quem compartilha (Google, Vercel, MongoDB Atlas, Anthropic só com a foto da tabela, Open Food Facts só com o código de barras). Não há anúncios nem rastreadores.
- **Antes de publicar na loja:** preencher o responsável e o e-mail de contato em `apps/api/src/app/_legal.tsx` (aparecem destacados), definir a seção de planos nos termos e conferir se o banco mantém cópias de segurança (informar em `/excluir-conta`). Ainda não foi feito o deploy.

## Entrega 97 — acesso para assistente (MCP, só leitura)
- **Ajustes › Dados › Acesso para assistente**: lista as suas chaves (nome, criação, último uso, validade) com **Revogar** (confirma e vale na hora). **Gerar nova chave** pede o nome e a validade (**30 dias** é o padrão; 90 dias ou sem validade) e tem a opção **Incluir dados do corpo** (desligada). A chave aparece **uma única vez**, com **Copiar chave** e o endereço do servidor. Limite de 5 chaves ativas.
- A chave (`fh_live_…`) só **lê** e só enxerga a **própria conta**. No banco fica apenas o hash. Fotos do corpo nunca são compartilhadas; mensagens de feedback também ficam de fora. Excluir a conta apaga as chaves.
- API: `POST/GET /api/assistant-keys`, `DELETE /api/assistant-keys/:id` e o servidor MCP em `POST /api/mcp` (chave no cabeçalho `Authorization: Bearer`) ou `/api/mcp/<chave>`. Ferramentas: `get_day`, `get_progress` (até 92 dias), `get_goals`, `search_my_items` e, só com a opção do corpo, `get_body_logs`.
- Novo pacote no app: `expo-clipboard` (copiar a chave). **Precisa de deploy da API** para o assistente conseguir conectar.
- Como testar: gere uma chave, copie, adicione um conector MCP personalizado no assistente com o endereço `https://fit-happens-api.vercel.app/api/mcp` e a chave no cabeçalho; pergunte "o que comi hoje?".


## Entrega 98 — versão web (API, login, câmera e arquivos)
- **Versão web do app** (Expo web, mesmo código do Android) para hospedar como segundo projeto na Vercel: raiz `apps/mobile`, `vercel.json` com `expo export --platform web` (saída `dist`) e rewrite para `index.html`. `npm run web -w @fit-happens/mobile` roda localmente em `http://localhost:8081`.
- **CORS na API** (`apps/api/src/middleware.ts`): só as origens da variável `WEB_ORIGINS` (ex.: `https://fit-happens.vercel.app`) recebem permissão, nunca `*`; em desenvolvimento, `localhost:8081`. **Precisa de deploy da API** e de definir `WEB_ORIGINS` na Vercel.
- **Login com Google na web**: botão oficial do Google (Google Identity Services) na tela de login; o ID token vai para o mesmo `POST /api/auth/google`. No Android nada muda.
- **Sessão no navegador**: token e usuário em `localStorage` (`secureStorage.web.ts`).
- **Google Cloud (você precisa fazer):** no client OAuth do tipo **Aplicativo da Web** (o mesmo `googleWebClientId`), em **Origens JavaScript autorizadas**, cadastrar o endereço do site (ex.: `https://fit-happens.vercel.app`) e `http://localhost:8081` para testes. Sem URI de redirecionamento.
- **Código de barras na web**: a tela de scan tira fotos em sequência e procura o código com a API `BarcodeDetector` (Chrome, Edge, Android). Em navegadores sem ela (Firefox, Safari), use **Digitar o código**. A tabela nutricional pode ser fotografada ou escolhida da galeria; no celular o seletor de arquivo abre a câmera.
- **Exportar e importar CSV na web**: os arquivos são baixados pelo navegador e a importação usa o seletor de arquivo comum.
- **Conferido no navegador** (Chromium, 390 px e 1280 px, API simulada): login, Diário, Novo registro de corpo e a câmera do app. Dois defeitos achados e corrigidos: `Keyboard.metrics()` não existe na web (a tela de Corpo caía) e o envio da foto usava o formato do React Native no `FormData` (na web precisa ser um Blob).
- **Não testado:** login real com o Google (precisa da origem cadastrada), scan de código de barras com um código real, a câmera de referência com foto anterior e o envio real das fotos ao Vercel Blob.
- **Próximas partes:** layout para tela larga (wireframes para aprovação) e instalar como app (PWA).

## Entrega 99 — "Ler tabela" no cabeçalho de Novo alimento
- Em **Novo alimento** (do zero, não em cópia nem a partir de um lançamento) entra no cabeçalho, à direita, o botão **Ler tabela** (ícone de câmera). Ele abre a câmera já no modo Tabela nutricional (o mesmo de "Fotografar a tabela nutricional" da busca) e segue o fluxo existente: "Confira os valores lidos" e salvar. Nada mais muda na tela (opção C aprovada).
- Hoje o fluxo termina na tela "Confira os valores lidos", que cria o alimento; não volta ao formulário preenchido como sugeria o desenho. Se for desejado, é uma mudança à parte.
- Código: `apps/mobile/app/food/[id].tsx` (`headerRight`).


## Entrega 100 — "Para revisar": conflito entre aparelhos nas alterações feitas sem conexão
- **O que a tela resolve:** uma alteração feita sem conexão (quantidade, porção, dia ou refeição de um lançamento, e a nota do dia) pode chegar depois de outro aparelho ter mudado o mesmo campo. Vale **sempre a mudança mais recente de cada campo**. Campos diferentes não conflitam: os dois são aplicados.
- **Tela Para revisar** (`apps/mobile/app/review.tsx`): cada item mostra as duas versões, com o aparelho ("Este aparelho" ou "Outro aparelho"), o horário e o valor, e a que está valendo leva a etiqueta "Valendo agora". Os botões dizem o resultado ("Ficar com 2100 g", "Usar 1900 g"; nas notas, "Ficar com a nota do outro aparelho"). Ficar com o que vale só tira o item da lista; trocar envia a outra versão para a API.
- **Diário:** a faixa de avisos (aguardando conexão, recusadas, "Enviar agora") **continua**, como pedido. Quando há itens para revisar, aparece embaixo dela a linha "Para revisar · N mudanças".
- **API (precisa de deploy):** `PATCH /api/diary/:id` e `PUT /api/diary/note` aceitam os cabeçalhos opcionais `X-Changed-At` (quando a alteração foi feita) e `X-Base` (valor que cada campo tinha, em JSON com `encodeURIComponent`; na nota, só uma impressão do texto). Sem os cabeçalhos tudo funciona como antes, então **versões do app já instaladas e API antiga com app novo continuam funcionando** (sem a detecção). Com conflito a resposta traz `conflict` { winner, theirsAt, fields } além do `entry` (ou `note`). O lançamento ganha `updatedAt` a cada alteração (quantidade, porção, dia, refeição, mover). CORS passa a liberar os dois cabeçalhos para a versão web.
- **Limites desta entrega:** só a fila já existente é conferida (editar quantidade, porção, dia ou refeição de um lançamento e a nota do dia). Alimentos, receitas e metas não são editados sem conexão, então não entram aqui; mover vários, excluir e adição rápida não têm conferência. O aparelho aparece como "Este aparelho" ou "Outro aparelho": o nome do celular não é guardado. Alterações já na fila antes desta versão não têm conferência.
- Código: `apps/api/src/lib/conflict.ts` (com testes) e `packages/shared/src/fingerprint.ts`; fila em `apps/mobile/src/writeQueueLogic.ts` (`review`, `afterConflict`); envio em `apps/mobile/src/diary.tsx` (`flush`, `keepReview`, `switchReview`).

## Entrega 101 — etiqueta "Personalizado" que não sumia ao voltar os pesos à mão
- **Causa:** ao editar um lançamento de receita, a aba Composição mostrava os pesos **arredondados para inteiros** (3,2 g aparecia como "3"). Ao digitar à mão os pesos "originais", o valor salvo diferia da receita em décimos de grama. Como a conferência "voltou à receita?" tinha tolerância de 1% e, em pesos pequenos (receita de 7,4 g), 0,1 g já passa de 1%, o lançamento não era religado e seguia Personalizado. Além disso, um lançamento marcado como ajustado ficava Personalizado para sempre, mesmo com a composição por 100 g igual à da receita. O botão de atualizar o lançamento conforme a receita funcionava; o defeito era só nos pesos digitados.
- **App:** a composição do lançamento mostra uma casa decimal (como em "Ajustar ingredientes").
- **API:** a tolerância para religar passa a ser 1% **ou 0,06 g** por ingrediente (o que for maior); e um lançamento ajustado só é "Personalizado" se a composição por 100 g realmente difere da receita.
- **Precisa de:** deploy da API (corrige a etiqueta e o religar) **e** APK novo (só para a composição mostrar décimos). Só com a API, digitar os pesos exatos já religa.
- **Lançamentos já afetados** (como o de 28/12): ao abrir o lançamento e digitar os pesos da receita, ou usar o botão de atualizar conforme a receita, ele é religado.
- Testes: `apps/api/src/lib/diary.test.ts` e dois casos em `integration.test.ts`.
- **Etiqueta por lançamento:** o status é calculado a cada leitura do Diário, comparando cada lançamento com a receita **de agora** (igual: sem etiqueta; diferente: Personalizado). Antes, um lançamento ajustado só nele ficava Personalizado para sempre, mesmo quando a receita passava a ser igual a ele; agora a etiqueta troca de lado quando a receita muda (60 g ↔ 80 g de kiwi). Os botões de atualizar receita não mudaram. Teste de integração com esses passos. O Diário recarrega o dia ao voltar para a aba.

## Entrega 102 — chaves de Ajustes respondem na hora
- **Causa:** o interruptor "Mostrar macros nos itens" só mudava depois de a configuração do usuário ser trocada no app todo (o que refaz o Diário e as receitas), então o toque parecia demorar. O mesmo valia para a escolha do tema.
- **Agora:** o interruptor e o tema escolhido mudam no mesmo toque; a gravação vem logo em seguida, em segundo plano, e se falhar o valor volta com o aviso "Não foi possível salvar". Antes, no interruptor de macros, a falha era silenciosa.
- As outras chaves de Ajustes: "Foto de referência na câmera" já usava estado local (sem atraso); os botões de visão de macros (Itens e Progresso) são ícones e trocam o conteúdo da tela, não uma chave.
- **Precisa de APK novo** (só o app muda; a API não).

## Entrega 103 — nome da cópia já abre com o primeiro livre
- **Causa:** ao copiar um alimento ou receita, o formulário abre com "(cópia)" e troca para "(cópia 2)" quando a lista dos seus nomes chega. A troca só valia se o nome ainda fosse o sugerido, mas essa conferência rodava depois de a sugestão já ter sido atualizada e nunca batia; o nome ficava "(cópia)" no formulário. Vale para copiar o original (com cópia já existente) e para copiar a própria cópia.
- **Agora:** a conferência usa a sugestão anterior, então o formulário mostra "(cópia 2)", "(cópia 3)"… Quem já digitou outro nome não é afetado. Ao salvar, a API sempre escolhe o primeiro nome livre (já era assim; testes novos cobrem copiar a cópia, em alimentos e receitas).
- **Precisa de APK novo** (a API não muda).

## Entrega 104 — balão do "i" (C, G e P) não fica mais por baixo do cartão
- **Causa:** o balão do botão "i" abria dentro do cartão do resumo, que é seguido por outro cartão; o seguinte o cobria e a palavra "proteínas" aparecia pela metade. Valia também para o "i" do Progresso e do registro do Corpo.
- **Agora:** o balão abre numa camada por cima de tudo, logo abaixo do botão e alinhado à direita; toque em qualquer lugar fecha.
- **Precisa de APK novo** (a API não muda). Código: `InfoTip` em `apps/mobile/src/ui/index.tsx`. Não conferido no aparelho.

## Entrega 105 — cartão Nutrientes do Diário aparece como esqueleto ao carregar
- Enquanto o dia carrega, o cartão **Nutrientes** é um bloco de esqueleto (como o resumo e as refeições) e só vira o cartão de verdade quando o dia chega. Se o carregamento falha, o cartão volta a aparecer normal. Só o app muda; **precisa de APK novo**. Junto com o balão do "i" (entrega 104), no mesmo APK.
- **Balão cortado (Corpo):** o balão do "i" de um campo na metade esquerda da tela (Gordura visceral no DEXA) crescia para a esquerda e saía da tela. Agora, no lado esquerdo ele cresce para a direita e, no direito, para a esquerda, sempre dentro da tela.

## Entrega 106 — Personalizado na tela do lançamento e dias da semana em Metas
- **Etiqueta na tela do lançamento:** ela ainda aparecia em um lançamento ajustado que já era igual à receita, porque a tela somava a marca "ajustado" ao status do servidor. Agora usa só o status do servidor, a mesma comparação do Diário (igual à receita de agora: sem etiqueta; diferente: Personalizado). O mesmo vale para "Onde foi usado" e para a resposta de lançar (`POST /api/diary` agora já traz o status). **Precisa de deploy da API e de APK novo.**
- **Vínculo:** o lançamento guarda sempre a referência da receita (`refId`), que nenhum ajuste apaga. Mudar a receita não altera a composição nem as calorias dos lançamentos já feitos (eles guardam a própria cópia); só a etiqueta muda. Se a receita for excluída, continua "Receita original excluída" (comportamento mantido).
- **Metas do dia › Por dia da semana:** os sete dias viram círculos em uma linha só, com a inicial (D S T Q Q S S), repartindo a largura, o escolhido preenchido. O leitor de tela lê o nome inteiro; o nome do dia escolhido já aparece em "Usar a meta de sexta em todos os dias". Só o app muda.

## Entrega 107 — rolar a tela de alimento/receita começando num campo, na visualização
- **Causa:** na tela só para ver (alimento ou receita), os campos de texto desabilitados ainda eram campos nativos do Android, que seguram o gesto e impediam a tela de rolar quando o dedo começava neles; na edição já funcionava (os campos numéricos já usavam a mesma proteção). Agora os campos só para ver não recebem o toque, então arrastar rola a tela e o duplo toque para editar também vale sobre eles. Só o app muda; **precisa de APK novo**. Não conferido no aparelho.

## Entrega 108 — Salvar do nome de usuário age no primeiro toque
- **Causa provável:** o botão Salvar ficava desabilitado enquanto o app ainda não tinha o texto final do campo (o teclado do Android entrega os últimos caracteres só quando fecha). Desabilitado, o toque caía no fundo do painel, que apenas fecha o teclado; no segundo toque o texto já estava completo. Relato: "no primeiro toque o teclado só fecha; no segundo envia".
- **Agora:** o botão nunca fica desabilitado (só ocupado ao enviar). Ao tocar, o teclado fecha, o app espera um instante pelo texto final, confere (3 a 20 letras, números ou _; já em uso) e envia, com a mensagem de erro no lugar quando não vale. Só o app muda; **precisa de APK novo**. Não conferido no aparelho.

## Entrega 109 — ícone do timer desligado na câmera do Corpo
- O risco que cortava o relógio do timer era uma barra solta, torta e fora do centro. Agora são dois ícones parecidos: **relógio** (timer ligado, com os segundos ao lado) e **relógio riscado** (desligado), com o risco desenhado dentro do próprio ícone. Só o app muda; **precisa de APK novo**. Não conferido no aparelho. Código: `Icon.tsx` (`timerOff`) e `apps/mobile/app/camera.tsx`.

## Entrega 110 — marca de tema escolhido não fica cortada
- Em Ajustes › Tema, a bolinha com o "certo" da opção escolhida ficava meio para fora do cartão (canto superior direito) e a rolagem do painel a cortava, principalmente na opção da direita (Escuro). Agora ela fica dentro do cartão, no canto, com um anel na cor do fundo. Só o app muda; **precisa de APK novo**. Não conferido no aparelho.

## Entrega 111 — "Onde foi usado" e texto do Exportar CSV
- **Onde foi usado (receita):** o painel mostrava Personalizado num lançamento ajustado que já era igual à receita porque o app somava a marca "ajustado" ao status. O app já usa só o status do servidor (entrega 106), e a API agora só envia a marca "ajustado" quando o lançamento ainda difere da receita; assim o APK 97 também fica certo só com a API. Teste de integração cobre o painel.
- **Exportar tudo (CSV):** o botão dizia "Salvar os 3 numa pasta", mas o painel lista quatro arquivos (alimentos, receitas, lançamentos e peso) e o salvamento já gravava todos os que a API devolve. Era só o texto: agora o botão mostra a quantidade real ("Salvar os 4 numa pasta") e a frase acima cita os pesos.

## Entrega 112 — MCP agora também cria e edita (sem excluir)
- **Chave com "Permitir criar e editar":** nova opção ao gerar a chave em Acesso para assistente (desligada por padrão; chaves antigas continuam só de leitura). Com ela o MCP ganha: `add_diary_entry`, `update_diary_entry`, `create_food`, `update_food`, `create_recipe`, `update_recipe` e `save_favorite_meal` (cria ou altera; mesmo nome substitui, como no app). **Nenhuma ferramenta exclui**, por isso não há backup.
- **Leituras com mais detalhe:** `get_day` traz id do lançamento, id da refeição e todos os nutrientes (micronutrientes) por item e no total; `search_my_items` traz id e `nutrients`. Novas: `search_foods`, `get_food`, `get_recipe`, `get_favorite_meals`.
- **Precisa de deploy da API** (e APK novo só para a opção no app). Teste de integração cobre criar/editar/favoritas e o isolamento entre contas; não rodou aqui (sem MongoDB), roda no CI.

## Versão web — correções antes de publicar
- **Tela em branco:** o site compilava, mas não abria: `Keyboard.metrics` não existe no navegador (`useKeyboardHeight.ts`).
- **"Descartar alterações?" e "Alterações recusadas":** o `Alert` do React Native não faz nada na web, então a tela de edição não deixava sair com alterações. Agora usa a caixa do navegador (`alert.web.ts`). No Android nada muda.
- **Fotos:** envio como arquivo de verdade (`formPhoto.web.ts`) e fotos privadas baixadas com o token (`PrivateImage.web.tsx`), porque a tag de imagem do navegador não envia o cabeçalho de autorização.
- **Tela larga:** o app fica numa coluna central de 600 px (`public/index.html` e `useAppWidth.ts`).
- **Testado** no Chrome com a API simulada: login, abas, alimento, busca, metas e descarte de alterações. **Falta conferir** com a API real: login com Google, câmera e envio de fotos.

## Versão web — layout largo, parte 1 (login, menu lateral e Diário)
- **A partir de 900 px (só na web)** o app ocupa a janela inteira: o menu inferior vira um **menu lateral fixo** à esquerda (Diário, Progresso, Corpo, Meus itens, Ajustes), como no desenho aprovado. Entre 640 e 899 px continua a coluna central de 600 px; no celular nada muda.
- **Login** vira um cartão centralizado de 420 px.
- **Diário** em duas colunas: refeições à esquerda; resumo, Nutrientes e Nota do dia à direita, fixos ao rolar. A seleção de itens mantém o menu lateral.
- Código: `src/useAppWidth.ts` (`useIsWide`, `WIDE_MIN`, `SIDEBAR_WIDTH`), `src/components/SideMenu.tsx`, `app/(tabs)/_layout.tsx`, `app/(tabs)/index.tsx`, `app/login.tsx`, `public/index.html`.
- **Conferido no navegador** (Chromium, 390, 760 e 1280 px, API simulada): login, menu lateral e Diário vazio. Typecheck e testes passam.
- **Painéis laterais (parte 2):** no layout largo, + Adicionar, Conta, Metas, Refeições, Alimento, Receita, Nutrientes, Corpo (novo, detalhe, comparar), Avisos, Lembretes, Sequência, Conquistas, Acesso para assistente, Feedback e Para revisar abrem num painel de 560 px à direita, com o app e o menu lateral ao fundo (`panel` em `app/_layout.tsx`). Conferido o Nutrientes; ao abrir um endereço direto (ex.: /metas) não há tela ao fundo.
- **Fundo escurecido e clique fora fecham o painel** (`screenLayout` em `app/_layout.tsx`), conferido no navegador.
- **Falta (próximas partes):** janelas de quantidade e adição rápida como painel (hoje seguem como folha de baixo), Progresso, Corpo, Meus itens e Ajustes em colunas, menu destacando "Meus itens" ao editar alimento/receita, setas do teclado nos sliders de Metas.
- **Correção:** o Diário não rolava na vertical na web (o conteúdo do dia ficava cortado quando passava da altura da janela). A página do dia agora recebe a altura da lista (`onLayout` do FlatList), como Meus itens já fazia. Conferido no navegador a 380 px de altura: Diário, Progresso e Corpo rolam.
- **Validação da web (30/12), correções:** (1) a roleta de peso agora arrasta com o botão do mouse pressionado e encaixa no valor, também com a roda; (2) zoom da câmera na web: a prévia é ampliada (1× a 3×) e a foto é recortada na mesma proporção, porque o expo-camera ignora `zoom` no navegador (`src/webZoom.web.ts`); (3) no layout largo toda janela de baixo (`Sheet`), calendários inclusive, vira uma janela centralizada de 520 px; (4) o "…" do painel de lançamento abre uma janela flutuante ao lado do botão (`Sheet` com `anchor`); (5) barras de rolagem finas, nas cores do tema escolhido (variáveis CSS definidas em `app/_layout.tsx`).
- **Carregamento aos poucos de listas longas (pendente):** as listas de Meus itens já desenham só o que aparece, mas a API devolve tudo de uma vez. Carregar por partes de verdade precisa de `limit`/`cursor` em `/api/foods` e `/api/recipes`.
- **Janela flutuante (todos os casos):** além do "…" do lançamento, abrem como janela ao lado do botão, no layout largo: menu de foto do registro do Corpo, escolher a foto em Comparar fotos, adicionar foto no Feedback e Filtros da busca do + Adicionar (`anchorFromEvent` + `Sheet anchor`). Conferido no navegador: Filtros.
- **Listas longas aos poucos:** a API aceita `limit` (1 a 200) e `cursor` em `GET /api/foods` e `GET /api/recipes` e devolve `nextCursor`; sem `limit` a resposta é a de sempre (o APK atual não muda). Meus itens pede 50 por vez e traz mais ao rolar até o fim; ao buscar, carrega o restante para a busca e a ordem por relevância enxergarem tudo. Conferido no navegador com 120 alimentos simulados (50, depois cursor 50 e 100). **Precisa publicar a API** para valer de verdade; enquanto isso a API antiga devolve tudo e o app funciona igual. Teste unitário em `apps/api/src/lib/paging.test.ts`; o de integração (precisa de MongoDB) está em `integration.test.ts`.
- **Gavetas da web (aprovadas pelo Victor em 2026-12-31):** no layout largo, Alimento, Receita, Registro do Corpo (ver, novo e comparar), Metas do dia, Refeições, Nutrientes, Conta e Conquistas viram telas dedicadas (menu lateral à esquerda com a área de origem destacada); Para revisar, Sequência, Notificações, Lembretes, Acesso para assistente e Feedback viram janela centralizada com título e ×; + Adicionar continua em gaveta. Quantidade, Adição rápida e Escolher ingrediente abrem como janela no meio da tela, com o fundo escurecido.
- **Micronutrientes ampliados (web):** no layout largo, tocar num nutriente da tabela destaca a linha e mostra, numa coluna fixa à direita, o gráfico dele por dia (barras com valor, linha tracejada da meta, média e meta); "Quem mais contribuiu" fica nessa coluna e o × limpa a escolha. No celular continua abrindo direto "Quem mais contribuiu".
- **Colunas na web (Corpo e Ajustes):** no layout largo, Corpo mostra o gráfico à esquerda e a lista de registros à direita; Ajustes divide os grupos em duas colunas (conta, Diário, Exibição e Corpo à esquerda; App, Dados e Sair à direita). No celular nada muda.
- **Contagem real nas abas de Meus itens:** a API de alimentos e receitas passa a mandar `total` (tamanho da lista inteira) junto de cada página; as abas mostram esse total em vez de só o que já carregou. Com a API antiga (sem `total`) vale o que já chegou, então o app funciona nos dois casos. **Depende de publicar a API.**
- **Resumo do Diário na tela larga:** Carboidratos, Gorduras e Proteínas por extenso (nome na primeira linha, gramas e "restantes/excedidos" na segunda) e sem o ícone "O que são C, G e P". No celular continua C, G e P.
