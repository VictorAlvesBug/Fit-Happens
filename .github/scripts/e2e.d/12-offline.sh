# Entrega 10a: leitura sem conexão e id criado no aparelho. Entrega 10b: alterações do Diário feitas sem conexão ficam na fila e vão quando a rede volta.
# A conexão é cortada tirando o `adb reverse` da porta da API (o app passa a receber erro de rede).
# shellcheck shell=bash

D10_ID="aaaaaaaa-1010-4a10-8a10-aaaaaaaaaaaa"
D10_NAME="Offline e2e"

echo "-- 10.1 Alimento criado com id do aparelho (reenviar não duplica)"
d10_post() {
  curl -sf -X POST -H "Authorization: Bearer $E2E_TOKEN" -H "Content-Type: application/json" \
    -d "{\"clientId\":\"$D10_ID\",\"name\":\"$D10_NAME\",\"per100g\":{\"kcal\":100,\"carbsTotal\":10,\"fiber\":1,\"fat\":2,\"protein\":5},\"servings\":[]}" \
    "$API/api/foods"
}
d10_post >/dev/null || fail "Criar alimento com clientId falhou."
d10_post >/dev/null || fail "Reenviar o alimento com o mesmo clientId falhou."
count="$(api "/api/foods" | python3 -c "import json,sys; d=json.load(sys.stdin); print(sum(1 for f in d['foods'] if f['name'] == '$D10_NAME'))")"
[ "$count" = "1" ] || fail "O alimento com clientId ficou duplicado ($count)."
got="$(api "/api/foods/$D10_ID" | python3 -c "import json,sys; print(json.load(sys.stdin)['food']['_id'])")"
[ "$got" = "$D10_ID" ] || fail "O id do aparelho não virou o id do alimento."

echo "-- 10.2 Meus itens abre sem conexão (cópia da última leitura)"
count_foods() { grep -o 'Meus Alimentos ([0-9]*)' "$OUT/tela.xml" | head -1; }
tap "Meus itens"
wait_for "Meus Alimentos" 30
sleep 3
find_node "Meus Alimentos" >/dev/null || true
ONLINE_COUNT="$(count_foods)"
echo "   online:  $ONLINE_COUNT"
tap "Diário"
adb reverse --remove tcp:3000
restart_app
wait_for "Café da manhã" 60
tap "Meus itens"
wait_for "Meus Alimentos" 30
sleep 3
find_node "Meus Alimentos" >/dev/null || true
OFFLINE_COUNT="$(count_foods)"
echo "   offline: $OFFLINE_COUNT"
shot sem-conexao-meus-itens
adb reverse tcp:3000 tcp:3000
restart_app
wait_for "Café da manhã" 60
[ -n "$OFFLINE_COUNT" ] || fail "Meus itens não abriu sem conexão."
[ "$OFFLINE_COUNT" = "$ONLINE_COUNT" ] || fail "A cópia sem conexão está desatualizada ($OFFLINE_COUNT, online $ONLINE_COUNT)."

echo "-- 10.3 Limpeza"
curl -sf -X DELETE -H "Authorization: Bearer $E2E_TOKEN" "$API/api/foods/$D10_ID" >/dev/null || fail "Excluir o alimento do teste falhou."

echo "-- 10.4 Excluir sem conexão: fica na fila e vai quando a rede volta"
D12_ID="bbbbbbbb-1212-4a12-8a12-bbbbbbbbbbbb"
D12_LABEL="Fila e2e · C 10 g · G 5 g · P 20 g"
d12_entries() { api "/api/diary?date=$TODAY" | python3 -c "import json,sys; print(sum(1 for e in json.load(sys.stdin)['entries'] if e['_id'] == '$D12_ID'))"; }
curl -sf -X POST -H "Authorization: Bearer $E2E_TOKEN" -H "Content-Type: application/json" \
  -d "{\"clientId\":\"$D12_ID\",\"date\":\"$TODAY\",\"mealSlotId\":\"cafe\",\"type\":\"quick\",\"name\":\"Fila e2e\",\"carbs\":10,\"fat\":5,\"protein\":20}" \
  "$API/api/diary" >/dev/null || fail "Criar o lançamento da fila falhou."
restart_app
wait_for "Café da manhã" 60
reveal "$D12_LABEL"
wait_for "$D12_LABEL" 30
adb reverse --remove tcp:3000
long_press "$D12_LABEL"
wait_for "1 selecionado"
tap "Excluir"
wait_for "Excluir 1 item?"
tap "Excluir"
wait_gone "$D12_LABEL"
wait_for "1 alteração aguardando conexão" 30
shot fila-sem-conexao
[ "$(d12_entries)" = "1" ] || fail "O lançamento já saiu do banco sem a rede (era para esperar na fila)."
adb reverse tcp:3000 tcp:3000
if find_node "Enviar agora" >/dev/null; then tap "Enviar agora"; fi
for ((i = 0; i < 30; i++)); do find_node "aguardando conexão" >/dev/null || break; sleep 2; done
find_node "aguardando conexão" >/dev/null && fail "A fila não foi enviada depois que a rede voltou."
[ "$(d12_entries)" = "0" ] || fail "A exclusão guardada na fila não chegou ao banco."
