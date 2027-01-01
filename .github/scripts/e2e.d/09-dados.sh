# Entrega 9: importar/exportar CSV e excluir conta.
# Usa um dia só dela (hoje + 5) para os lançamentos importados; volta para Hoje no fim.
# A exclusão de conta é testada com um segundo usuário (o do teste continua).
# shellcheck shell=bash

D9_DIR="$OUT/dados"
mkdir -p "$D9_DIR"
D9="$(python3 -c "import datetime; print(datetime.date.fromisoformat('$TODAY') + datetime.timedelta(days=5))")"
D9_BR="$(python3 -c "d='$D9'; print(d[8:10] + '/' + d[5:7] + '/' + d[0:4])")"
D9_OTHER_MONTH="$([ "${D9:0:7}" != "${TODAY:0:7}" ] && echo 1 || echo 0)"
D9_REPO="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"

d9_py() { python3 -c "import json,sys; d=json.load(sys.stdin); print($1)"; }
# POST /api/data/import com o arquivo $2 (tipo $1, dryRun $3, escolhas $4 em JSON); token em $D9_TOKEN.
d9_import() {
  local choices="${4:-}"
  [ -n "$choices" ] || choices='{}'
  python3 - "$1" "$2" "$3" "$choices" > "$D9_DIR/body.json" <<'PY'
import json, sys
kind, path, dry, choices = sys.argv[1:5]
print(json.dumps({"kind": kind, "csv": open(path, encoding="utf-8").read(), "dryRun": dry == "true", "choices": json.loads(choices)}))
PY
  curl -s -X POST -H "Authorization: Bearer ${D9_TOKEN:-$E2E_TOKEN}" -H "content-type: application/json" --data-binary @"$D9_DIR/body.json" "$API/api/data/import"
}
# Arquivo CSV em UTF-8 com BOM (como o Excel salva).
d9_csv() { printf '\xEF\xBB\xBF' > "$1"; cat >> "$1"; }

echo "-- 9.1 Importa alimentos pela API (prévia e confirmação)"
d9_csv "$D9_DIR/alimentos.csv" <<EOF
nome;marca;codigo_barras;kcal;carb;gord;prot;fibra;acucar;gord_sat;sodio_mg;porcoes
Granola da casa E2E;;;420;62;12;10,5;7;18;2;15;xícara=40|colher de sopa=10
Barra proteica E2E;Marca Teste;;380;35;12;30;5;4;5;200;unidade=45
Linha com erro E2E;;;abc;1;1;1;;;;;
EOF
got="$(d9_import foods "$D9_DIR/alimentos.csv" true)"
echo "$got" > "$D9_DIR/previa-alimentos.json"
[ "$(echo "$got" | d9_py "'%(ok)d:%(warning)d:%(error)d' % d['preview']['counts']")" = "2:0:1" ] || fail "Prévia de alimentos: esperado 2 prontas e 1 com erro, veio $got"
echo "$got" | d9_py "d['preview']['errorCsv']" | grep -q "Linha com erro E2E" || fail "CSV de erros sem a linha com erro."
got="$(d9_import foods "$D9_DIR/alimentos.csv" false)"
[ "$(echo "$got" | d9_py "d['result']['created']['foods']")" = "2" ] || fail "Importação de alimentos: esperado 2 criados, veio $got"
got="$(api "/api/foods?q=granola%20casa%20e2e" | d9_py "' '.join('%s:%g:%s' % (f['name'], f['per100g']['kcal'], ','.join(s['name'] for s in f['servings'])) for f in d['foods'])")"
[ "$got" = "Granola da casa E2E:420:xícara,colher de sopa" ] || fail "Banco: alimento importado esperado com 420 kcal e 2 porções, veio '$got'."

