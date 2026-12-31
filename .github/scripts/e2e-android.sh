#!/usr/bin/env bash
# Teste ponta a ponta no emulador: o APK de teste já abre logado e fala com a API
# local do CI (localhost:3000 via adb reverse). Percorre lançar, editar, mover,
# copiar e excluir, conferindo a tela e o banco (pela API).
set -uo pipefail

APK="$1"
OUT="${2:-e2e}"
PKG="com.victoralvesbug.fithappens"
API="http://localhost:3000"
TODAY="$(adb shell date +%F | tr -d '\r')"
SCREEN_W="$(adb shell wm size | sed -E 's/.* ([0-9]+)x([0-9]+).*/\1/' | tr -d '\r')"
SCREEN_H="$(adb shell wm size | sed -E 's/.* ([0-9]+)x([0-9]+).*/\2/' | tr -d '\r')"
mkdir -p "$OUT"
STEP=0

# Screenshots só com E2E_SHOTS=1 (cada uma custa uns segundos); a da falha sempre sai.
shot() { [ "${E2E_SHOTS:-0}" = "1" ] || [ "$1" = "falha" ] || return 0; STEP=$((STEP + 1)); adb exec-out screencap -p > "$OUT/$(printf %02d $STEP)-$1.png" 2>/dev/null || true; }

fail() {
  echo "::error::$1"
  shot falha
  adb shell uiautomator dump /sdcard/tela.xml >/dev/null 2>&1 && adb shell cat /sdcard/tela.xml > "$OUT/falha.xml"
  adb logcat -d > "$OUT/logcat.txt" 2>&1 || true
  echo "----- textos na tela -----"
  grep -o 'text="[^"]\+"' "$OUT/falha.xml" 2>/dev/null | head -60 || true
  echo "----- logcat -----"
  grep -E -A20 "FATAL EXCEPTION|Fatal signal|ReactNativeJS" "$OUT/logcat.txt" | head -120 || true
  exit 1
}

check_alive() {
  [ -n "$(adb shell pidof "$PKG" | tr -d '\r')" ] || fail "O app fechou ($1)."
  if adb logcat -d | grep -E "FATAL EXCEPTION|Fatal signal|ReactNativeJS.*(Error|Exception|Invariant)"; then
    fail "Erro no logcat ($1)."
  fi
}

