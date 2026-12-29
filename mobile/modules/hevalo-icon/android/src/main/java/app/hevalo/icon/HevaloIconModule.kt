package app.hevalo.icon

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED
import android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED
import android.content.pm.PackageManager.DONT_KILL_APP
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The icon on the home screen. Android knows the app by the name it is opened under, and each icon is such a name in the
 * manifest (plugins/withLogoIcons.cjs), of which one at a time is switched on. Switching closes the app on some phones, so
 * it waits until the app is left.
 */
class HevaloIconModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** Chosen, and put on as the app is left. */
  private var chosen: String? = null
  private var waiting = false

  override fun definition() = ModuleDefinition {
    Name("HevaloIcon")

    AsyncFunction("currentAsync") { if (waiting) chosen else worn() }

    AsyncFunction("chooseAsync") { name: String? ->
      require(names().contains(entry(name))) { "No such icon" }
      chosen = name
      waiting = name != worn()
    }

    OnActivityEntersBackground {
      if (waiting) {
        waiting = false
        putOn(chosen)
      }
    }
  }

  /** `<package>.Logo` for the usual icon, `<package>.Logo_newroz` for another. */
  private fun entry(name: String?) = context.packageName + USUAL + (name?.let { "_$it" } ?: "")

  private fun names(): List<String> {
    val flags = PackageManager.GET_ACTIVITIES or PackageManager.MATCH_DISABLED_COMPONENTS
    val activities = context.packageManager.getPackageInfo(context.packageName, flags).activities ?: emptyArray()
    return activities.map { it.name }.filter { it == entry(null) || it.startsWith(entry(null) + "_") }
  }

  /** One switched on in place of the usual one says so itself; the usual one keeps the manifest's word until then. */
  private fun worn(): String? =
    names().firstOrNull { state(it) == COMPONENT_ENABLED_STATE_ENABLED }?.substringAfter(entry(null))?.removePrefix("_")?.ifEmpty { null }

  private fun state(entry: String) = context.packageManager.getComponentEnabledSetting(ComponentName(context.packageName, entry))

  private fun putOn(name: String?) {
    val on = entry(name)
    // The new one first, so the app is never without a way in.
    for (entry in names().sortedByDescending { it == on }) {
      val next = if (entry == on) COMPONENT_ENABLED_STATE_ENABLED else COMPONENT_ENABLED_STATE_DISABLED
      if (state(entry) != next) context.packageManager.setComponentEnabledSetting(ComponentName(context.packageName, entry), next, DONT_KILL_APP)
    }
  }

  private companion object {
    const val USUAL = ".Logo"
  }
}
