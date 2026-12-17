# Entrega 10a: leitura sem conexão e id criado no aparelho.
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
tap "Meus itens"
wait_for "$D10_NAME"
tap "Diário"
adb reverse --remove tcp:3000
restart_app
wait_for "Café da manhã" 60
tap "Meus itens"
wait_for "Buscar nos meus alimentos" 30
# Filtra pelo nome para o item não ficar abaixo da dobra da lista; o título da aba mostra quantos alimentos a cópia tem.
type_into "Buscar nos meus alimentos" "Offline"
wait_for "$D10_NAME" 30
shot sem-conexao-meus-itens
adb reverse tcp:3000 tcp:3000
restart_app
wait_for "Café da manhã" 60

echo "-- 10.3 Limpeza"
curl -sf -X DELETE -H "Authorization: Bearer $E2E_TOKEN" "$API/api/foods/$D10_ID" >/dev/null || fail "Excluir o alimento do teste falhou."
