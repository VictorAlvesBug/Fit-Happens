Passos extras do teste ponta a ponta (`e2e-android.sh`), um arquivo `NN-nome.sh` por entrega.
São carregados com `source` no fim do teste, em ordem, e podem usar as funções dele
(`tap`, `wait_for`, `wait_gone`, `scroll_to`, `type_into`, `long_press`, `hide_keyboard`, `api`, `shot`, `fail`).
Cada arquivo começa e termina no Diário de hoje, sem painel aberto, e não depende do que os outros lançam.
