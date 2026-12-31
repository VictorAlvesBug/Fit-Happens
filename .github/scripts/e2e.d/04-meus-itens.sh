# Entrega 4: Meus itens (alimentos e receitas), receita no Diário e "Agrupar" (abre a tela de receita).
# Usa depois de amanhã (D2) para os lançamentos e volta para Hoje no fim.
# shellcheck shell=bash

D2="$(python3 -c "import datetime; print(datetime.date.fromisoformat('$TODAY') + datetime.timedelta(days=2))")"
D2_BR="$(python3 -c "d='$D2'; print(d[8:10] + '/' + d[5:7] + '/' + d[0:4])")"
D2_OTHER_MONTH="$([ "${D2:0:7}" != "${TODAY:0:7}" ] && echo 1 || echo 0)"

api_post() { curl -sf -X POST -H "Authorization: Bearer $E2E_TOKEN" -H "content-type: application/json" -d "$2" "$API$1"; }
# Avalia uma expressão Python sobre o JSON da entrada (variável d).
jq_py() { python3 -c "import json,sys; d=json.load(sys.stdin); print($1)"; }

# Escolhe D2 num calendário aberto (avança o mês se precisar).
pick_d2() {
  [ "$D2_OTHER_MONTH" = 1 ] && tap "Próximo mês"
  tap "$D2_BR"
}

echo "-- 4.1 Alimento próprio: tabela de 30 g normalizada para 100 g"
tap "Meus itens"
wait_for "Meus Alimentos"
tap "+ Novo alimento"
wait_for "Novo alimento"
type_into "Nome do alimento" "Pasta%sde%samendoim%se2e"
type_into "Gramas da porção de referência" "30"
hide_keyboard
type_into "Calorias da porção" "188"
hide_keyboard
type_into "Carboidratos da porção" "6"
hide_keyboard
type_into "Gorduras da porção" "16"
hide_keyboard
type_into "Proteínas da porção" "8"
hide_keyboard
# Arrastar a tela começando num campo numérico (nutrientes) tem que rolar a tela.
swipe_up_from "Proteínas da porção" "Nome do alimento"
scroll_to "Normalizar para 100 g"
tap "Normalizar para 100 g"
wait_for "627"   # 188 kcal em 30 g = 626,7 kcal em 100 g (o campo mostra no máximo 4 caracteres)
wait_for "26,7"
shot alimento-normalizado
tap "Salvar alimento"
wait_for "Pasta de amendoim e2e"
shot meus-alimentos
got="$(api "/api/foods?q=amendoim%20e2e" | jq_py "' '.join('%s:%.1f:%.1f' % (f['name'], f['per100g']['kcal'], f['per100g']['protein']) for f in d['foods'])")"
[ "$got" = "Pasta de amendoim e2e:626.7:26.7" ] || fail "Banco: alimento esperado 626,7 kcal e 26,7 g de proteína por 100 g, veio '$got'."
check_alive "alimento próprio"

echo "-- 4.2 Criar cópia de um alimento da TACO (pelos Detalhes do item no Diário)"
tap "Diário"
wait_for "Hoje ▾"
reveal "Arroz, tipo 1, cozido · 100 g"
tap "Arroz, tipo 1, cozido · 100 g"
tap "Detalhes de Arroz, tipo 1, cozido"
wait_for "Visualizando..."
tap "Criar cópia"
wait_for "Novo alimento"
wait_for "128"
type_into "Nome do alimento" "Arroz%scopia%se2e"
hide_keyboard
tap "Salvar alimento"
wait_for "Hoje ▾"
got="$(api "/api/foods?q=copia%20e2e" | jq_py "' '.join('%s:%s:%g' % (f['name'], f.get('copiedFrom'), f['per100g']['kcal']) for f in d['foods'])")"
[ "$got" = "Arroz copia e2e:taco:3:128" ] || fail "Banco: cópia da TACO esperada, veio '$got'."

