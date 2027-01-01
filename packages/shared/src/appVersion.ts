/** Aviso de atualização do app Android: o app compara o build instalado com o que a API informa. */

/** Configuração guardada na API e controlada na Administração › Versão do app. 0 = não usa. */
export interface AppVersionConfig {
  /** Quem estiver abaixo vê a faixa "Nova versão disponível" (pode fechar). */
  latestBuild: number;
  /** Quem estiver abaixo só usa o app depois de atualizar. */
  minBuild: number;
}

export type UpdateLevel = "none" | "optional" | "required";

/** Sem build instalado (app em desenvolvimento) ou sem configuração: nunca avisa. */
export function updateLevel(installed: number | undefined, config: AppVersionConfig | null | undefined): UpdateLevel {
  if (!installed || !config) return "none";
  if (config.minBuild > 0 && installed < config.minBuild) return "required";
  if (config.latestBuild > 0 && installed < config.latestBuild) return "optional";
  return "none";
}

export interface AdminAppVersion extends AppVersionConfig {
  /** Contas por build; `build` null = ainda sem informação (nunca abriram uma versão com este recurso). */
  usage: { build: number | null; users: number }[];
}
