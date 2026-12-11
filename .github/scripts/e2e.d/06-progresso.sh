# Entrega 6: Progresso (macros, micronutrientes, período) e Nutrientes do dia.
# Começa e termina no Diário de hoje. Valores esperados vêm da API (não assume a meta).

# Datas e rótulos como o app mostra: "Seg, 07/12" (linha), "Seg, 07/12/2026" (card).
p6_date() { python3 -c "import datetime as d; t=d.date.fromisoformat('$TODAY'); print(t + d.timedelta(days=$1))"; }
p6_monday() { python3 -c "import datetime as d; t=d.date.fromisoformat('$TODAY'); print(t - d.timedelta(days=t.weekday()))"; }
p6_label() {
  python3 - "$1" "$2" <<'PY'
import datetime, sys
d = datetime.date.fromisoformat(sys.argv[1])
wd = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"][d.weekday()]
print(f"{wd}, {d:%d/%m}" + (f"/{d:%Y}" if sys.argv[2] == "ano" else ""))
PY
}
# O que o card do dia mostra para a data $1 (pela API).
p6_card() {
  api "/api/progress?from=$1&to=$1" | python3 -c "
import json, sys
from decimal import Decimal, ROUND_HALF_UP
r = json.load(sys.stdin)['rows'][0]
f = lambda v: '{:,}'.format(int(Decimal(str(v)).quantize(Decimal(1), ROUND_HALF_UP))).replace(',', '.')
print('Nada lançado neste dia.' if r['daysLogged'] == 0 else f\"Consumido: {f(r['avg']['kcal'])} / {f(r['goals']['kcal'])} kcal\")"
}

# Volta ao topo da lista (o card do dia fica abaixo do gráfico).
p6_top() {
  adb shell input swipe $((SCREEN_W / 2)) $((SCREEN_H * 4 / 10)) $((SCREEN_W / 2)) $((SCREEN_H * 9 / 10)) 300
  adb shell input swipe $((SCREEN_W / 2)) $((SCREEN_H * 4 / 10)) $((SCREEN_W / 2)) $((SCREEN_H * 9 / 10)) 300
  sleep 1
}

# Toca na linha do gráfico: o menor nó com essa descrição (find_node pegava um nó
# da tela inteira com a mesma descrição, no centro da tela).
p6_tap_row() {
  local pos
  find_node "$1" >/dev/null || true
  pos="$(python3 - "$OUT/tela.xml" "$1" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
label = sys.argv[2].casefold()
best = None
for n in ET.parse(sys.argv[1]).iter("node"):
    if label in (n.get("text", "").casefold(), n.get("content-desc", "").casefold()):
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds", "")))
        print(f"  nó {n.get('class')} [{x1},{y1}][{x2},{y2}]", file=sys.stderr)
        area = (x2 - x1) * (y2 - y1)
        if area > 0 and (best is None or area < best[0]):
            best = (area, (x1 + x2) // 2, (y1 + y2) // 2)
if best:
    print(best[1], best[2])
PY
)"
  [ -n "$pos" ] || fail "Linha \"$1\" não está na tela."
  adb shell input tap $pos
  sleep 2
}

P6_YESTERDAY="$(p6_date -1)"
P6_MONDAY="$(p6_monday)"
P6_SUNDAY="$(python3 -c "import datetime as d; print(d.date.fromisoformat('$P6_MONDAY') + d.timedelta(days=6))")"

echo "-- Progresso: linhas da semana (seg a dom) e card de hoje"
tap "Progresso"
wait_for "Calorias e macros"
wait_for "$(p6_label "$P6_MONDAY")" 30
scroll_to "$(p6_label "$P6_SUNDAY")"
scroll_to "$(p6_label "$TODAY" ano)"
scroll_to "$(p6_card "$TODAY")"
shot progresso-semana

echo "-- ‹ › anda um dia (mesmo trocando de semana)"
tap "Dia anterior"
scroll_to "$(p6_label "$P6_YESTERDAY" ano)"
scroll_to "$(p6_card "$P6_YESTERDAY")"
tap "Próximo dia"
scroll_to "$(p6_label "$TODAY" ano)"

echo "-- Toca na segunda-feira e vê o card do dia"
p6_top
sleep 2   # deixa a rolagem parar: o 1º toque numa lista ainda rolando só a para
for p6_try in 1 2 3; do
  p6_tap_row "$(p6_label "$P6_MONDAY")"
  find_node "$(p6_label "$P6_MONDAY" ano)" >/dev/null && break
done
scroll_to "$(p6_label "$P6_MONDAY" ano)"
scroll_to "$(p6_card "$P6_MONDAY")"
shot progresso-dia

echo "-- Micronutrientes"
tap "Micronutrientes"
p6_top
wait_for "Seg–Dom"
wait_for "Média"
shot progresso-micro

echo "-- Escolher período: últimos 3 meses (linhas por semana)"
tap "Escolher período"
wait_for "Período"
tap "Últimos 3 meses"
wait_for "Semanas"
tap "Calorias e macros"
scroll_to "Semana de $(python3 -c "import datetime as d; print(d.date.fromisoformat('$P6_MONDAY').strftime('%d/%m'))")"
shot progresso-3-meses

echo "-- Volta para a semana e para o Diário"
tap "Escolher período"
tap "Semana"
p6_top
wait_for "$(p6_label "$P6_MONDAY")"
tap "Diário"
wait_for "Café da manhã"

echo "-- Nutrientes do dia: potássio do arroz (TACO com micronutrientes)"
tap "Nutrientes do dia"
wait_for "Dia inteiro"
P6_POTASSIO="$(api "/api/diary?date=$TODAY" | python3 -c "
import json, sys
from decimal import Decimal, ROUND_HALF_UP
es = json.load(sys.stdin)['entries']
vals = [e['snapshot']['per100g'].get('potassiumMg') for e in es]
known = [v * e['grams'] / 100 for v, e in zip(vals, es) if v is not None]
assert any(e['refId'] == 'taco:3' and e['snapshot']['per100g'].get('potassiumMg') for e in es), 'arroz sem potássio'
f = lambda v: '{:,}'.format(int(Decimal(str(v)).quantize(Decimal(1), ROUND_HALF_UP))).replace(',', '.')
value = f(sum(known)) + ' mg' if known else '—'
partial = ', parcial' if known and len(known) < len(es) else ''
print(f'Potássio: {value}{partial}, meta 3.500 mg')")" || fail "Hoje não tem arroz com potássio no banco."
scroll_to "$P6_POTASSIO"
shot nutrientes-do-dia
tap "Voltar"
wait_for "Café da manhã"