echo "-- 4.3 Receita com 2 ingredientes, rendimento e peso pronto"
tap "Meus itens"
tap "Minhas Receitas"
tap "+ Nova receita"
wait_for "Nova receita"
type_into "Nome da receita" "Arroz%scom%sfeijao%se2e"
hide_keyboard
# Voltar com a receita preenchida pede confirmação; "Continuar editando" fica na tela.
adb shell input keyevent KEYCODE_BACK
wait_for "Descartar alterações?"
tap "Continuar editando"
wait_for "Nova receita"
# Descrição de várias linhas: abre o editor em tela própria, digita 3 linhas e conclui; nada pode se perder.
tap "Descrição da receita"
wait_for "Concluir"
sleep 1
adb shell input text "Preparo%s1:%scozinhar%so%sarroz%se%so%sfeijao%sseparados"
adb shell input keyevent 66
adb shell input text "Preparo%s2:%smisturar%se%sservir%squente%scom%ssalada"
adb shell input keyevent 66
adb shell input text "Obs:%sguardar%sna%sgeladeira%spor%sate%s3%sdias"
sleep 1
hide_keyboard
tap "Concluir"
wait_gone "Concluir"
scroll_to "Adicionar ingrediente"
tap "Adicionar ingrediente"
wait_for "Buscar ingrediente"
adb shell input text "arroz%stipo%s1"
tap "Arroz, tipo 1, cozido" 30
type_qty "200"
hide_keyboard
tap "Incluir na receita"
# A busca de ingredientes continua aberta depois de incluir: volta à receita.
hide_keyboard
adb shell input keyevent KEYCODE_BACK
reveal "Arroz, tipo 1, cozido · 200 g"
wait_for "Arroz, tipo 1, cozido · 200 g"
scroll_to "Adicionar ingrediente"
tap "Adicionar ingrediente"
wait_for "Buscar ingrediente"
adb shell input text "feijao%scarioca%scozido"
tap "Feijão, carioca, cozido" 30
type_qty "100"
hide_keyboard
tap "Incluir na receita"
# A busca de ingredientes continua aberta depois de incluir: volta à receita.
hide_keyboard
adb shell input keyevent KEYCODE_BACK
reveal "Feijão, carioca, cozido · 100 g"
wait_for "Feijão, carioca, cozido · 100 g"
# Reordenar: segurar a alça do feijão e soltar acima do arroz (a ordem sai no banco depois de salvar).
read -r fx fy < <(find_node "Arrastar Feijão, carioca, cozido") || fail "Alça do feijão não apareceu."
read -r ax ay < <(find_node "Arrastar Arroz, tipo 1, cozido") || fail "Alça do arroz não apareceu."
drag_hold "$fx" "$fy" "$ax" $((ay - 25))
sleep 1
read -r fx2 fy2 < <(find_node "Arrastar Feijão, carioca, cozido") || fail "Alça do feijão sumiu depois de arrastar."
read -r ax2 ay2 < <(find_node "Arrastar Arroz, tipo 1, cozido") || fail "Alça do arroz sumiu depois de arrastar."
[ "$fy2" -lt "$ay2" ] || fail "Reordenar: o feijão deveria ficar acima do arroz (feijão y=$fy2, arroz y=$ay2)."
# Arrastar a tela começando em cima de um campo de texto (nome e descrição) tem que rolar a tela.
scroll_to "Nome da receita"  # com o cartão do topo e os ingredientes, o nome fica acima da dobra
swipe_up_from "Nome da receita"
read -r W H < <(adb shell wm size | sed -E 's/.* ([0-9]+)x([0-9]+).*/\1 \2/' | tr -d '\r')
adb shell input swipe $((W / 2)) $((H * 3 / 10)) $((W / 2)) $((H * 8 / 10)) 300; sleep 1 # volta ao topo
swipe_up_from "Descrição da receita" "Nome da receita"
scroll_to "Peso da receita inteira pronta"
# O botão flutuante Salvar cobre o canto de baixo à direita: rola mais um pouco para o campo ficar livre dele.
adb shell input swipe $((W / 2)) $((H * 6 / 10)) $((W / 2)) $((H * 4 / 10)) 300; sleep 1
type_into "Porções que a receita rende" "2"
type_into "Peso da receita inteira pronta" "400"
hide_keyboard
scroll_to "1 porção = 200 g"
shot receita
tap "Salvar receita"
wait_for "Arroz com feijao e2e"
wait_for "Rende 2 porções de 200 g"
shot minhas-receitas
got="$(api "/api/recipes?q=feijao%20e2e" | jq_py "' '.join('%s:%g:%g:%d:%.0f' % (r['name'], r['totalWeightG'], r['servingGrams'], len(r['ingredients']), r['per100g']['kcal']) for r in d['recipes'])")"
[ "$got" = "Arroz com feijao e2e:400:200:2:83" ] || fail "Banco: receita esperada (400 g, porção 200 g, 83 kcal/100 g), veio '$got'."
got="$(api "/api/recipes?q=feijao%20e2e" | jq_py "' '.join('%g' % i['grams'] for r in d['recipes'] for i in r['ingredients'])")"
[ "$got" = "100 200" ] || fail "Banco: a ordem dos ingredientes deveria ser feijão (100 g) e arroz (200 g), veio '$got'."
got="$(api "/api/recipes?q=feijao%20e2e" | jq_py "' || '.join(' | '.join(r.get('description', '').split(chr(10))) for r in d['recipes'])")"
[ "$got" = "Preparo 1: cozinhar o arroz e o feijao separados | Preparo 2: misturar e servir quente com salada | Obs: guardar na geladeira por ate 3 dias" ] || fail "Banco: descrição de 3 linhas esperada inteira, veio '$got'."

