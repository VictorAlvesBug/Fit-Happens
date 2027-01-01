package expo.modules.appupdate

import android.app.Activity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

/**
 * Atualização dentro do app pelo Google Play (In-App Updates).
 * Diferente de bibliotecas prontas, no fluxo flexível NÃO reinicia o app quando o download termina:
 * avisa o JS (evento "onDownloaded") e só instala quando o app chama completeUpdate().
 */
class AppUpdateModule : Module() {
  private lateinit var manager: AppUpdateManager
  private val requestCode = 7351

  private val listener = InstallStateUpdatedListener { state ->
    if (state.installStatus() == InstallStatus.DOWNLOADED) {
      sendEvent("onDownloaded", mapOf("readyToInstall" to true))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("AppUpdate")
    Events("onDownloaded")

    OnCreate {
      manager = AppUpdateManagerFactory.create(appContext.reactContext!!)
      manager.registerListener(listener)
    }

    OnDestroy {
      manager.unregisterListener(listener)
    }

    // { updateAvailable, readyToInstall, flexibleAllowed, immediateAllowed }
    AsyncFunction("checkForUpdate") { promise: Promise ->
      manager.appUpdateInfo.addOnSuccessListener { info ->
        val inProgress = info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
        promise.resolve(
          mapOf(
            "updateAvailable" to (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE || inProgress),
            "readyToInstall" to (info.installStatus() == InstallStatus.DOWNLOADED),
            "flexibleAllowed" to info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE),
            "immediateAllowed" to info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)
          )
        )
      }.addOnFailureListener { e ->
        promise.reject(CodedException("Falha ao consultar o Google Play: ${e.message}", e))
      }
    }

    // Abre o painel do Google Play sobre o app. Devolve false se o Google não oferece a atualização.
    AsyncFunction("startUpdate") { immediate: Boolean, promise: Promise ->
      val type = if (immediate) AppUpdateType.IMMEDIATE else AppUpdateType.FLEXIBLE
      manager.appUpdateInfo.addOnSuccessListener { info ->
        val resume = info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS && immediate
        if ((info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE || resume) && info.isUpdateTypeAllowed(type)) {
          val activity = appContext.currentActivity
          if (activity == null) {
            promise.reject(CodedException("Sem tela ativa"))
          } else {
            try {
              manager.startUpdateFlowForResult(info, activity, AppUpdateOptions.newBuilder(type).build(), requestCode)
              promise.resolve(true)
            } catch (e: Exception) {
              promise.reject(CodedException("Falha ao abrir a atualização: ${e.message}", e))
            }
          }
        } else {
          promise.resolve(false)
        }
      }.addOnFailureListener { e ->
        promise.reject(CodedException("Falha ao consultar o Google Play: ${e.message}", e))
      }
    }

    // Instala o download já terminado (flexível). O app reinicia.
    AsyncFunction("completeUpdate") { promise: Promise ->
      manager.completeUpdate().addOnSuccessListener { promise.resolve(true) }
        .addOnFailureListener { e -> promise.reject(CodedException("Falha ao instalar: ${e.message}", e)) }
    }
  }
}
