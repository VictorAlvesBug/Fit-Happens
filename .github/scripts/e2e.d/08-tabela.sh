# Entrega 8: leitura da tabela nutricional pela câmera.
# A API local usa LABEL_READER=fake (valores fixos de uma granola: porção de 40 g,
# "½ xícara", 176 kcal), e o APK de teste tem "Usar foto de teste" no lugar de
# fotografar (a câmera do emulador não mostra uma tabela de verdade).
# Começa e termina no Diário de hoje; apaga o lançamento que fez.

T8_CODE="9900000081238"   # código que não existe no Open Food Facts

echo "-- tabela: código não encontrado, fotografa a tabela e confere"
adb shell pm grant "$PKG" android.permission.CAMERA >/dev/null 2>&1 || true
scroll_to "Adicionar em Lanche"
tap "Adicionar em Lanche"
wait_for "Adicionar ao"
hide_keyboard
tap "Escanear código de barras"
wait_for "Aponte para o código de barras" 30
tap "Digitar o código"
wait_for "Código de barras"
adb shell input text "$T8_CODE"
sleep 1
hide_keyboard
tap "Buscar"
wait_for "Produto não encontrado" 40
shot tabela-nao-encontrado
tap "Fotografar a tabela"
wait_for "O código $T8_CODE fica ligado ao alimento"
wait_for "Escolher da galeria"
shot tabela-camera
tap "Usar foto de teste"
wait_for "Confira os valores lidos" 40
wait_for "$T8_CODE será ligado"
wait_for "Granola tradicional"
wait_for "½ xícara"
wait_for "Lido da foto. Campos em amarelo ficaram incertos: confira antes de salvar."
shot tabela-conferir
type_into "Nome do alimento" "Granola%sE2E%sTabela"
type_into "Quanto vai consumir agora" "60"
hide_keyboard
tap "Salvar e adicionar ao diário"
reveal "Café da manhã"
wait_for "Café da manhã" 30
wait_for "Hoje ▾"
shot tabela-lancado

echo "-- tabela: confere o alimento, o lançamento e o código ligado (API)"
T8_FOOD="$(api "/api/foods?q=Granola%20E2E" | python3 -c "
import json, sys
foods = [f for f in json.load(sys.stdin)['foods'] if f['name'] == 'Granola E2E Tabela']
assert len(foods) == 1, foods
f = foods[0]
assert f.get('barcode') == '$T8_CODE', f.get('barcode')
assert f['servings'] == [{'name': '½ xícara', 'grams': 40}], f['servings']
assert f.get('defaultServing') == '½ xícara', f.get('defaultServing')
assert round(f['per100g']['kcal']) == 440, f['per100g']
assert round(f['per100g']['carbsTotal'], 1) == 67.5, f['per100g']
assert round(f['per100g']['sodiumMg'], 1) == 112.5, f['per100g']
print(f['_id'])
")" || fail "Alimento pela tabela não ficou como esperado."
T8_ENTRY="$(entries_json | python3 -c "
import json, sys
es = [e for e in json.load(sys.stdin)['entries'] if e.get('refId') == '$T8_FOOD']
assert len(es) == 1, es
e = es[0]
assert e['mealSlotId'] == 'lanche' and e['grams'] == 60, e
assert e.get('serving') == {'name': '½ xícara', 'quantity': 1.5}, e.get('serving')
print(e['_id'])
")" || fail "Lançamento pela tabela não ficou como esperado."
found="$(api "/api/foods/barcode/$T8_CODE" | python3 -c "import json,sys; print(json.load(sys.stdin)['food']['_id'])")"
[ "$found" = "$T8_FOOD" ] || fail "O código $T8_CODE não achou o alimento criado (veio '$found')."

echo "-- tabela: o mesmo código agora abre direto a quantidade"
scroll_to "Adicionar em Café da manhã"
tap "Adicionar em Café da manhã"
wait_for "Adicionar ao"
hide_keyboard
tap "Escanear código de barras"
wait_for "Aponte para o código de barras" 30
tap "Digitar o código"
wait_for "Código de barras"
adb shell input text "$T8_CODE"
sleep 1
hide_keyboard
tap "Buscar"
wait_for "Granola E2E Tabela" 30
wait_for "½ xícara (40 g)"
shot tabela-quantidade
hide_keyboard   # o campo de quantidade abre focado: o primeiro BACK só fecha o teclado
adb shell input keyevent KEYCODE_BACK
sleep 1
find_node "Adicionar ao" >/dev/null && { hide_keyboard; tap "Voltar"; }
wait_for "Café da manhã"
wait_for "Hoje ▾"

echo "-- tabela: apaga o lançamento (o alimento fica em Meus itens, com nome único)"
scroll_to "Granola E2E Tabela · 1,5 ½ xícara (60 g)"
reveal "Granola E2E Tabela · 1,5 ½ xícara (60 g)"
tap "Granola E2E Tabela · 1,5 ½ xícara (60 g)"
tap "Mais ações"
tap "Excluir"
wait_for "Excluir 1 item?"
tap "Excluir"
wait_gone "Granola E2E Tabela · 1,5 ½ xícara (60 g)"
wait_gone "Desfazer"
sleep 2
left="$(entries_json | python3 -c "import json,sys; print(sum(e.get('refId') == '$T8_FOOD' for e in json.load(sys.stdin)['entries']))")"
[ "$left" = "0" ] || fail "Banco: o lançamento da tabela continuou no diário."
adb shell input swipe $((SCREEN_W / 2)) $((SCREEN_H * 3 / 10)) $((SCREEN_W / 2)) $((SCREEN_H * 8 / 10)) 300
adb shell input swipe $((SCREEN_W / 2)) $((SCREEN_H * 3 / 10)) $((SCREEN_W / 2)) $((SCREEN_H * 8 / 10)) 300
wait_for "Hoje ▾"