echo "-- 4.4 Lança a receita no Diário de depois de amanhã"
tap "Arroz com feijao e2e"
wait_for "Visualizando..."
scroll_to "Lançar no Diário"
tap "Lançar no Diário"
wait_for "Hoje ▾"
# A refeição vem sugerida pelo horário: abre o seletor por qualquer nome e escolhe Almoço.
for m in "Café da manhã" "Almoço" "Lanche" "Jantar" "Ceia" "Colação"; do
  if find_node "$m ▾" >/dev/null; then tap "$m ▾"; break; fi
done
tap "Almoço"
tap "Hoje ▾"
pick_d2
tap "Usar este dia"
scroll_to "Lançar"   # com o gráfico no painel, o botão fica abaixo da dobra
tap "Lançar"
sleep 3
got="$(api "/api/diary?date=$D2" | jq_py "' '.join('%s:%s:%s:%g' % (e['type'], e['mealSlotId'], e['snapshot']['name'], e['grams']) for e in d['entries'])")"
[ "$got" = "recipe:almoco:Arroz com feijao e2e:200" ] || fail "Banco: receita lançada esperada em $D2, veio '$got'."
adb shell input keyevent KEYCODE_BACK
# A receita abre só para ver: um Voltar sai para a lista (se ainda estiver na receita, o segundo sai).
sleep 1
find_node "Minhas Receitas" >/dev/null || adb shell input keyevent KEYCODE_BACK
wait_for "Minhas Receitas"

echo "-- 4.5 Agrupa 2 itens do Diário como receita"
api_post /api/diary "{\"date\":\"$D2\",\"mealSlotId\":\"almoco\",\"refId\":\"taco:3\",\"grams\":50}" >/dev/null || fail "Não consegui lançar pela API."
tap "Diário"
tap "Escolher dia"
pick_d2
tap "Ir para o dia"
wait_for "$D2_BR ▾"
reveal "Arroz com feijao e2e · 1 porção (200 g)"
long_press "Arroz com feijao e2e · 1 porção (200 g)"
wait_for "1 selecionado"
tap "Todos"
wait_for "2 selecionados"
tap "Agrupar"
wait_for "Salvar receita"   # abre a tela de receita nova, sem nome e com os 2 ingredientes; o Diário só muda ao salvar
shot agrupar
type_into "Nome da receita" "Prato%se2e"
hide_keyboard
tap "Salvar receita"
reveal "Prato e2e · 1 porção (250 g)"
wait_for "Prato e2e · 1 porção (250 g)"
shot agrupado
got="$(api "/api/diary?date=$D2" | jq_py "' '.join('%s:%s:%g' % (e['type'], e['snapshot']['name'], e['grams']) for e in d['entries'])")"
[ "$got" = "recipe:Prato e2e:250" ] || fail "Banco: esperado 1 lançamento da receita agrupada, veio '$got'."
got="$(api "/api/recipes?q=prato%20e2e" | jq_py "' '.join('%s:%s' % (r['name'], ','.join(i['type'] for i in r['ingredients'])) for r in d['recipes'])")"
[ "$got" = "Prato e2e:recipe,food" ] || fail "Banco: receita agrupada esperada com a receita e o arroz, veio '$got'."

echo "-- 4.6 Volta para Hoje"
tap "Escolher dia"
tap "Hoje"
tap "Ir para o dia"
wait_for "Hoje ▾"

