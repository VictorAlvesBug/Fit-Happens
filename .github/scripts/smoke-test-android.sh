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

# Sem sessão, o app abre na tela de login.
dump_screen() {
  adb shell uiautomator dump /sdcard/tela.xml >/dev/null
  adb shell cat /sdcard/tela.xml > "$OUT/$1.xml"
}
dump_screen tela-login
for texto in "Fit Happens" "Entrar com Google"; do
  grep -q "$texto" "$OUT/tela-login.xml" || fail "Texto \"$texto\" não apareceu na tela de login."
done
echo "OK: tela de login renderizada"

# Toca em "Entrar com Google". No emulador não há conta Google: o que importa é
# o app continuar vivo (abre o seletor de conta ou mostra uma mensagem de erro).
read -r X1 Y1 X2 Y2 < <(python3 - "$OUT/tela-login.xml" "Entrar com Google" <<'PY'
import re, sys
import xml.etree.ElementTree as ET
label = sys.argv[2]
for node in ET.parse(sys.argv[1]).iter("node"):
    if label in node.get("text", "") or label in node.get("content-desc", ""):
        print(*re.findall(r"\d+", node.get("bounds", "")))
        break
PY
)
if [ -z "${Y2:-}" ]; then
  grep -o '.\{0,300\}Entrar com Google.\{0,300\}' "$OUT/tela-login.xml" || true
  fail "Não achei o botão Entrar com Google."
fi
adb shell input tap $(((X1 + X2) / 2)) $(((Y1 + Y2) / 2))
sleep 8
adb exec-out screencap -p > "$OUT/2-apos-entrar.png"
adb shell input keyevent KEYCODE_BACK
sleep 3
check_alive "tocar em Entrar com Google"

# Sai e volta para o app.
adb shell input keyevent KEYCODE_HOME
sleep 3
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 8
check_alive "voltar ao app"

adb logcat -d > "$OUT/logcat.txt"
echo "Teste de fumaça passou."
