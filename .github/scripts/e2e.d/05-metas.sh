# Entrega 5: primeiro acesso, Metas do dia, metas por refeição e Refeições.
# Carregado com `source` pelo e2e-android.sh (usa tap, wait_for, api, fail...).
# Ao terminar, devolve as metas padrão (2.000 kcal, 250/65/100 g, sem metas por
# refeição, refeições originais) e reabre o app para ele ler o estado restaurado.

settings_patch() {
  curl -sf -X PATCH -H "Authorization: Bearer $E2E_TOKEN" -H "Content-Type: application/json" \
    -d "$1" "$API/api/me/settings" >/dev/null || fail "PATCH /api/me/settings falhou: $1"
}
# Avalia uma expressão Python sobre as configurações (variável s).
setting() { api /api/me | python3 -c "import json,sys; s=json.load(sys.stdin)['user']['settings']; print(eval(sys.argv[1]))" "$1"; }
restart_app() {
  adb shell am force-stop "$PKG"
  sleep 1
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
}
# Rola o conteúdo para cima (mostra o fim de telas curtas, acima da barra de baixo).
swipe_up() {
  adb shell input swipe $((SCREEN_W / 2)) $((SCREEN_H * 7 / 10)) $((SCREEN_W / 2)) $((SCREEN_H * 3 / 10)) 300
  sleep 1
}
# Como tap, mas no ÚLTIMO elemento com o texto: telas da pilha que ficam por baixo
# continuam na árvore do uiautomator, e a de cima vem depois delas.
tap_last() {
  local pos pick="${2:-last}"
  wait_for "$1"
  pos="$(python3 - "$OUT/tela.xml" "$1" "$SCREEN_W" "$pick" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
label, width, last, best_y = sys.argv[2].casefold(), int(sys.argv[3]), None, -1
lowest = sys.argv[4] == "lowest"
for node in ET.parse(sys.argv[1]).iter("node"):
    if label in (node.get("text", "").casefold(), node.get("content-desc", "").casefold()):
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds", "")))
        # Ignora o que está cortado pela borda da área rolável (menos de 20 px à mostra).
        if 0 < (x1 + x2) // 2 < width and x2 > x1 and y2 - y1 >= 20 and (not lowest or y1 > best_y):
            best_y = y1
            last = f"{(x1 + x2) // 2} {(y1 + y2) // 2}"
            print("  achado:", node.get("class"), node.get("bounds"), file=sys.stderr)
print(last or "")
PY
)"
  [ -n "$pos" ] || fail "Não achei \"$1\"."
  echo "  toque em \"$1\": $pos"
  adb shell input tap $pos
  sleep 1
}
DEFAULT_SLOTS='[{"id":"cafe","name":"Café da manhã","order":0},{"id":"almoco","name":"Almoço","order":1},{"id":"lanche","name":"Lanche","order":2},{"id":"jantar","name":"Jantar","order":3}]'
DEFAULT_GOALS='{"daily":{"kcal":2000,"carbs":250,"fat":65,"protein":100}}'

echo "-- 5.1 Primeiro acesso: usuário sem onboarding vê a tela e usa a meta sugerida"
settings_patch "{\"onboardingDone\":false,\"goals\":$DEFAULT_GOALS,\"mealSlots\":$DEFAULT_SLOTS}"
restart_app
wait_for "Vamos montar sua meta" 60
shot onboarding
tap "Perder gordura"
tap "Masculino"
# Um campo por vez, com o teclado fechado entre eles (o teclado aberto desloca a tela).
type_into "Idade em anos" "30"
hide_keyboard
type_into "Altura em cm" "180"
hide_keyboard
type_into "Peso atual em kg" "80"
hide_keyboard
# Mifflin-St Jeor: 1780 × 1,55 (moderado) × 0,8 = 2207 → 2.210 kcal; P 176 g (2,2 g/kg); G 61 g (25%); C 239 g
scroll_to "2.210 kcal por dia"
wait_for "176 g"
shot onboarding-sugestao
tap "Usar esta meta"
wait_for "Hoje ▾" 30
sleep 2
[ "$(setting "s['onboardingDone']")" = "True" ] || fail "Banco: onboarding deveria estar concluído."
[ "$(setting "[s['goals']['daily'][k] for k in ('kcal','carbs','fat','protein')]")" = "[2210, 239, 61, 176]" ] ||
  fail "Banco: meta sugerida errada: $(setting "s['goals']['daily']")."
[ "$(setting "s['profile']['weightKg'], s['profile']['goal']")" = "(80, 'lose')" ] || fail "Banco: perfil errado: $(setting "s.get('profile')")."
check_alive "onboarding"

echo "-- 5.2 Primeiro acesso: \"Prefiro definir os números\" abre as Metas"
settings_patch '{"onboardingDone":false}'
restart_app
wait_for "Vamos montar sua meta" 60
tap "Prefiro definir os números"
wait_for "Salvar metas" 30
wait_for "Igual todo dia"
[ "$(setting "s['onboardingDone']")" = "True" ] || fail "Banco: onboarding deveria estar concluído."
adb shell input keyevent KEYCODE_BACK
wait_for "Hoje ▾"
check_alive "onboarding 2"

