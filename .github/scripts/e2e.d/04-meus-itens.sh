# Entrega 4: Meus itens (alimentos e receitas), receita no Diário e "Agrupar como receita".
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
tap "+ Novo"
wait_for "Novo alimento"
type_into "Nome do alimento" "Pasta%sde%samendoim%se2e"
type_into "Gramas da porção de referência" "30"
type_into "Calorias da porção" "188"
type_into "Carboidratos da porção" "6"
type_into "Gorduras da porção" "16"
type_into "Proteínas da porção" "8"
hide_keyboard
tap "Normalizar para 100 g"
wait_for "626,7"   # 188 kcal em 30 g = 626,7 kcal em 100 g
wait_for "26,7"
shot alimento-normalizado
tap "Salvar alimento"
wait_for "Pasta de amendoim e2e"
shot meus-alimentos
got="$(api "/api/foods?q=amendoim%20e2e" | jq_py "' '.join('%s:%.1f:%.1f' % (f['name'], f['per100g']['kcal'], f['per100g']['protein']) for f in d['foods'])")"
[ "$got" = "Pasta de amendoim e2e:626.7:26.7" ] || fail "Banco: alimento esperado 626,7 kcal e 26,7 g de proteína por 100 g, veio '$got'."
check_alive "alimento próprio"

echo "-- 4.2 Criar cópia de um alimento da TACO (pelo ⋯ do item no Diário)"
tap "Diário"
wait_for "Hoje ▾"
tap "Arroz, tipo 1, cozido · 100 g"
tap "Mais ações"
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
tap "Adicionar ingrediente"
wait_for "Buscar ingrediente"
adb shell input text "arroz%stipo%s1"
tap "Arroz, tipo 1, cozido" 30
type_into "Campo de quantidade" "200"
hide_keyboard
tap "Incluir na receita"
wait_for "Arroz, tipo 1, cozido · 200 g"
tap "Adicionar ingrediente"
wait_for "Buscar ingrediente"
adb shell input text "feijao%scarioca%scozido"
tap "Feijão, carioca, cozido" 30
type_into "Campo de quantidade" "100"
hide_keyboard
tap "Incluir na receita"
wait_for "Feijão, carioca, cozido · 100 g"
scroll_to "Peso da receita inteira pronta"
type_into "Porções que a receita rende" "2"
type_into "Peso da receita inteira pronta" "400"
hide_keyboard
scroll_to "1 porção = 200 g"
shot receita
tap "Salvar receita"
wait_for "Arroz com feijao e2e"
wait_for "Rende 2 · 1 porção = 200 g"
shot minhas-receitas
got="$(api "/api/recipes?q=feijao%20e2e" | jq_py "' '.join('%s:%g:%g:%d:%.0f' % (r['name'], r['totalWeightG'], r['servingGrams'], len(r['ingredients']), r['per100g']['kcal']) for r in d['recipes'])")"
[ "$got" = "Arroz com feijao e2e:400:200:2:83" ] || fail "Banco: receita esperada (400 g, porção 200 g, 83 kcal/100 g), veio '$got'."

echo "-- 4.4 Lança a receita no Diário de depois de amanhã"
tap "Arroz com feijao e2e"
scroll_to "Lançar no Diário"
tap "Lançar no Diário"
wait_for "Escolher dia do lançamento"
tap "Almoço"
tap "Escolher dia do lançamento"
pick_d2
tap "Lançar"
wait_gone "Escolher dia do lançamento"
got="$(api "/api/diary?date=$D2" | jq_py "' '.join('%s:%s:%s:%g' % (e['type'], e['mealSlotId'], e['snapshot']['name'], e['grams']) for e in d['entries'])")"
[ "$got" = "recipe:almoco:Arroz com feijao e2e:200" ] || fail "Banco: receita lançada esperada em $D2, veio '$got'."
adb shell input keyevent KEYCODE_BACK
wait_for "Minhas Receitas"

echo "-- 4.5 Agrupa 2 itens do Diário como receita"
api_post /api/diary "{\"date\":\"$D2\",\"mealSlotId\":\"almoco\",\"refId\":\"taco:3\",\"grams\":50}" >/dev/null || fail "Não consegui lançar pela API."
tap "Diário"
tap "Escolher dia"
pick_d2
tap "Ir para o dia"
wait_for "$D2_BR ▾"
long_press "Arroz com feijao e2e · 1 porção (200 g)"
wait_for "1 selecionado"
tap "Todos"
wait_for "2 selecionados"
tap "Agrupar"
wait_for "Agrupar como receita"
shot agrupar
type_into "Nome da receita agrupada" "Prato%se2e"
hide_keyboard
tap "Criar receita"
wait_for "Prato e2e · 1 porção (250 g)"
shot agrupado
got="$(api "/api/diary?date=$D2" | jq_py "' '.join('%s:%s:%g' % (e['type'], e['snapshot']['name'], e['grams']) for e in d['entries'])")"
[ "$got" = "recipe:Prato e2e:250" ] || fail "Banco: esperado 1 lançamento da receita agrupada, veio '$got'."
got="$(api "/api/recipes?q=prato%20e2e" | jq_py "' '.join('%s:%s:%s' % (r['name'], r.get('fromDiary'), ','.join(i['type'] for i in r['ingredients'])) for r in d['recipes'])")"
[ "$got" = "Prato e2e:True:recipe,food" ] || fail "Banco: receita agrupada esperada com a receita e o arroz, veio '$got'."

echo "-- 4.6 Volta para Hoje"
tap "Escolher dia"
tap "Hoje"
tap "Ir para o dia"
wait_for "Hoje ▾"

echo "-- 4.7 A receita aparece na busca do Diário e lança por lá"
tap "Adicionar em Café da manhã"
wait_for "Adicionar ao"
hide_keyboard
tap "Minhas Receitas"
tap "Arroz com feijao e2e"
wait_for "Adicionar"
shot receita-na-busca
hide_keyboard
tap "Adicionar"
wait_for "Hoje ▾"
rid="$(api "/api/diary?date=$TODAY" | jq_py "' '.join(e['_id'] for e in d['entries'] if e['type'] == 'recipe' and e['snapshot']['name'] == 'Arroz com feijao e2e')")"
[ -n "$rid" ] || fail "Banco: a receita lançada pela busca não apareceu hoje."
# Tira o lançamento para não mexer no total de hoje dos passos seguintes.
curl -sf -X DELETE -H "Authorization: Bearer $E2E_TOKEN" "$API/api/diary/$rid" >/dev/null || fail "Não consegui apagar o lançamento de teste."
