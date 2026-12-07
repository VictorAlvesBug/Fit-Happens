#!/usr/bin/env bash
# Teste de fumaça: instala o APK no emulador, abre o app, troca de dia e
# verifica se o processo continua vivo e se o logcat não tem crash.
set -uo pipefail

APK="$1"
OUT="${2:-smoke}"
PKG="com.victoralvesbug.fithappens"
mkdir -p "$OUT"

fail() {
  echo "::error::$1"
  adb logcat -d > "$OUT/logcat.txt" 2>&1 || true
  adb exec-out screencap -p > "$OUT/falha.png" 2>/dev/null || true
  echo "----- trechos relevantes do logcat -----"
  grep -E -A30 "FATAL EXCEPTION|Fatal signal|ReactNativeJS|AndroidRuntime" "$OUT/logcat.txt" | head -200 || true
  exit 1
}

check_alive() {
  local pid
  pid="$(adb shell pidof "$PKG" | tr -d '\r')"
  [ -n "$pid" ] || fail "O app não está mais rodando ($1)."
  if adb logcat -d | grep -E "FATAL EXCEPTION|Fatal signal|ReactNativeJS.*(Error|Exception|Invariant)" ; then
    fail "Erro encontrado no logcat ($1)."
  fi
  echo "OK: app vivo após $1 (pid $pid)"
}

adb wait-for-device
adb shell input keyevent 82 || true
adb install -r "$APK" || fail "Falha ao instalar o APK."
adb logcat -c

adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 25
check_alive "abrir"
adb exec-out screencap -p > "$OUT/1-aberto.png"

# Confere se a tela do Diário foi desenhada (e não uma tela em branco/de erro).
adb shell uiautomator dump /sdcard/tela.xml >/dev/null
adb shell cat /sdcard/tela.xml > "$OUT/tela.xml"
for texto in "Hoje" "Café da manhã" "Adicionar alimento"; do
  grep -q "$texto" "$OUT/tela.xml" || fail "Texto \"$texto\" não apareceu na tela."
done
echo "OK: tela do Diário renderizada"

# Arrasta para a esquerda (dia seguinte) e duas vezes para a direita (dias anteriores).
read -r W H < <(adb shell wm size | sed -E 's/.* ([0-9]+)x([0-9]+).*/\1 \2/' | tr -d '\r')
Y=$((H / 2))
adb shell input swipe $((W * 8 / 10)) $Y $((W * 2 / 10)) $Y 300
sleep 3
adb shell input swipe $((W * 2 / 10)) $Y $((W * 8 / 10)) $Y 300
sleep 3
adb shell input swipe $((W * 2 / 10)) $Y $((W * 8 / 10)) $Y 300
sleep 5
check_alive "trocar de dia"
adb exec-out screencap -p > "$OUT/2-outro-dia.png"

# Sai e volta para o app.
adb shell input keyevent KEYCODE_HOME
sleep 3
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 8
check_alive "voltar ao app"

adb logcat -d > "$OUT/logcat.txt"
echo "Teste de fumaça passou."
