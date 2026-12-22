#!/usr/bin/env bash
# Escolhe quais seções do teste ponta a ponta (e2e.d/NN-*.sh) rodar.
# Imprime "all" ou os prefixos separados por espaço (ex.: "03 04 10"); vazio = só o fluxo principal.
# Uso: e2e-sections.sh [base-git]   (padrão: origin/main)
set -uo pipefail
base="${1:-origin/main}"
branch="${GITHUB_REF_NAME:-$(git rev-parse --abbrev-ref HEAD)}"
msg="$(git log -1 --pretty=%B 2>/dev/null || true)"

# Execução completa: na main, a pedido (workflow_dispatch) ou com [e2e-full] na mensagem do commit.
if [ "$branch" = "main" ] || [ "${GITHUB_EVENT_NAME:-}" = "workflow_dispatch" ] || [[ "$msg" == *"[e2e-full]"* ]]; then
  echo all; exit 0
fi
if [ -n "${E2E_FILES:-}" ]; then
  files="$E2E_FILES"   # só para testar o mapa
else
  mb="$(git merge-base "$base" HEAD 2>/dev/null)" || { echo all; exit 0; }
  files="$(git diff --name-only "$mb" HEAD 2>/dev/null)" || { echo all; exit 0; }
fi
[ -n "$files" ] || { echo all; exit 0; }

# Mudou algo que todas as telas usam: roda tudo.
if grep -Eq '^(apps/api/|packages/shared/|data/taco\.json|package(-lock)?\.json|\.github/workflows/android-apk\.yml|\.github/scripts/(e2e-android|smoke-test-android)\.sh)' <<<"$files"; then
  echo all; exit 0
fi

want=""
add() { want="$want $1"; }
m() { grep -Eq "$1" <<<"$files"; }
m '^apps/mobile/app/(add|pick-ingredient|quantity|quick)\.tsx|src/components/(QuantityEditor|QuickEditor|FoodFiltersSheet|ResultGroupHeader)' && { add 03; add 11; }
m '^apps/mobile/app/scan\.tsx' && { add 03; add 08; }
m '^apps/mobile/app/\(tabs\)/itens\.tsx|^apps/mobile/app/(food|recipe)/|src/components/(GroupFoodsSheet|GroupRecipeSheet|ItemForm|RecipeComposition|UsedInSheet|UsageSheet)' && add 04
m '^apps/mobile/app/metas|src/components/GoalEditor|^apps/mobile/app/refeicao' && add 05
m '^apps/mobile/app/\(tabs\)/progresso|^apps/mobile/app/nutrientes' && add 06
m '^apps/mobile/app/\(tabs\)/corpo|^apps/mobile/app/body/|src/components/Body' && add 07
m 'label|tabela' && add 08
m '^apps/mobile/app/(conta|importar|exportar)|src/components/DataSheets' && add 09
m 'src/components/MacroViewToggle|^apps/mobile/app/\(tabs\)/index\.tsx' && add 10
m 'src/components/FavoriteStar|favorites' && add 11
m '^\.github/scripts/e2e\.d/([0-9]+)' && for n in $(grep -Eo '^\.github/scripts/e2e\.d/[0-9]+' <<<"$files" | grep -Eo '[0-9]+$' | sort -u); do add "$n"; done
echo $(tr ' ' '\n' <<<"$want" | grep -v '^$' | sort -u)