echo "-- 9.2 Importa lançamentos pela API: uma adição rápida por refeição e a lista na nota do dia"
d9_csv "$D9_DIR/lancamentos.csv" <<EOF
data;refeicao;alimento;quantidade;unidade;kcal;carb;gord;prot
$D9_BR;Almoço;Frango grelhado E2E;120;g;198;0;4,3;37,2
$D9_BR;Almoço;Batata doce E2E;150;g;129;30,2;0,2;1,9
$D9_BR;Ceia E2E;Chá E2E;1;xícara;2;0,4;0;0
31/02/2026;Almoço;Data errada E2E;1;g;1;1;1;1
EOF
got="$(d9_import entries "$D9_DIR/lancamentos.csv" true)"
echo "$got" > "$D9_DIR/previa-lancamentos.json"
[ "$(echo "$got" | d9_py "d['preview']['counts']['error']")" = "1" ] || fail "Prévia de lançamentos: esperado 1 linha com erro, veio $got"
D9_DECISION="$(echo "$got" | d9_py "d['preview']['decisions'][0]['id'] if len(d['preview']['decisions']) == 1 else ''")"
[ -n "$D9_DECISION" ] || fail "Prévia de lançamentos: esperada a decisão da refeição Ceia E2E, veio $got"
got="$(d9_import entries "$D9_DIR/lancamentos.csv" false "{\"$D9_DECISION\": \"lanche\"}")"
[ "$(echo "$got" | d9_py "'%(entries)d:%(notes)d:%(meals)d' % d['result']['created']")" = "2:1:0" ] || fail "Importação de lançamentos: esperado 2 adições rápidas e 1 nota, veio $got"
got="$(api "/api/diary?date=$D9" | d9_py "' '.join(sorted('%s:%s:%s' % (e['type'], e['mealSlotId'], e['snapshot']['name']) for e in d['entries']))")"
[ "$got" = "quick:almoco:Importado · 2 itens quick:lanche:Importado · 1 item" ] || fail "Banco: adições rápidas esperadas no almoço e no lanche, veio '$got'."
api "/api/diary?date=$D9" | d9_py "d['note']" > "$D9_DIR/nota.txt"
grep -q "^Almoço (importado)$" "$D9_DIR/nota.txt" || fail "Nota do dia sem a lista do almoço: $(cat "$D9_DIR/nota.txt")"
grep -q "^- Frango grelhado E2E · 120 g · 198 kcal · C 0 · G 4,3 · P 37,2$" "$D9_DIR/nota.txt" || fail "Nota do dia sem o frango: $(cat "$D9_DIR/nota.txt")"

echo "-- 9.3 Confere no Diário do dia importado"
tap "Escolher dia"
[ "$D9_OTHER_MONTH" = 1 ] && tap "Próximo mês"
tap "$D9_BR"
tap "Ir para o dia"
wait_for "$D9_BR ▾"
reveal "Importado · 2 itens · C 30,2 g · G 4,5 g · P 39,1 g"
wait_for "Importado · 2 itens · C 30,2 g · G 4,5 g · P 39,1 g"
scroll_to "Importado · 1 item · C 0,4 g · G 0 g · P 0 g"
shot dados-diario-importado
tap "Escolher dia"
tap "Hoje"
tap "Ir para o dia"
wait_for "Hoje ▾"

echo "-- 9.3b Notificações: a tela abre com as três abas"
tap "Ajustes"
scroll_to "Notificações"
tap "Notificações"
wait_for "Mensagens"
tap "Mensagens"
wait_for "Notificar"
tap "Lembretes"
wait_for "Notificar"
sleep 1
tap "Avisos"
sleep 1
shot avisos-mensagens
check_alive "notificações"
adb shell input keyevent KEYCODE_BACK
wait_for "Ajustes"

echo "-- 9.3c Acesso para assistente: a tela abre e o painel de nova chave aparece"
tap "Ajustes"
scroll_to "Acesso para assistente"
tap "Acesso para assistente"
wait_for "Gerar nova chave"
tap "Gerar nova chave"
wait_for "Nova chave"
wait_for "Validade"
shot acesso-assistente
check_alive "acesso para assistente"
adb shell input keyevent KEYCODE_BACK
sleep 1
adb shell input keyevent KEYCODE_BACK
wait_for "Ajustes"

echo "-- 9.4 Painel Importar dados: três tipos e o template"
tap "Ajustes"
scroll_to "Importar dados (CSV)"   # a seção Exibição empurra os dados para baixo
tap "Importar dados (CSV)"
wait_for "Importar dados"
wait_for "Alimentos"
wait_for "Receitas"
wait_for "Lançamentos"
shot dados-importar
tap "Baixar template de Alimentos"
sleep 3
shot dados-template-compartilhar
check_alive "template"
adb shell input keyevent KEYCODE_BACK   # fecha o compartilhamento do Android
sleep 1
find_node "Importar dados" >/dev/null || tap "Importar dados (CSV)"
wait_for "Importar Receitas"

