import { requireNativeModule } from "expo-modules-core";

/** Módulo nativo (só Android). Importe com require dentro de try: no site e em desenvolvimento ele não existe. */
export interface AppUpdateInfo {
  updateAvailable: boolean;
  readyToInstall: boolean;
  flexibleAllowed: boolean;
  immediateAllowed: boolean;
}

interface Native {
  checkForUpdate(): Promise<AppUpdateInfo>;
  startUpdate(immediate: boolean): Promise<boolean>;
  completeUpdate(): Promise<boolean>;
  addListener(event: "onDownloaded", listener: () => void): { remove(): void };
}

export default requireNativeModule<Native>("AppUpdate");
