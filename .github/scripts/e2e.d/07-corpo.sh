# Entrega 7: Corpo (registros, gráfico, registro, editar, excluir/desfazer, fotos e comparar).
# Começa e termina no Diário de hoje. Os registros corporais só são usados aqui.

c7_br() { python3 -c "import datetime as d; print(d.date.fromisoformat('$1').strftime('%d/%m/%Y'))"; }
C7_TODAY_BR="$(c7_br "$TODAY")"
C7_YESTERDAY="$(python3 -c "import datetime as d; print(d.date.fromisoformat('$TODAY') - d.timedelta(days=1))")"
C7_YESTERDAY_BR="$(c7_br "$C7_YESTERDAY")"
C7_FIXTURE="$(dirname "${BASH_SOURCE[0]}")/../fixtures/corpo-frente.jpg"

# Avalia uma expressão Python sobre os registros (variável logs, do mais recente ao mais antigo).
c7_logs() { api /api/body | python3 -c "import json,sys; logs=json.load(sys.stdin)['logs']; print(eval(sys.argv[1]))" "$1"; }
c7_log_id() { c7_logs "[l['_id'] for l in logs if l['date']=='$1'][0]"; }
# Peso como o app mostra ("82,4").
# Volta ao topo da aba (a lista dos registros fica abaixo do gráfico).
c7_top() {
  adb shell input swipe $((SCREEN_W / 2)) $((SCREEN_H * 4 / 10)) $((SCREEN_W / 2)) $((SCREEN_H * 9 / 10)) 300
  sleep 1
}
c7_kg() { python3 -c "print(f'{float(\"$1\"):.1f}'.replace('.', ','))"; }
# Envia uma foto pela API (multipart) e devolve o id.
c7_upload() {
  curl -sf -H "Authorization: Bearer $E2E_TOKEN" -F "file=@$1;type=image/jpeg" "$API/api/body/photos" |
    python3 -c "import json,sys; print(json.load(sys.stdin)['photo']['_id'])"
}

echo "-- Corpo vazio"
tap "Corpo"
wait_for "Registre o peso (e, se quiser, fotos e exames) para acompanhar a evolução." 30
shot corpo-vazio

echo "-- Registro só de peso (hoje), digitando o peso"
tap "+ Registro"
wait_for "Novo registro"
wait_for "Data do registro: $C7_TODAY_BR"
tap "Digitar peso"
sleep 1
adb shell input text "82.4"   # o campo já abre com o foco
hide_keyboard
scroll_to "Apenas peso"   # tipo de exame padrão
shot novo-registro-peso
tap "Salvar registro"
wait_for "Registro de $C7_TODAY_BR"
[ "$(c7_logs "[(l['date'], l['weightKg'], l['exam'], l['photos']) for l in logs]")" = "[('$TODAY', 82.4, 'weight', [])]" ] ||
  fail "Banco: registro só de peso não confere: $(api /api/body)"
wait_for "82,4 kg"
wait_for "Apenas peso"

echo "-- Registro de bioimpedância com BF (ontem)"
tap "+ Registro"
wait_for "Novo registro"
tap "Data do registro: $C7_TODAY_BR"
tap "Ontem"
tap "Usar esta data"
wait_for "Data do registro: $C7_YESTERDAY_BR"
tap "Digitar peso"
sleep 1
adb shell input text "83.1"
hide_keyboard
scroll_to "Bioimpedância"
tap "Bioimpedância"
scroll_to "Campo: Gordura corporal (BF)"
type_into "Campo: Gordura corporal (BF)" "18.2"
hide_keyboard
scroll_to "Campo: Gordura visceral"
type_into "Campo: Gordura visceral" "7"
hide_keyboard
shot novo-registro-bio
tap "Salvar registro"
wait_for "Registro de $C7_TODAY_BR"
wait_for "−0,7 kg em 3 meses"   # variação no período do gráfico (82,4 − 83,1)
scroll_to "Registro de $C7_YESTERDAY_BR"
scroll_to "83,1 kg · BF 18,2%"
scroll_to "Bioimpedância"
C7_BIO="$(c7_logs "[(l['weightKg'], l['exam'], l.get('bodyFatPct'), l.get('visceralFat')) for l in logs if l['date']=='$C7_YESTERDAY']")"
[ "$C7_BIO" = "[(83.1, 'bioimpedance', 18.2, 7)]" ] || fail "Banco: bioimpedância não confere: $C7_BIO"
shot corpo-lista

echo "-- Abre o registro de hoje: variação desde o anterior"
c7_top
tap "Registro de $C7_TODAY_BR"
wait_for "Editar"
wait_for "−0,7 kg desde $C7_YESTERDAY_BR"
shot registro