echo "-- 4.7 A receita aparece na busca do Diário e lança por lá"
scroll_to "Adicionar em Café da manhã"
tap "Adicionar em Café da manhã"
wait_for "Adicionar ao"
hide_keyboard
tap "Minhas Receitas"
tap "Arroz com feijao e2e"
wait_for "Campo de quantidade"
shot receita-na-busca
hide_keyboard
scroll_try "Adicionar" || true   # com o teclado aberto o botão pode ter ficado abaixo da dobra do painel
tap "Adicionar"
tap "Voltar"   # a busca continua aberta depois de lançar
wait_for "Hoje ▾"
rid="$(api "/api/diary?date=$TODAY" | jq_py "' '.join(e['_id'] for e in d['entries'] if e['type'] == 'recipe' and e['snapshot']['name'] == 'Arroz com feijao e2e')")"
[ -n "$rid" ] || fail "Banco: a receita lançada pela busca não apareceu hoje."

echo "-- 4.7b Receita expansível no Diário e Explodir em ingredientes"
# Rótulo do lançamento ("nome · quantidade") e o 1º ingrediente na escala do prato, como o app mostra.
rlabel="$(api "/api/diary?date=$TODAY" | jq_py "[ '%s · %s' % (e['snapshot']['name'], ('%s %s (%s g)' % (('%g' % e['serving']['quantity']).replace('.', ','), e['serving']['name'], ('%g' % e['grams']).replace('.', ','))) if e.get('serving') else ('%s g' % ('%g' % e['grams']).replace('.', ','))) for e in d['entries'] if e['_id'] == '$rid' ][0]")" || fail "Não montei o rótulo do lançamento."
ing_name="$(api "/api/diary?date=$TODAY" | jq_py "[ i['name'] for e in d['entries'] if e['_id'] == '$rid' for i in e['snapshot']['recipe']['ingredients'] ][0]")" || fail "Não montei o nome do ingrediente esperado."
ing_g="$(api "/api/diary?date=$TODAY" | jq_py "[ '%s g' % ('%g' % round(i['grams'] * e['grams'] / e['snapshot']['recipe']['totalWeightG'], 1)).replace('.', ',') for e in d['entries'] if e['_id'] == '$rid' for i in e['snapshot']['recipe']['ingredients'] ][0]")" || fail "Não montei a quantidade esperada."
ids_before="$(api "/api/diary?date=$TODAY" | jq_py "' '.join(sorted(e['_id'] for e in d['entries']))")"
scroll_to "Ver ingredientes de Arroz com feijao e2e"
tap "Ver ingredientes de Arroz com feijao e2e"
wait_for "$ing_name"
wait_for "$ing_g"
shot receita-expandida
tap "Recolher ingredientes de Arroz com feijao e2e"
wait_gone "$ing_g"
tap "$rlabel"
tap "Mais ações"
tap "Explodir em ingredientes"
wait_gone "Ver ingredientes de Arroz com feijao e2e"
novos="$(api "/api/diary?date=$TODAY" | jq_py "' '.join(e['_id'] for e in d['entries'] if e['_id'] not in '$ids_before'.split())")"
[ "$(echo $novos | wc -w)" = 2 ] || fail "Banco: o Explodir devia criar 2 lançamentos (arroz e feijão), veio '$novos'."
tipos="$(api "/api/diary?date=$TODAY" | jq_py "' '.join(sorted(e['type'] for e in d['entries'] if e['_id'] in '$novos'.split()))")"
[ "$tipos" = "food food" ] || fail "Banco: ingredientes esperados como alimentos, veio '$tipos'."
# Tira os lançamentos de teste para não mexer no total de hoje dos passos seguintes.
for xid in $novos; do
  curl -sf -X DELETE -H "Authorization: Bearer $E2E_TOKEN" "$API/api/diary/$xid" >/dev/null || fail "Não consegui apagar um lançamento de teste."
done

