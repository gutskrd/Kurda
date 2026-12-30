package app.hevalo.look

import android.content.Context
import android.content.SharedPreferences
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Keeps the reader's choice of light or dark for the next start (HevaloLookPackage.kt). */
class HevaloLookModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HevaloLook")

    Function("keep") { look: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      kept(context).edit().putString(LOOK, look).apply()
    }
  }
}

internal const val LOOK = "look"

internal fun kept(context: Context): SharedPreferences = context.getSharedPreferences("hevalo_look", Context.MODE_PRIVATE)