echo "-- Edita girando a roleta dos décimos"
tap "Editar"
wait_for "Editar registro"
# A roleta dos décimos fica logo à direita da vírgula (centro ~30 dp depois dela).
wait_for ","
pos="$(find_node ",")" || fail "Roleta do peso não encontrada."
read -r C7_X C7_Y <<< "$pos"
C7_DENSITY="$(adb shell wm density | sed -E 's/.* ([0-9]+).*/\1/' | tail -1 | tr -d '\r')"
C7_X=$((C7_X + 32 * C7_DENSITY / 160))
C7_ROW=$((44 * C7_DENSITY / 160))
adb shell input swipe "$C7_X" $((C7_Y + C7_ROW)) "$C7_X" $((C7_Y - C7_ROW)) 1200   # sobe ~2 linhas devagar
sleep 2
shot roleta
tap "Salvar registro"
wait_for "Editar"
C7_W="$(c7_logs "[l['weightKg'] for l in logs if l['date']=='$TODAY'][0]")"
python3 -c "import sys; w=float('$C7_W'); sys.exit(0 if 82.45 < w < 83.35 else 1)" ||
  fail "A roleta não mudou o peso (esperado entre 82,5 e 83,3; veio $C7_W)."
echo "peso depois da roleta: $C7_W"
wait_for "$(c7_kg "$C7_W") kg"

echo "-- Exclui (sem confirmação) e desfaz"
tap "Excluir registro"
tap "Desfazer"
sleep 2
[ "$(c7_logs "len(logs)")" = "2" ] || fail "Banco: Desfazer não devolveu o registro: $(api /api/body)"
wait_for "Registro de $C7_TODAY_BR"
check_alive "corpo-excluir"

echo "-- Foto da galeria no registro de ontem"
adb push "$C7_FIXTURE" /sdcard/Pictures/corpo-frente.jpg >/dev/null || fail "adb push da foto falhou."
adb shell content call --method scan_volume --uri content://media --arg external_primary >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/corpo-frente.jpg >/dev/null 2>&1 || true
sleep 3
scroll_to "Registro de $C7_YESTERDAY_BR"
tap "Registro de $C7_YESTERDAY_BR"
tap "Editar"
wait_for "Editar registro"
tap "Foto de frente"
tap "Escolher da galeria"
sleep 4
shot seletor-de-fotos
# Seletor de fotos do sistema: toca na primeira miniatura (descrição "Photo taken on…"/"Foto…").
C7_PICKED=""
for _ in 1 2 3 4 5; do
  adb shell uiautomator dump /sdcard/tela.xml >/dev/null 2>&1
  adb shell cat /sdcard/tela.xml > "$OUT/tela.xml"
  pos="$(python3 - "$OUT/tela.xml" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
try:
    nodes = list(ET.parse(sys.argv[1]).iter("node"))
except ET.ParseError:
    sys.exit(1)
for n in nodes:
    desc = n.get("content-desc", "")
    if re.match(r"^(photo|foto|image|imagem)\b", desc, re.I) and n.get("package", "") != "com.victoralvesbug.fithappens":
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds", "")))
        if x2 > x1 and y2 > y1:
            print((x1 + x2) // 2, (y1 + y2) // 2)
            sys.exit(0)
sys.exit(1)
PY
)" && { adb shell input tap $pos; C7_PICKED=1; break; }
  sleep 2
done
if [ -n "$C7_PICKED" ]; then
  wait_gone "Enviando foto…"
  shot foto-escolhida
  tap "Salvar registro"
  wait_for "Foto: Frente" 30
else
  echo "::warning::Não achei a miniatura no seletor de fotos do sistema; envio a foto pela API."
  grep -o 'content-desc="[^"]\+"' "$OUT/tela.xml" | head -20 || true
  adb shell input keyevent KEYCODE_BACK
  sleep 2
  find_node "Editar registro" >/dev/null || adb shell input keyevent KEYCODE_BACK
  sleep 1
  # Voltar com o registro preenchido pede confirmação: descarta e segue.
  tap "Voltar"
  sleep 1
  if find_node "Descartar alterações?" >/dev/null; then tap "Descartar"; sleep 1; fi
  find_node "Voltar" >/dev/null && tap "Voltar"
  sleep 1
  if find_node "Descartar alterações?" >/dev/null; then tap "Descartar"; sleep 1; fi
  C7_PHOTO="$(c7_upload "$C7_FIXTURE")" || fail "Envio da foto pela API falhou."
  curl -sf -X PUT -H "Authorization: Bearer $E2E_TOKEN" -H "Content-Type: application/json" \
    -d "{\"date\":\"$C7_YESTERDAY\",\"weightKg\":83.1,\"exam\":\"bioimpedance\",\"bodyFatPct\":18.2,\"visceralFat\":7,\"photos\":[{\"id\":\"$C7_PHOTO\",\"pose\":\"front\"}]}" \
    "$API/api/body/$(c7_log_id "$C7_YESTERDAY")" >/dev/null || fail "PUT do registro com foto falhou."
  tap "Diário"
  tap "Corpo"
  scroll_to "Registro de $C7_YESTERDAY_BR"
  tap "Registro de $C7_YESTERDAY_BR"
  wait_for "Foto: Frente" 30