echo "-- 4.8 Receita lançada fica desatualizada: atualizar e criar uma receita nova a partir do lançamento"
api_patch() { curl -sf -X PATCH -H "Authorization: Bearer $E2E_TOKEN" -H "content-type: application/json" -d "$2" "$API$1"; }
api_delete() { curl -sf -X DELETE -H "Authorization: Bearer $E2E_TOKEN" "$API$1" >/dev/null; }
sid="$(api_post /api/recipes '{"name":"Sopa e2e","servings":1,"ingredients":[{"type":"food","refId":"taco:3","grams":100}]}' | jq_py "d['recipe']['_id']")" || fail "Não consegui criar a receita pela API."
eid="$(api_post /api/diary "{\"date\":\"$TODAY\",\"mealSlotId\":\"almoco\",\"type\":\"recipe\",\"refId\":\"$sid\",\"grams\":100,\"serving\":{\"name\":\"porção\",\"quantity\":1}}" | jq_py "d['entry']['_id']")" || fail "Não consegui lançar a receita pela API."
# Só o nome muda: o lançamento acompanha e não fica desatualizado.
api_patch "/api/recipes/$sid" '{"name":"Sopa leve e2e"}' >/dev/null || fail "Não consegui renomear a receita."
# Só a quantidade do mesmo alimento não muda a composição por 100 g (não desatualiza); somar o feijão muda.
api_patch "/api/recipes/$sid" '{"ingredients":[{"type":"food","refId":"taco:3","grams":100},{"type":"food","refId":"taco:561","grams":100}]}' >/dev/null || fail "Não consegui alterar a receita."
status_of() { api "/api/diary?date=$TODAY" | jq_py "' '.join('%s:%s:%s' % (e['snapshot']['name'], e.get('recipeStatus'), e['refId'] == '$sid') for e in d['entries'] if e['_id'] == '$eid')"; }
[ "$(status_of)" = "Sopa leve e2e:custom:True" ] || fail "Banco: esperado lançamento renomeado e personalizado, veio '$(status_of)'."
# Sai e volta para a aba: o Diário recarrega o dia.
tap "Meus itens"
tap "Diário"
scroll_to "Sopa leve e2e"
reveal "Sopa leve e2e"
tap "Sopa leve e2e"
wait_for "Os ingredientes ou os valores deste lançamento são diferentes da receita salva."
shot receita-desatualizada
tap "Atualizar lançamento com a receita"
wait_for "Hoje ▾"
[ "$(status_of)" = "Sopa leve e2e:None:True" ] || fail "Banco: esperado lançamento atualizado, veio '$(status_of)'."
grams="$(api "/api/diary?date=$TODAY" | jq_py "' '.join('%g' % i['grams'] for e in d['entries'] if e['_id'] == '$eid' for i in e['snapshot']['recipe']['ingredients'])")"
[ "$grams" = "100 100" ] || fail "Banco: composição atualizada esperada (100 g e 100 g), veio '$grams'."

api_patch "/api/recipes/$sid" '{"ingredients":[{"type":"food","refId":"taco:3","grams":300}]}' >/dev/null || fail "Não consegui alterar a receita."
tap "Meus itens"
tap "Diário"
scroll_to "Sopa leve e2e"
reveal "Sopa leve e2e"
tap "Sopa leve e2e"
wait_for "Os ingredientes ou os valores deste lançamento são diferentes da receita salva."
tap "Criar nova receita a partir deste lançamento"
wait_for "Nova receita"
shot rascunho-receita
tap "Salvar receita"
wait_for "Hoje ▾"
want="[${TODAY:8:2}/${TODAY:5:2}/${TODAY:0:4}] Sopa leve e2e"
saved="$(api "/api/recipes?q=sopa%20leve" | jq_py "' '.join('%s:%g' % (r['name'].replace(' ', '_'), r['ingredients'][0]['grams']) for r in d['recipes'] if r['_id'] != '$sid')")"
[ "$saved" = "${want// /_}:100" ] || fail "Banco: receita nova esperada '$want' com 100 g no primeiro ingrediente, veio '$saved'."
newid="$(api "/api/recipes?q=sopa%20leve" | jq_py "' '.join(r['_id'] for r in d['recipes'] if r['_id'] != '$sid')")"
linked="$(api "/api/diary?date=$TODAY" | jq_py "' '.join('%s:%s:%s' % (e['snapshot']['name'].replace(' ', '_'), e.get('recipeStatus'), e['refId'] == '$newid') for e in d['entries'] if e['_id'] == '$eid')")"
[ "$linked" = "${want// /_}:None:True" ] || fail "Banco: lançamento deveria apontar para a receita nova, veio '$linked'."
# Limpa: lançamento e as duas receitas.
api_delete "/api/diary/$eid" || fail "Não consegui apagar o lançamento de teste."
api_delete "/api/recipes/$newid" || fail "Não consegui apagar a versão salva."
api_delete "/api/recipes/$sid" || fail "Não consegui apagar a receita de teste."
tap "Meus itens"
tap "Diário"
wait_for "Hoje ▾"