echo "-- 9.5 Importa receitas pelo seletor de arquivos do Android (se ele colaborar no emulador)"
d9_csv "$D9_DIR/receitas.csv" <<EOF
receita;porcoes;peso_pronto_g;ingrediente;quantidade;unidade
Vitamina E2E;2;;Banana, prata, crua;200;g
Vitamina E2E;;;Granola da casa E2E;1;xícara
EOF
adb push "$D9_DIR/receitas.csv" /sdcard/Download/fh-receitas-e2e.csv >/dev/null
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/fh-receitas-e2e.csv >/dev/null 2>&1 || true
# Procura o arquivo no seletor: Recentes, depois Downloads pelo menu de locais.
d9_pick() {
  local i root
  for i in 1 2 3; do find_node "$1" >/dev/null && { tap "$1"; return 0; }; sleep 2; done
  for root in "Show roots" "Mostrar raízes"; do
    if find_node "$root" >/dev/null; then
      tap "$root"
      for root in "Downloads" "Download"; do find_node "$root" >/dev/null && { tap "$root"; break; }; done
      for i in 1 2 3; do find_node "$1" >/dev/null && { tap "$1"; return 0; }; sleep 2; done
      break
    fi
  done
  return 1
}
tap "Importar Receitas"
sleep 3
shot dados-seletor
if d9_pick "fh-receitas-e2e.csv"; then
  wait_for "Conferir importação" 30
  wait_for "2 prontas"
  wait_for "0 com erro"
  wait_for "Vai criar 1 receita."
  shot dados-conferir
  tap "Importar 2 linhas"
  wait_for "Importar dados (CSV)" 30   # volta para Ajustes
else
  echo "::notice::Seletor de arquivos do Android não achou o arquivo no emulador; receitas importadas pela API."
  for i in 1 2 3; do   # fecha o seletor (e o menu de locais, se aberto)
    find_node "Importar Receitas" >/dev/null && break
    adb shell input keyevent KEYCODE_BACK
    sleep 1
  done
  find_node "Importar Receitas" >/dev/null && { adb shell input keyevent KEYCODE_BACK; sleep 1; }   # fecha o painel
  wait_gone "Importar Receitas"
  got="$(d9_import recipes "$D9_DIR/receitas.csv" false)"
  [ "$(echo "$got" | d9_py "d['result']['created']['recipes']")" = "1" ] || fail "Importação de receitas pela API: veio $got"
fi
got="$(api "/api/recipes?q=vitamina%20e2e" | d9_py "' '.join('%s:%g:%g:%d' % (r['name'], r['servings'], r['totalWeightG'], len(r['ingredients'])) for r in d['recipes'])")"
[ "$got" = "Vitamina E2E:2:240:2" ] || fail "Banco: receita importada esperada (2 porções, 240 g, 2 ingredientes), veio '$got'."

echo "-- 9.6 Conta: exportar tudo (os três CSV)"
scroll_to "Conta"   # a tela de Ajustes ficou rolada para baixo no passo anterior
tap "Conta"
wait_for "Exportar tudo (CSV)"
shot dados-conta
tap "Exportar tudo (CSV)"
wait_for "Compartilhar alimentos.csv" 30
wait_for "Compartilhar receitas.csv"
wait_for "Compartilhar lancamentos.csv"
shot dados-exportar
api /api/data/export > "$D9_DIR/export.json" || fail "Exportar pela API falhou."
d9_py "[f['filename'] for f in d['files']]" < "$D9_DIR/export.json" | grep -q "'alimentos.csv', 'receitas.csv', 'lancamentos.csv', 'peso.csv'" || fail "Exportação sem os quatro arquivos."
d9_py "d['files'][0]['csv']" < "$D9_DIR/export.json" | grep -q "^Granola da casa E2E;;;420;62;12;10,5;7;18;2;15;xícara=40|colher de sopa=10" || fail "alimentos.csv exportado sem a granola."
d9_py "d['files'][1]['csv']" < "$D9_DIR/export.json" | grep -q "^Vitamina E2E;2;;Banana, prata, crua;200;g" || fail "receitas.csv exportado sem a vitamina."
d9_py "d['files'][2]['csv']" < "$D9_DIR/export.json" | grep -q "^$D9_BR;Almoço;Importado · 2 itens;;;" || fail "lancamentos.csv exportado sem a adição rápida importada."
tap "Compartilhar lancamentos.csv"
sleep 3
shot dados-exportar-compartilhar
check_alive "exportar"
adb shell input keyevent KEYCODE_BACK   # fecha o compartilhamento
sleep 1
if find_node "Compartilhar alimentos.csv" >/dev/null; then adb shell input keyevent KEYCODE_BACK; fi   # fecha o painel
wait_gone "Compartilhar alimentos.csv"