fi
shot registro-com-foto

echo "-- A foto é privada: só sai pela API, com o token do dono"
C7_PHOTO="$(c7_logs "[p['id'] for l in logs if l['date']=='$C7_YESTERDAY' for p in l['photos'] if p['pose']=='front'][0]")" ||
  fail "Banco: registro de ontem sem foto de frente: $(api /api/body)"
C7_TYPE="$(curl -sf -o "$OUT/foto-api.jpg" -w '%{content_type}' -H "Authorization: Bearer $E2E_TOKEN" "$API/api/body/photos/$C7_PHOTO")" ||
  fail "GET da foto falhou."
[ "$C7_TYPE" = "image/jpeg" ] || fail "Foto com tipo $C7_TYPE."
[ "$(stat -c %s "$OUT/foto-api.jpg")" -gt 1000 ] || fail "Foto vazia."
[ "$(curl -s -o /dev/null -w '%{http_code}' "$API/api/body/photos/$C7_PHOTO")" = "401" ] || fail "Foto acessível sem login."
[ "$(c7_logs "'body/' in json.dumps(logs) or 'blob' in json.dumps(logs)")" = "False" ] || fail "A API expôs o endereço da foto."

echo "-- Comparar fotos (foto de frente também no registro de hoje, pela API)"
C7_PHOTO2="$(c7_upload "$C7_FIXTURE")" || fail "Envio da foto pela API falhou."
curl -sf -X PUT -H "Authorization: Bearer $E2E_TOKEN" -H "Content-Type: application/json" \
  -d "{\"date\":\"$TODAY\",\"weightKg\":$C7_W,\"photos\":[{\"id\":\"$C7_PHOTO2\",\"pose\":\"front\"}]}" \
  "$API/api/body/$(c7_log_id "$TODAY")" >/dev/null || fail "PUT do registro de hoje com foto falhou."
tap "Voltar"
wait_for "Registros"
tap "Diário"
tap "Corpo"   # a aba recarrega ao voltar
c7_top
wait_for "Registro de $C7_TODAY_BR"
scroll_to "Comparar fotos lado a lado"
tap "Comparar fotos lado a lado"
wait_for "Comparar fotos"
C7_SUMMARY="$(python3 -c "
w = round(float('$C7_W') - 83.1, 1)
s = ('−' if w < 0 else '+') + f'{abs(w):.1f}'.replace('.', ',') if w else '0,0'
print(f'{s} kg em 1 dia')")"
wait_for "$C7_SUMMARY"
wait_for "Data da foto antes: $C7_YESTERDAY_BR"
wait_for "Data da foto depois: $C7_TODAY_BR"
shot comparar-fotos
tap "Voltar"
wait_for "Registros"

echo "-- Medida personalizada (criada e preenchida pela API; aparece como opção do gráfico)"
curl -sf -X PATCH -H "Authorization: Bearer $E2E_TOKEN" -H "Content-Type: application/json" \
  -d '{"bodyMetrics":[{"id":"abd","label":"Abdômen","unit":"cm"}]}' "$API/api/me/settings" >/dev/null || fail "PATCH das medidas falhou."
curl -sf -X PUT -H "Authorization: Bearer $E2E_TOKEN" -H "Content-Type: application/json" \
  -d "{\"date\":\"$TODAY\",\"weightKg\":$C7_W,\"photos\":[{\"id\":\"$C7_PHOTO2\",\"pose\":\"front\"}],\"custom\":{\"abd\":84.5}}" \
  "$API/api/body/$(c7_log_id "$TODAY")" >/dev/null || fail "PUT do registro com medida personalizada falhou."
# As medidas vêm das configurações, que o app só relê ao abrir: reinicia como depois de criar a medida em outro aparelho.
restart_app
wait_for "Café da manhã" 60
tap "Corpo"
c7_top
wait_for "Registro de $C7_TODAY_BR"
tap "Medida: Peso"
wait_for "Abdômen"
tap "Abdômen"
wait_for "Medida: Abdômen"
wait_for "84,5 cm"
shot medida-personalizada
tap "Medida: Abdômen"
wait_for "Peso"
tap "Peso"

echo "-- Volta ao Diário"
tap "Diário"
wait_for "Café da manhã"
