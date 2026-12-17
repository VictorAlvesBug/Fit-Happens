# Entrega 12b: alternar entre "restantes/excedidos" e "consumido / meta" nos resumos.
# shellcheck shell=bash

echo "-- 10.1 Alternar a visão dos macros no Diário"
tap "Diário"
wait_for "Café da manhã" 30
wait_for "restantes" 20 2>/dev/null || wait_for "excedidos" 20
tap "Mostrar consumido sobre a meta"
wait_for "consumidos" 20 2>/dev/null || wait_for "excedidos" 20
shot visao-porcao
tap "Mostrar o que resta da meta"
wait_for "restantes" 20 2>/dev/null || wait_for "excedidos" 20
