import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Parte do app.json. Só no APK do teste ponta a ponta do CI (E2E_API_URL definido):
 * - aponta para a API local do CI (http, por isso libera tráfego sem TLS);
 * - já abre logado com o token de um usuário de teste (E2E_TOKEN).
 * O APK distribuído não define essas variáveis e não tem nada disso.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  // Número da build: o da execução do CI que gera o APK (cresce a cada APK). Fora do CI não há número.
  // Vira o versionCode do Android e é o que a tela Ajustes mostra, então o APK instalado diz de qual build veio.
  const build = Number(process.env.GITHUB_RUN_NUMBER) || undefined;
  const base = {
    ...(config as ExpoConfig),
    android: { ...config.android, ...(build ? { versionCode: build } : {}) },
    // De onde veio a instalação: "apk" (APK do CI, fora da Play Store) ou "play" (build enviada à Play Store, que define APP_DISTRIBUTION=play).
    extra: { ...config.extra, build, distribution: process.env.APP_DISTRIBUTION ?? (build ? "apk" : undefined) },
  } as ExpoConfig;

  const e2eApiUrl = process.env.E2E_API_URL;
  if (!e2eApiUrl) return base;

  return {
    ...base,
    extra: { ...base.extra, apiUrl: e2eApiUrl, e2eToken: process.env.E2E_TOKEN },
    plugins: [...(config.plugins ?? []), ["expo-build-properties", { android: { usesCleartextTraffic: true } }]],
  };
};
