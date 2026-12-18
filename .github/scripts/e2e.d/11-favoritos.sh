# Entrega 16: estrelinha de favorito em Meus itens e na tela de edição do alimento.
# shellcheck shell=bash

F11="Granola da casa E2E"

echo "-- 11.1 Favoritar e desfavoritar em Meus itens"
tap "Meus itens"
wait_for "$F11" 30
tap "Favoritar $F11"
wait_for "Desfavoritar $F11" 20
shot favorito-meus-itens

echo "-- 11.2 A estrela aparece na tela do alimento e desfavorita de lá"
tap "$F11"
wait_for "Desfavoritar $F11" 20
tap "Desfavoritar $F11"
wait_for "Favoritar $F11" 20
shot favorito-tela-alimento
adb shell input keyevent KEYCODE_BACK
wait_for "Meus itens" 20