echo "-- 5.3 Metas por Ajustes: muda as kcal (mantém as porcentagens) e +1 g de carboidratos"
read -r K0 C0 F0 P0 < <(setting "' '.join(str(s['goals']['daily'][k]) for k in ('kcal','carbs','fat','protein'))")
EXPECTED_C="$(python3 -c "print(round($C0 * 2400 / $K0 + 1))")"
EXPECTED_F="$(python3 -c "print(round($F0 * 2400 / $K0 - 4 / 9))")"
tap "Ajustes"
tap "Metas do dia"
wait_for "Salvar metas"
type_into "Calorias do dia" "2400"
hide_keyboard
tap "Mais 1 g de carboidratos"
shot metas
tap "Salvar metas"
wait_for "Tema"
sleep 2
got="$(setting "[s['goals']['daily'][k] for k in ('kcal','carbs','fat')]")"
[ "$got" = "[2400, $EXPECTED_C, $EXPECTED_F]" ] || fail "Banco: esperado [2400, $EXPECTED_C, $EXPECTED_F], veio $got."
wait_for "2.400 kcal"

echo "-- 5.4 Liga metas por refeição e confere \"faltam\" no Diário"
tap "Metas do dia"
wait_for "Salvar metas"
sleep 2   # espera a animação de abertura da tela
swipe_up  # em telas baixas o interruptor fica abaixo da dobra
tap_last "Metas por refeição"
scroll_to "Dividir entre as 4 refeições"
tap "Salvar metas"
wait_for "Tema"
sleep 2
[ "$(setting "sum(m['goals']['kcal'] for m in s['mealSlots'])")" = "2400" ] || fail "Banco: soma das refeições deveria ser 2400: $(setting "s['mealSlots']")."
# Saldo do Lanche hoje, calculado como o app (meta − consumido, 1 casa, exibido sem casas).
read -r LANCHE_HEADER LANCHE_CHIP < <(
  api "/api/diary?date=$TODAY" | python3 -c "
import json, sys
from decimal import Decimal, ROUND_HALF_UP
entries = [e for e in json.load(sys.stdin)['entries'] if e['mealSlotId'] == 'lanche']
goals = json.loads(sys.argv[1])
g = next(m for m in goals if m['id'] == 'lanche')['goals']
kcal = sum(e['snapshot']['per100g']['kcal'] * e['grams'] / 100 for e in entries)
carbs = sum(e['snapshot']['per100g']['carbsTotal'] * e['grams'] / 100 for e in entries)
r = lambda x, d=0: Decimal(str(x)).quantize(Decimal(1) if d == 0 else Decimal('0.1'), ROUND_HALF_UP)
fmt = lambda x: f'{int(r(x)):,}'.replace(',', '.')
left = r(g['carbs'] - carbs, 1)
word = 'faltam' if left >= 0 else 'passou'
print(f\"{fmt(kcal)}%/%{fmt(g['kcal'])}%kcal C%{word}%{fmt(abs(left))}%g\")
" "$(api /api/me | python3 -c "import json,sys; print(json.dumps(json.load(sys.stdin)['user']['settings']['mealSlots']))")"
)
tap_last "Diário" lowest   # a aba, no pé da tela (Ajustes também tem a seção "Diário")
wait_for "Hoje ▾"
scroll_to "${LANCHE_CHIP//%/ }"
wait_for "${LANCHE_HEADER//%/ }"
shot diario-metas-refeicao
adb shell input swipe $((SCREEN_W / 2)) $((SCREEN_H * 3 / 10)) $((SCREEN_W / 2)) $((SCREEN_H * 8 / 10)) 300
sleep 1

echo "-- 5.5 Tocar no resumo do Diário abre as Metas"
find_node "Café da manhã" >/dev/null || fail "Diário não está na tela."
# Texto do resumo ("X / 2.400 kcal"), na tela que find_node acabou de ler.
kcal_text="$(python3 - "$OUT/tela.xml" "$SCREEN_W" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
for node in ET.parse(sys.argv[1]).iter("node"):
    text = node.get("text", "")
    x1, _, x2, _ = map(int, re.findall(r"\d+", node.get("bounds", "0,0,0,0")))
    if text.endswith("/ 2.400 kcal") and 0 < (x1 + x2) // 2 < int(sys.argv[2]):
        print(text)
        break
PY
)"
[ -n "$kcal_text" ] || fail "Resumo com a meta de 2.400 kcal não apareceu."
tap "$kcal_text"
wait_for "Salvar metas"
adb shell input keyevent KEYCODE_BACK
wait_for "Hoje ▾"

echo "-- 5.6 Renomeia uma refeição e desfaz"
tap "Ajustes"
tap "Refeições e metas por refeição"
wait_for "Soma das refeições"
sleep 2
tap_last "Lanche"
scroll_to "Nome da refeição"
swipe_up
type_into "Nome da refeição" "Merenda"
hide_keyboard
shot renomear
tap "Salvar"
wait_for "Tema"
[ "$(setting "next(m['name'] for m in s['mealSlots'] if m['id']=='lanche')")" = "Merenda" ] || fail "Banco: Lanche deveria se chamar Merenda."
tap "Desfazer" 8
sleep 2
[ "$(setting "next(m['name'] for m in s['mealSlots'] if m['id']=='lanche')")" = "Lanche" ] || fail "Banco: desfazer deveria voltar para Lanche."
tap_last "Diário" lowest   # a aba, no pé da tela (Ajustes também tem a seção "Diário")
wait_for "Hoje ▾"
check_alive "metas"

echo "-- 5.7 Restaura as metas padrão"
settings_patch "{\"onboardingDone\":true,\"goals\":$DEFAULT_GOALS,\"mealSlots\":$DEFAULT_SLOTS}"
restart_app
wait_for "Hoje ▾" 60
reveal "Café da manhã"
wait_for "Café da manhã"
sleep 3   # a sessão é conferida na API em segundo plano; espera o app ler o estado restaurado
[ "$(setting "s['goals']['daily']['kcal']")" = "2000" ] || fail "Banco: meta deveria voltar a 2000."
