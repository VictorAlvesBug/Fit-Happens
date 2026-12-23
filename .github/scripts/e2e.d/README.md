Passos extras do teste ponta a ponta (`e2e-android.sh`), um arquivo `NN-nome.sh` por entrega.
São carregados com `source` no fim do teste, em ordem, e podem usar as funções dele
(`tap`, `wait_for`, `wait_gone`, `scroll_to`, `type_into`, `long_press`, `hide_keyboard`, `api`, `shot`, `fail`).
Cada arquivo começa e termina no Diário de hoje, sem painel aberto, e não depende do que os outros lançam.

## Quais seções rodam

- O fluxo principal (`e2e-android.sh`) roda sempre.
- Na `main`, em execução manual (workflow_dispatch) ou com `[e2e-full]` na mensagem do commit, rodam todas as seções.
- Nas branches, `e2e-sections.sh` olha o que mudou em relação à `main` e escolhe só as seções das telas
  tocadas (mapa no próprio script). Mudou API, pacote compartilhado, `package-lock.json`, o workflow ou o
  script principal: roda tudo. Ao criar uma seção nova, acrescente a linha dela no mapa.
- Screenshots só saem com `E2E_SHOTS=1` (a da falha sempre sai).

## Grupos em paralelo

No CI cada grupo de seções roda em um emulador próprio, ao mesmo tempo (job `e2e-plan` em `android-apk.yml`);
o fluxo principal roda em todos. Seções do mesmo grupo rodam em ordem; seções de grupos diferentes não podem
depender uma da outra. Hoje a 11 usa o alimento que a 09 importa, então as duas ficam juntas. Ao criar uma
seção nova, coloque-a em um grupo (lista `groups` no `e2e-plan`) e confira que ela não usa dados de outro grupo.