# Centro do primeiro elemento cujo texto ou descrição é exatamente $1 (sem diferenciar maiúsculas).
find_node() {
  adb shell uiautomator dump /sdcard/tela.xml >/dev/null 2>&1 || return 1
  adb shell cat /sdcard/tela.xml > "$OUT/tela.xml"
  # A folha "Conquista: …" abre sozinha quando um marco é atingido e cobre a tela: dispensa e olha de novo.
  if [ "$1" != "Agora não" ] && [ "$1" != "Ver conquistas" ] && grep -q 'text="Ver conquistas"' "$OUT/tela.xml"; then
    local dismiss
    dismiss=$(python3 - "$OUT/tela.xml" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
try:
    for n in ET.parse(sys.argv[1]).iter("node"):
        if n.get("text", "") == "Agora não":
            x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds", "")))
            print((x1 + x2) // 2, (y1 + y2) // 2)
            break
except ET.ParseError:
    pass
PY
)
    if [ -n "$dismiss" ]; then
      adb shell input tap $dismiss
      sleep 1
      adb shell uiautomator dump /sdcard/tela.xml >/dev/null 2>&1 || return 1
      adb shell cat /sdcard/tela.xml > "$OUT/tela.xml"
    fi
  fi
  python3 - "$OUT/tela.xml" "$1" "$SCREEN_W" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
label = sys.argv[2].casefold()
width = int(sys.argv[3])
try:
    nodes = list(ET.parse(sys.argv[1]).iter("node"))
except ET.ParseError:
    sys.exit(1)
for node in nodes:
    if label in (node.get("text", "").casefold(), node.get("content-desc", "").casefold()):
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds", "")))
        cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
        # Ignora o que está fora da tela (os dias vizinhos do diário ficam renderizados ao lado).
        if node.get("visible-to-user") == "false" or not (0 < cx < width) or x2 <= x1 or y2 <= y1:
            continue
        print(cx, cy)
        sys.exit(0)
sys.exit(1)
PY
}

# Espera um texto aparecer (até $2 segundos).
wait_for() {
  local limit="${2:-20}" i
  for ((i = 0; i < limit; i += 2)); do
    find_node "$1" >/dev/null && return 0
    sleep 1
  done
  echo "--- textos visíveis na tela:"
  python3 - "$OUT/tela.xml" <<'PY' || true
import sys
import xml.etree.ElementTree as ET
try:
    for n in ET.parse(sys.argv[1]).iter("node"):
        t = n.get("text", "") or n.get("content-desc", "")
        if t:
            print("  ", t[:120])
except ET.ParseError:
    print("   (tela ilegível)")
PY
  adb logcat -d -s ReactNativeJS:V 2>/dev/null | tail -15 || true
  fail "\"$1\" não apareceu na tela."
}

wait_gone() {
  local i
  for ((i = 0; i < 20; i += 2)); do
    find_node "$1" >/dev/null || return 0
    sleep 1
  done
  fail "\"$1\" continuou na tela."
}

# Toca no elemento assim que ele aparece (um só dump por tentativa: avisos como o
# "Desfazer" somem em 5 s, e dois dumps seguidos já levam quase isso).
# Segura a alça por um instante e arrasta até o destino (o arrasto só começa depois de segurar).
drag_hold() {
  local x1="$1" y1="$2" x2="$3" y2="$4" i x y
  adb shell input motionevent DOWN "$x1" "$y1"
  sleep 0.8
  for i in 1 2 3 4 5 6 7 8; do
    x=$((x1 + (x2 - x1) * i / 8)); y=$((y1 + (y2 - y1) * i / 8))
    adb shell input motionevent MOVE "$x" "$y"
    sleep 0.15
  done
  sleep 0.4
  adb shell input motionevent UP "$x2" "$y2"
}

# Escolhe a refeição num seletor simples: abre o seletor (qualquer que seja a refeição atual) e toca na opção.
pick_meal() {
  local m
  for m in "Café da manhã" "Almoço" "Lanche" "Jantar" "Ceia" "Colação"; do
    if find_node "$m ▾" >/dev/null; then tap "$m ▾"; break; fi
  done
  tap "$1"
}


tap() {
  local pos limit="${2:-20}" i
  for ((i = 0; i < limit; i += 2)); do
    if pos="$(find_node "$1")"; then
      adb shell input tap $pos
      sleep 1
      return 0
    fi
    sleep 1
  done
  grep -o "<node[^>]*text=\"$1\"[^>]*>" "$OUT/tela.xml" 2>/dev/null | grep -o 'bounds="[^"]*"\|visible-to-user="[^"]*"' | tr '\n' ' ' | sed 's/^/nó encontrado mas descartado: /' || true
  fail "\"$1\" não apareceu na tela."
}

# Puxa a tela para cima com o dedo começando em cima de um campo de texto ($1) e confere que a tela rolou:
# o campo $2 (padrão: o próprio $1) sobe, ou sai da tela.
swipe_up_from() {
  local pos x y y0 ny watch="${2:-$1}" delta
  pos="$(find_node "$1")" || fail "\"$1\" não apareceu na tela."
  read -r x y <<<"$pos"
  y0="$(find_node "$watch" | cut -d' ' -f2)" || fail "\"$watch\" não apareceu na tela."
  delta=$((y - 60)); [ "$delta" -gt 500 ] && delta=500
  adb shell input swipe "$x" "$y" "$x" $((y - delta)) 400
  sleep 1
  ny="$(find_node "$watch" 2>/dev/null | cut -d' ' -f2 || true)"
  if [ -n "$ny" ] && [ "$ny" -ge $((y0 - 12)) ]; then
    fail "A tela não rolou ao arrastar começando no campo \"$1\" (\"$watch\" ficou em y=$ny, era y=$y0)."
  fi
}

# Volta ao topo do Diário (os botões "Adicionar em" ficam abaixo da dobra se a tela rolou).
diary_top() {
  adb shell input swipe $((SCREEN_W / 2)) $((SCREEN_H * 3 / 10)) $((SCREEN_W / 2)) $((SCREEN_H * 8 / 10)) 300
  sleep 1
}

# Confere o resumo do dia (fica no topo do Diário; a faixa da sequência o empurra um pouco para cima ao rolar).
wait_summary() {
  diary_top
  diary_top
  wait_for "$1"
}

# Rola a tela para baixo até achar $1 (para botões abaixo da dobra).
scroll_try() {
  local i
  read -r W H < <(adb shell wm size | sed -E 's/.* ([0-9]+)x([0-9]+).*/\1 \2/' | tr -d '\r')
  for i in 1 2 3 4; do
    find_node "$1" >/dev/null && return 0
    adb shell input swipe $((W / 2)) $((H * 7 / 10)) $((W / 2)) $((H * 3 / 10)) 300
    sleep 1
  done
  # Passou do alvo (a tela já estava rolada para baixo): volta rolando para cima.
  for i in 1 2 3 4 5 6; do
    find_node "$1" >/dev/null && return 0
    adb shell input swipe $((W / 2)) $((H * 3 / 10)) $((W / 2)) $((H * 7 / 10)) 300
    sleep 1
  done
  find_node "$1" >/dev/null || return 1
}
scroll_to() { scroll_try "$1" || fail "\"$1\" não apareceu nem rolando a tela."; }

# Rola até o item se ele já estiver na lista; se ainda não existe (o app está terminando de gravar),
# espera um pouco e tenta de novo. Nunca falha: o tap/wait_for seguinte é quem confere.
reveal() {
  local i
  for i in 1 2 3; do
    scroll_try "$1" && return 0
    sleep 2
  done
  return 0
}

# Fecha o teclado virtual, se estiver aberto (BACK sem teclado fecharia a tela).
hide_keyboard() {
  local i
  # O painel de quantidade abre com o campo focado: o teclado pode demorar a subir, então espera um pouco por ele.
  for i in 1 2 3; do
    if adb shell dumpsys input_method | grep -q "mInputShown=true"; then
      adb shell input keyevent KEYCODE_BACK
      sleep 1
      return 0
    fi
    sleep 1
  done
}

# Segura o dedo sobre $1 (abre a seleção de vários no Diário).
long_press() {
  local pos
  wait_for "$1"
  pos="$(find_node "$1")" || fail "Não achei \"$1\"."
  adb shell input swipe $pos $pos 900
  sleep 1
}

# Digita substituindo o conteúdo do campo (o campo seleciona tudo ao receber foco).
type_into() {
  tap "$1"
  sleep 1
  adb shell input text "$2"
  sleep 1
}

# Campo de quantidade: já abre focado, então apaga o valor antes de digitar (tocar de novo não seleciona tudo).
type_qty() {
  tap "Campo de quantidade"
  sleep 1
  adb shell input keyevent KEYCODE_MOVE_END
  for _ in 1 2 3 4 5 6 7 8; do adb shell input keyevent KEYCODE_DEL; done
  adb shell input text "$1"
  sleep 1
}

api() { curl -sf -H "Authorization: Bearer $E2E_TOKEN" "$API$1"; }
entries_json() { api "/api/diary?date=$TODAY"; }
count_entries() { entries_json | python3 -c "import json,sys; print(len(json.load(sys.stdin)['entries']))"; }
meals_of_entries() { entries_json | python3 -c "import json,sys; print(' '.join(sorted(e['mealSlotId']+':'+str(e['grams']) for e in json.load(sys.stdin)['entries'])))"; }

adb wait-for-device
adb shell input keyevent 82 || true
adb install -r "$APK" || fail "Falha ao instalar o APK."
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null

echo "== 1. Abre logado no diário de hoje"
wait_for "Café da manhã" 60
wait_for "Hoje ▾"
wait_summary "0 / 2.000 kcal"   # meta padrão, nada lançado
wait_for "Nada lançado neste dia ainda"
shot diario-vazio
check_alive "abrir"

echo "== 2. Busca e lança 150 g de arroz no café da manhã"
scroll_to "Adicionar em Café da manhã"
tap "Adicionar em Café da manhã"
wait_for "Adicionar ao"
adb shell input text "arroz%stipo%s1"   # o campo de busca já abre com o foco
tap "Arroz, tipo 1, cozido" 30
wait_for "Campo de quantidade"
type_qty "150"
wait_for "192 kcal"     # 128 kcal/100 g × 1,5
shot quantidade
hide_keyboard
tap "Adicionar"
# Depois de lançar, a busca continua aberta (para lançar vários itens seguidos): volta ao Diário.
tap "Voltar"
wait_for "Arroz, tipo 1, cozido · 150 g"
diary_top
wait_for "192 kcal"
wait_summary "192 / 2.000 kcal"
shot lancado
[ "$(meals_of_entries)" = "cafe:150" ] || fail "Banco: esperado cafe:150, veio '$(meals_of_entries)'."
check_alive "lançar"

echo "== 3. Edita a quantidade para 100 g"
tap "Arroz, tipo 1, cozido · 150 g"
wait_for "Salvar"
type_qty "100"
hide_keyboard
tap "Salvar"
wait_summary "128 / 2.000 kcal"
shot editado
[ "$(meals_of_entries)" = "cafe:100" ] || fail "Banco: esperado cafe:100, veio '$(meals_of_entries)'."

echo "== 4. Troca a refeição no próprio item (edita o lançamento)"
tap "Arroz, tipo 1, cozido · 100 g"
tap "Café da manhã ▾"
tap "Almoço"
tap "Salvar"
wait_summary "128 / 2.000 kcal"
sleep 1
[ "$(meals_of_entries)" = "almoco:100" ] || fail "Banco: esperado almoco:100, veio '$(meals_of_entries)'."
shot movido

echo "== 5. Copia para o jantar pelo menu ⋯"
tap "Arroz, tipo 1, cozido · 100 g"
tap "Mais ações"
shot menu-acoes
tap "Copiar para…"
pick_meal "Jantar"
tap "Copiar 1 item"
wait_summary "256 / 2.000 kcal"   # 2 × 128
[ "$(meals_of_entries)" = "almoco:100 jantar:100" ] || fail "Banco: esperado almoco e jantar, veio '$(meals_of_entries)'."
shot copiado

echo "== 6. Seleciona vários (segurando) e move para o lanche"
long_press "Arroz, tipo 1, cozido · 100 g"
wait_for "1 selecionado"
tap "Todos"
wait_for "2 selecionados"
shot selecao
tap "Mover"
pick_meal "Lanche"
tap "Mover 2 itens"
wait_gone "2 selecionados"
sleep 1
[ "$(meals_of_entries)" = "lanche:100 lanche:100" ] || fail "Banco: esperado 2 no lanche, veio '$(meals_of_entries)'."

echo "== 7. Exclui os dois (com confirmação) e desfaz"
scroll_to "Arroz, tipo 1, cozido · 100 g"   # o cartão Nutrientes empurra o Lanche para baixo
long_press "Arroz, tipo 1, cozido · 100 g"
tap "Todos"
tap "Excluir"
wait_for "Excluir 2 itens?"
shot confirmar-exclusao
tap "Excluir"
tap "Desfazer" 8
sleep 2
[ "$(count_entries)" = "2" ] || fail "Banco: esperado 2 lançamentos após desfazer, veio $(count_entries)."
diary_top   # o resumo fica no topo; a lista foi rolada para achar o item
wait_summary "256 / 2.000 kcal"

echo "== 8. Exclui um item pelo menu ⋯ (sempre com confirmação)"
scroll_to "Arroz, tipo 1, cozido · 100 g"
tap "Arroz, tipo 1, cozido · 100 g"
tap "Mais ações"
tap "Excluir"
wait_for "Excluir 1 item?"
tap "Excluir"
diary_top
wait_summary "128 / 2.000 kcal"
[ "$(count_entries)" = "1" ] || fail "Banco: esperado 1 lançamento, veio $(count_entries)."
shot excluido

echo "== 9. Nota do dia"
scroll_to "Nota do dia"
tap "Nota do dia"
type_into "Texto da nota" "Churrasco"
hide_keyboard
tap "Salvar nota"
sleep 2
note="$(entries_json | python3 -c "import json,sys; print(json.load(sys.stdin)['note'])")"
[ "$note" = "Churrasco" ] || fail "Banco: nota esperada 'Churrasco', veio '$note'."
shot nota

echo "== 10. Aba Tudo na busca (recentes primeiro)"
adb shell input swipe $((SCREEN_W / 2)) $((SCREEN_H * 3 / 10)) $((SCREEN_W / 2)) $((SCREEN_H * 8 / 10)) 300
scroll_to "Adicionar em Café da manhã"
tap "Adicionar em Café da manhã"
wait_for "Tudo"
wait_for "Arroz, tipo 1, cozido"
shot recentes
hide_keyboard
tap "Voltar"
wait_for "Café da manhã"

echo "== 11. Calendário: vai para ontem e copia as refeições de hoje"
tap "Escolher dia"
tap "Ontem"
tap "Ir para o dia"
wait_for "Ontem ▾"
wait_summary "0 / 2.000 kcal"
tap "Copiar de Hoje"
wait_for "Lanche"
shot copiar-refeicoes
tap "Copiar"
wait_summary "128 / 2.000 kcal"
YESTERDAY="$(python3 -c "import datetime; print(datetime.date.fromisoformat('$TODAY') - datetime.timedelta(days=1))")"
n="$(api "/api/diary?date=$YESTERDAY" | python3 -c "import json,sys; print(len(json.load(sys.stdin)['entries']))")"
[ "$n" = "1" ] || fail "Banco: esperado 1 lançamento ontem, veio $n."

echo "== 12. Arrasta de volta para hoje"
adb shell input swipe $((SCREEN_W * 8 / 10)) $((SCREEN_H / 2)) $((SCREEN_W * 2 / 10)) $((SCREEN_H / 2)) 300
wait_for "Hoje ▾"
wait_summary "128 / 2.000 kcal"

echo "== 13. Menu inferior, Ajustes e tema"
tap "Ajustes"
scroll_to "Tema"
wait_for "Automático"   # padrão de usuário novo
find_node "Idioma" >/dev/null && fail "Idioma deveria estar escondido."
tap "Tema"
tap "Escuro"
sleep 2
theme="$(api /api/me | python3 -c "import json,sys; print(json.load(sys.stdin)['user']['settings']['theme'])")"
[ "$theme" = "dark" ] || fail "Banco: tema esperado dark, veio $theme."
shot tema-escuro
adb shell input keyevent KEYCODE_BACK
wait_gone "Sempre escuro, mesmo com o celular no outro tema."
tap "Progresso"
wait_for "Calorias e macros"
tap "Diário"
wait_for "Café da manhã"
check_alive "base"

# Fecha e reabre o app (as seções 05, 07 e 12 usam; fica aqui porque cada seção pode rodar sozinha).
restart_app() {
  adb shell am force-stop "$PKG"
  sleep 1
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
}

# Passos das entregas seguintes: um arquivo por entrega, rodados em ordem.
# Cada um começa e termina no Diário de hoje, sem painel aberto.
# E2E_SECTIONS: "all" (padrão) ou prefixos separados por espaço ("03 04"); vazio = só o fluxo principal.
SECTIONS="${E2E_SECTIONS-all}"
echo "Seções do e2e: ${SECTIONS:-(só o fluxo principal)}"
for step in "$(dirname "$0")"/e2e.d/*.sh; do
  [ -e "$step" ] || continue
  prefix="$(basename "$step" | cut -d- -f1)"
  if [ "$SECTIONS" != "all" ] && [[ " $SECTIONS " != *" $prefix "* ]]; then echo "-- pulando $(basename "$step")"; continue; fi
  echo "== $(basename "$step")"
  # shellcheck source=/dev/null
  source "$step"
  check_alive "$(basename "$step")"
done
check_alive "fim"

adb logcat -d > "$OUT/logcat.txt"
echo "Teste ponta a ponta passou."