echo "-- 4.8b Alimento meu lançado fica desatualizado: atualizar o lançamento"
fid="$(api_post /api/foods '{"name":"Iogurte e2e","per100g":{"kcal":60,"carbsTotal":5,"fiber":null,"fat":2,"protein":5},"servings":[]}' | jq_py "d['food']['_id']")" || fail "Não consegui criar o alimento pela API."
feid="$(api_post /api/diary "{\"date\":\"$TODAY\",\"mealSlotId\":\"almoco\",\"type\":\"food\",\"refId\":\"$fid\",\"grams\":100}" | jq_py "d['entry']['_id']")" || fail "Não consegui lançar o alimento pela API."
api_patch "/api/foods/$fid" '{"per100g":{"kcal":90,"carbsTotal":6,"fiber":null,"fat":4,"protein":6}}' >/dev/null || fail "Não consegui alterar o alimento."
fstatus() { api "/api/diary?date=$TODAY" | jq_py "' '.join('%s:%s:%g' % (e['snapshot']['name'], e.get('foodStatus'), e['snapshot']['per100g']['kcal']) for e in d['entries'] if e['_id'] == '$feid')"; }
[ "$(fstatus)" = "Iogurte e2e:outdated:60" ] || fail "Banco: esperado lançamento do alimento desatualizado, veio '$(fstatus)'."
tap "Meus itens"
tap "Diário"
scroll_to "Iogurte e2e · 100 g"
reveal "Iogurte e2e · 100 g"
tap "Iogurte e2e · 100 g"
wait_for "Este lançamento difere do alimento salvo"
shot alimento-desatualizado
tap "Atualizar lançamento com o alimento"
wait_for "Hoje ▾"
[ "$(fstatus)" = "Iogurte e2e:None:90" ] || fail "Banco: esperado lançamento atualizado (90 kcal), veio '$(fstatus)'."
api_delete "/api/diary/$feid" || fail "Não consegui apagar o lançamento de teste."
api_delete "/api/foods/$fid" || fail "Não consegui apagar o alimento de teste."
tap "Meus itens"
tap "Diário"
wait_for "Hoje ▾"

echo "-- 4.9 Composição ajustada: a quantidade segue o prato"
pid="$(api_post /api/recipes '{"name":"Marmita e2e","servings":1,"ingredients":[{"type":"food","refId":"taco:3","grams":100},{"type":"food","refId":"taco:561","grams":100}]}' | jq_py "d['recipe']['_id']")" || fail "Não consegui criar a receita pela API."
peid="$(api_post /api/diary "{\"date\":\"$TODAY\",\"mealSlotId\":\"almoco\",\"type\":\"recipe\",\"refId\":\"$pid\",\"grams\":200,\"serving\":{\"name\":\"porção\",\"quantity\":1}}" | jq_py "d['entry']['_id']")" || fail "Não consegui lançar a receita pela API."
tap "Meus itens"
tap "Diário"
scroll_to "Marmita e2e · 1 porção (200 g)"
reveal "Marmita e2e · 1 porção (200 g)"
tap "Marmita e2e · 1 porção (200 g)"
tap "Composição"
type_into "Gramas de Arroz, tipo 1, cozido" "50"
hide_keyboard
tap "Quantidade"
shot composicao-quantidade
scroll_to "Salvar"
tap "Salvar"
wait_for "Hoje ▾"
got="$(api "/api/diary?date=$TODAY" | jq_py "' '.join('%g:%s:%s' % (e['grams'], e.get('serving', {}).get('quantity'), ','.join('%g' % i['grams'] for i in e['snapshot']['recipe']['ingredients'])) for e in d['entries'] if e['_id'] == '$peid')")"
[ "$got" = "150:1:50,100" ] || fail "Banco: prato esperado com 150 g (1 porção, 50 + 100 g), veio '$got'."
scroll_to "Marmita e2e · 1 porção (150 g)"
api_delete "/api/diary/$peid" || fail "Não consegui apagar o lançamento de teste."
api_delete "/api/recipes/$pid" || fail "Não consegui apagar a receita de teste."
tap "Meus itens"
tap "Diário"
wait_for "Hoje ▾"