echo "-- 9.7 Excluir conta: pede EXCLUIR (cancelado aqui: o usuário do teste continua)"
scroll_to "Excluir conta"   # com a linha Perfil público na Conta, o botão fica abaixo da dobra
tap "Excluir conta"
wait_for "Excluir conta para sempre"
type_into "Digite EXCLUIR" "EXCLUIR"
hide_keyboard
shot dados-excluir
tap "Cancelar"
wait_gone "Excluir conta para sempre"
api /api/me >/dev/null || fail "O usuário do teste não deveria ter sido excluído."

echo "-- 9.8 Exclui a conta de um segundo usuário pela API"
D9_TOKEN="$(cd "$D9_REPO/apps/api" && node --import tsx scripts/e2e-seed.ts --user e2e-excluir)" || fail "Não consegui criar o segundo usuário."
got="$(d9_import foods "$D9_DIR/alimentos.csv" false)"
[ "$(echo "$got" | d9_py "d['result']['created']['foods']")" = "2" ] || fail "Segundo usuário: importação falhou: $got"
d9_import entries "$D9_DIR/lancamentos.csv" false "{\"$D9_DECISION\": \"lanche\"}" >/dev/null
d9_auth=(-H "Authorization: Bearer $D9_TOKEN" -H "content-type: application/json")
code="$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "${d9_auth[@]}" -d '{"confirm":"apagar"}' "$API/api/me")"
[ "$code" = "400" ] || fail "Excluir conta sem EXCLUIR: esperado 400, veio $code."
got="$(curl -s -X DELETE "${d9_auth[@]}" -d '{"confirm":"EXCLUIR"}' "$API/api/me")"
echo "$got" > "$D9_DIR/excluir.json"
[ "$(echo "$got" | d9_py "'%d:%d:%d' % (d['deleted'].get('foods', 0), d['deleted'].get('diaryEntries', 0), d['deleted'].get('dayNotes', 0))")" = "2:2:1" ] || fail "Exclusão: esperado 2 alimentos, 2 lançamentos e 1 nota apagados, veio $got"
code="$(curl -s -o /dev/null -w '%{http_code}' "${d9_auth[@]}" "$API/api/me")"
[ "$code" = "401" ] || fail "Depois de excluir, /api/me deveria responder 401, veio $code."
[ "$(curl -s "${d9_auth[@]}" "$API/api/foods" | d9_py "len(d['foods'])")" = "0" ] || fail "Alimentos do usuário excluído continuam no banco."
unset D9_TOKEN
api /api/me >/dev/null || fail "O usuário do teste sumiu junto."
[ "$(api "/api/foods?q=granola%20casa%20e2e" | d9_py "len(d['foods'])")" = "1" ] || fail "Os alimentos do usuário do teste sumiram."

echo "-- 9.9 Volta para o Diário"
adb shell input keyevent KEYCODE_BACK   # Conta → Ajustes
# A aba Diário fica no pé da tela; Ajustes também tem uma seção "Diário".
wait_for "Ajustes"
D9_TAB="$(python3 - "$OUT/tela.xml" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
best = None
for n in ET.parse(sys.argv[1]).iter("node"):
    if "diário" in (n.get("text", "").casefold(), n.get("content-desc", "").casefold()):
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds", "")))
        if y2 - y1 >= 20 and (best is None or y1 > best[0]):
            best = (y1, f"{(x1 + x2) // 2} {(y1 + y2) // 2}")
print(best[1] if best else "")
PY
)"
[ -n "$D9_TAB" ] || fail "Não achei a aba Diário."
adb shell input tap $D9_TAB
wait_for "Hoje ▾"
reveal "Café da manhã"
wait_for "Café da manhã"
