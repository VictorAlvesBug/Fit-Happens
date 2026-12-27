# Entrega 3: abas da busca, busca sem resultado, adição rápida (lançar, editar,
# excluir), lançar em outro dia pelo seletor do topo e abrir/fechar a câmera.
# Começa e termina no Diário de hoje. Confere valores pela API, não pelo total do dia.

TOMORROW="$(python3 -c "import datetime; print(datetime.date.fromisoformat('$TODAY') + datetime.timedelta(days=1))")"

# Lançamentos de adição rápida num dia: "refeição:kcal:nome" separados por espaço.
quick_entries() {
  api "/api/diary?date=$1" | python3 -c "
import json, sys
es = [e for e in json.load(sys.stdin)['entries'] if e.get('type') == 'quick']
print(' '.join('%s:%g:%s' % (e['mealSlotId'], e['snapshot']['per100g']['kcal'], e['snapshot']['name'].replace(' ', '_')) for e in es))"
}

echo "-- abas da busca"
diary_top
scroll_to "Adicionar em Café da manhã"
tap "Adicionar em Café da manhã"
wait_for "Adicionar ao"
hide_keyboard
wait_for "Arroz, tipo 1, cozido"   # recentes: o arroz lançado no teste principal
wait_for "Nativo"
tap "Meus Alimentos"
wait_for "Você ainda não tem alimentos próprios. Toque em Novo alimento."
tap "Minhas Receitas"
wait_for "Você ainda não tem receitas. Crie uma em Meus itens."
shot busca-receitas
tap "Tudo"
wait_for "Arroz, tipo 1, cozido"

echo "-- busca sem resultado e sugestão com menos palavras"
tap "Buscar alimento"
adb shell input text "arroz%sxyzw"
wait_for 'Nada encontrado para "arroz xyzw"' 30
wait_for "Com menos palavras"
hide_keyboard
shot busca-vazia
tap "Buscar só arroz"
wait_for "Arroz, tipo 1, cozido" 30
tap "Limpar busca"
tap "Buscar alimento"
adb shell input text "arroz%sxyzw"
wait_for 'Nada encontrado para "arroz xyzw"' 30
hide_keyboard
scroll_to "Fotografar a tabela nutricional"

echo "-- adição rápida (kcal calculada pelos macros)"
tap "Só os macros, sem cadastrar nada"
wait_for "Calorias"
type_into "Descrição" "Bolo%sda%sfesta"
type_into "Carboidratos em gramas" "10"
hide_keyboard   # com o teclado aberto o painel é curto e a próxima linha fica atrás dele
type_into "Gorduras em gramas" "5"
hide_keyboard
type_into "Proteínas em gramas" "20"
hide_keyboard
wait_for "165 kcal"   # 4×10 + 9×5 + 4×20
shot adicao-rapida
scroll_to "Adicionar"
tap "Adicionar"
wait_for "Bolo da festa · C 10 g · G 5 g · P 20 g"
q="$(quick_entries "$TODAY")"
[ "$q" = "cafe:165:Bolo_da_festa" ] || fail "Banco: adição rápida esperada cafe:165:Bolo_da_festa, veio '$q'."

echo "-- edita os macros da adição rápida no painel do item"
tap "Bolo da festa · C 10 g · G 5 g · P 20 g"
wait_for "Proteínas em gramas"
type_into "Proteínas em gramas" "25"
hide_keyboard
wait_for "185 kcal"
shot editar-rapida
scroll_to "Salvar"
tap "Salvar"
wait_for "Bolo da festa · C 10 g · G 5 g · P 25 g"
q="$(quick_entries "$TODAY")"
[ "$q" = "cafe:185:Bolo_da_festa" ] || fail "Banco: esperado cafe:185:Bolo_da_festa, veio '$q'."

echo "-- exclui a adição rápida pela lixeira da linha (pede confirmação)"
tap "Excluir Bolo da festa"
wait_for "Excluir 1 item?"
shot lixeira-diario
tap "Excluir"
wait_gone "Bolo da festa · C 10 g · G 5 g · P 25 g"
q="$(quick_entries "$TODAY")"
[ -z "$q" ] || fail "Banco: adição rápida deveria ter sido excluída, veio '$q'."

echo "-- lança no jantar de amanhã pelo seletor do topo da busca"
diary_top
scroll_to "Adicionar em Café da manhã"
tap "Adicionar em Café da manhã"
wait_for "Adicionar ao"
hide_keyboard
tap "Café da manhã ▾"
tap "Jantar"
wait_for "Jantar ▾"
tap "Hoje ▾"
tap "Amanhã"
tap "Usar este dia"
wait_for "Amanhã ▾"
shot busca-amanha
tap "Buscar alimento"
adb shell input text "arroz%stipo%s1"
# Estrelinha de favoritos: marca, confere no banco e desmarca.
tap "Favoritar Arroz, tipo 1, cozido"
wait_for "Desfavoritar Arroz, tipo 1, cozido"
sleep 2
fav="$(api /api/me | python3 -c "import json,sys; print(','.join(json.load(sys.stdin)['user']['settings'].get('favorites', [])))")"
[ "$fav" = "taco:3" ] || fail "Banco: favorito esperado taco:3, veio '$fav'."
tap "Desfavoritar Arroz, tipo 1, cozido"
wait_for "Favoritar Arroz, tipo 1, cozido"
tap "Arroz, tipo 1, cozido" 30
wait_for "Campo de quantidade"
type_qty "50"
hide_keyboard
wait_for "64 kcal"
tap "Adicionar"
tap "Voltar"   # a busca continua aberta depois de lançar
wait_for "Hoje ▾"
got="$(api "/api/diary?date=$TOMORROW" | python3 -c "import json,sys; print(' '.join(e['mealSlotId']+':'+str(e['grams']) for e in json.load(sys.stdin)['entries']))")"
[ "$got" = "jantar:50" ] || fail "Banco: amanhã esperado jantar:50, veio '$got'."
n="$(count_entries)"
[ "$n" = "1" ] || fail "Banco: hoje deveria continuar com 1 lançamento, veio $n."

echo "-- confere amanhã no Diário, apaga e volta para hoje"
tap "Próximo dia"
wait_for "Amanhã ▾"
reveal "64 kcal"
wait_for "64 kcal"
scroll_to "Arroz, tipo 1, cozido · 50 g"
shot diario-amanha
tap "Arroz, tipo 1, cozido · 50 g"
tap "Mais ações"
tap "Excluir"
wait_for "Excluir 1 item?"
tap "Excluir"
wait_gone "Arroz, tipo 1, cozido · 50 g"
diary_top
tap "Dia anterior"
wait_for "Hoje ▾"

echo "-- câmera: abre e fecha"
adb shell pm grant "$PKG" android.permission.CAMERA >/dev/null 2>&1 || true
diary_top
scroll_to "Adicionar em Café da manhã"
tap "Adicionar em Café da manhã"
wait_for "Adicionar ao"
hide_keyboard
tap "Escanear código de barras"
wait_for "Aponte para o código de barras" 30
shot camera
tap "Fechar"
wait_for "Adicionar ao"
tap "Voltar"
reveal "Café da manhã"
wait_for "Café da manhã"
wait_for "Hoje ▾"