echo "-- 4.10 Alça da linha: arrasta um item para outra refeição (fora da seleção)"
aid="$(api "/api/diary?date=$TODAY" | jq_py "' '.join(e['_id'] for e in d['entries'] if e['snapshot']['name'] == 'Arroz, tipo 1, cozido')")"
[ -n "$aid" ] || fail "Banco: esperado o arroz de hoje."
# O arrasto por toque simulado às vezes não pega na primeira vez no emulador: tenta até 3 vezes.
got=""
echo "   refeição inicial do arroz: $(api "/api/diary?date=$TODAY" | jq_py "' '.join(e['mealSlotId'] for e in d['entries'] if e['_id'] == '$aid')"), hora do aparelho: $(adb shell date +%H:%M | tr -d '\r')"
for attempt in 1 2 3; do
  reveal "Arrastar Arroz, tipo 1, cozido"
  read -r hx hy < <(find_node "Arrastar Arroz, tipo 1, cozido") || fail "Alça de arrastar não apareceu na linha."
  # Na tela pequena do emulador a alça e o botão do Jantar nem sempre cabem juntos depois de rolar até a alça:
  # se o Jantar ficou fora da tela, rola um pouco para baixo (até 3 vezes) e confere que a alça continua visível.
  read -r W H < <(adb shell wm size | sed -E 's/.* ([0-9]+)x([0-9]+).*/\1 \2/' | tr -d '\r')
  for _ in 1 2 3; do
    find_node "Adicionar em Jantar" >/dev/null && break
    adb shell input swipe $((W / 2)) $((H * 6 / 10)) $((W / 2)) $((H * 4 / 10)) 300
    sleep 1
  done
  read -r hx hy < <(find_node "Arrastar Arroz, tipo 1, cozido") || fail "Alça de arrastar não apareceu na linha."
  read -r jx jy < <(find_node "Adicionar em Jantar") || fail "Refeição Jantar não apareceu."
  [ "$attempt" = 1 ] && shot arrastar
  echo "   tentativa $attempt: alça ($hx,$hy) -> Jantar ($jx,$jy), tela $(adb shell wm size | tr -d '\r' | tail -1)"
  drag_hold "$hx" "$hy" "$jx" "$jy"
  # O aviso some em poucos segundos; o que vale é o banco (espera até 8 s).
  for _ in $(seq 1 8); do
    got="$(api "/api/diary?date=$TODAY" | jq_py "' '.join(e['mealSlotId'] for e in d['entries'] if e['_id'] == '$aid')")"
    [ "$got" = "jantar" ] && break
    sleep 1
  done
  [ "$got" = "jantar" ] && break
  echo "   tentativa $attempt: o arroz ficou em '$got'"
  shot "arrastar-falhou-$attempt"
  sleep 2
done
[ "$got" = "jantar" ] || fail "Banco: o arroz deveria ter ido para o jantar, veio '$got'."
# Dentro da seleção não há alça de arrastar: vários itens se movem com Mover.
reveal "Arroz, tipo 1, cozido · 100 g"
long_press "Arroz, tipo 1, cozido · 100 g"
wait_for "1 selecionado"
if find_node "Arrastar Arroz, tipo 1, cozido" >/dev/null 2>&1; then fail "A alça de arrastar não deveria aparecer na seleção."; fi
tap "Cancelar"
wait_gone "1 selecionado"
# Devolve para o lanche (estado esperado pelos próximos passos).
api_patch "/api/diary/$aid" '{"mealSlotId":"lanche"}' >/dev/null || fail "Não consegui devolver o arroz."
tap "Meus itens"
tap "Diário"
wait_for "Hoje ▾"

