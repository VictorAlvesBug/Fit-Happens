import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Parte do app.json. Só no APK do teste ponta a ponta do CI (E2E_API_URL definido):
 * - aponta para a API local do CI (http, por isso libera tráfego sem TLS);
 * - já abre logado com o token de um usuário de teste (E2E_TOKEN).
 * O APK distribuído não define essas variáveis e não tem nada disso.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const e2eApiUrl = process.env.E2E_API_URL;
  if (!e2eApiUrl) return config as ExpoConfig;

  return {
    ...(config as ExpoConfig),
    extra: { ...config.extra, apiUrl: e2eApiUrl, e2eToken: process.env.E2E_TOKEN },
    plugins: [...(config.plugins ?? []), ["expo-build-properties", { android: { usesCleartextTraffic: true } }]],
  };
};
