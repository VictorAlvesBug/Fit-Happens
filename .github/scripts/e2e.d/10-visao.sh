# Entrega 12b: alternar entre "restantes/excedidos" e "consumido / meta" nos resumos.
# O botão troca de nome ao mudar a visão, então o teste confere o nome (não depende dos números do dia).
# shellcheck shell=bash

echo "-- 10.1 Alternar a visão dos macros no Diário"
tap "Diário"
reveal "Café da manhã"
wait_for "Café da manhã" 30
wait_for "Mostrar consumido sobre a meta" 20
tap "Mostrar consumido sobre a meta"
wait_for "Mostrar o que resta da meta" 20
# As refeições têm a própria visão: continuam em "restantes" (o botão delas ainda oferece o consumido).
find_node "Mostrar consumido sobre a meta" >/dev/null || fail "O botão das refeições mudou junto com o do resumo (deveriam ser independentes)."
shot visao-porcao
tap "Mostrar o que resta da meta"
wait_for "Mostrar consumido sobre a meta" 20