echo "-- 4.11 Meus Alimentos: seleciona vários, agrupa em receita e exclui"
fa="$(api_post "/api/foods" '{"name":"Lote A e2e","per100g":{"kcal":100,"carbsTotal":10,"fiber":null,"fat":2,"protein":5}}' | jq_py "d['food']['_id']")"
fb="$(api_post "/api/foods" '{"name":"Lote B e2e","per100g":{"kcal":200,"carbsTotal":20,"fiber":null,"fat":4,"protein":10}}' | jq_py "d['food']['_id']")"
[ -n "$fa" ] && [ -n "$fb" ] || fail "Não consegui criar os alimentos de teste."
# Sai e volta para a aba recarregar a lista (ela continua na aba Minhas Receitas do passo 4.3).
tap "Diário"
wait_for "Hoje ▾"
tap "Meus itens"
nfoods="$(api "/api/foods" | jq_py "len(d['foods'])")"
tap "Meus Alimentos ($nfoods)"
type_into "Buscar nos meus itens" "Lote"
hide_keyboard
long_press "Lote A e2e"
wait_for "1 selecionado"
tap "Favoritar"
wait_for "Adicionado aos favoritos"
wait_gone "1 selecionado"
tap "Desfavoritar Lote A e2e"   # volta ao que era (o teste de favoritos conta as estrelas)
long_press "Lote A e2e"
wait_for "1 selecionado"
tap "Selecionar Lote B e2e"
wait_for "2 selecionados"
shot meus-alimentos-selecao
tap "Agrupar"
wait_for "Salvar receita"   # abre como rascunho: sem nome e com os 2 ingredientes já colocados
type_into "Nome da receita" "Lote%sjunto%se2e"
hide_keyboard
tap "Salvar receita"
wait_for "Lote junto e2e salva"
got="$(api "/api/recipes" | jq_py "' '.join('%s:%s' % (r['name'], ','.join('%g' % i['grams'] for i in r['ingredients'])) for r in d['recipes'] if r['name'] == 'Lote junto e2e')")"
[ "$got" = "Lote junto e2e:100,100" ] || fail "Banco: receita agrupada esperada com 2 ingredientes de 100 g, veio '$got'."
rid="$(api "/api/recipes" | jq_py "' '.join(r['_id'] for r in d['recipes'] if r['name'] == 'Lote junto e2e')")"
api_delete "/api/recipes/$rid" || fail "Não consegui apagar a receita de teste."
tap "Diário"
wait_for "Hoje ▾"
tap "Meus itens"
nfoods="$(api "/api/foods" | jq_py "len(d['foods'])")"
tap "Meus Alimentos ($nfoods)"
long_press "Lote A e2e"
wait_for "1 selecionado"
tap "Selecionar Lote B e2e"
wait_for "2 selecionados"
tap "Excluir"
wait_for "Excluir 2 alimentos?"
tap "Excluir"
wait_for "2 alimentos excluídos"
got="$(api "/api/foods?q=Lote%20e2e" | jq_py "len(d['foods'])")"
[ "$got" = "0" ] || fail "Banco: os 2 alimentos deveriam ter sido excluídos, restaram $got."
tap "Desfazer"
sleep 2
got="$(api "/api/foods?q=Lote%20e2e" | jq_py "len(d['foods'])")"
[ "$got" = "2" ] || fail "Banco: Desfazer deveria trazer os 2 alimentos de volta, vieram $got."
api_delete "/api/foods/$fa" || fail "Não consegui apagar o alimento A de teste."
api_delete "/api/foods/$fb" || fail "Não consegui apagar o alimento B de teste."
tap "Diário"
wait_for "Hoje ▾"
check_alive "seleção em Meus Alimentos"

echo "-- 4.12 Data de criação nos cards e filtros da busca (origem e período)"
TODAY_BR="$(date +%d/%m/%Y)"
tap "Meus itens"
nfoods="$(api "/api/foods" | jq_py "len(d['foods'])")"
tap "Meus Alimentos ($nfoods)"
# Limpa a busca "Lote e2e" que ficou do passo anterior.
tap "Buscar nos meus itens"
adb shell input keyevent KEYCODE_MOVE_END
for _ in $(seq 1 12); do adb shell input keyevent KEYCODE_DEL; done
hide_keyboard
wait_for "Criado em $TODAY_BR"   # o alimento próprio criado nos passos anteriores
tap "Diário"
wait_for "Hoje ▾"
scroll_to "Adicionar em Café da manhã"
tap "Adicionar em Café da manhã"
wait_for "Adicionar ao"
adb shell input text "arroz%stipo%s1"
wait_for "Arroz, tipo 1, cozido"
hide_keyboard
tap "Filtros"
wait_for "Data de criação"
tap "Open Food Facts"
tap "Aplicar filtros"
wait_gone "Arroz, tipo 1, cozido"   # a TACO não é do Open Food Facts
tap "Filtros, 1 ligados"
wait_for "Data de criação"
tap "TACO"
tap "Aplicar filtros"
wait_for "Arroz, tipo 1, cozido"
tap "Filtros, 1 ligados"
wait_for "Data de criação"
scroll_to "Limpar filtros"
tap "Limpar filtros"
tap "Voltar"
wait_for "Hoje ▾"
check_alive "filtros da busca"
