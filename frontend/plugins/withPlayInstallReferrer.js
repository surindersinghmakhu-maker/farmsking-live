const { withAppBuildGradle, withMainApplication, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const INSTALL_REFERRER_DEP = 'implementation("com.android.installreferrer:installreferrer:2.2")';

const MODULE_KT = `package com.farmsking.app

import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.atomic.AtomicBoolean

class PlayInstallReferrerModule(
  reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "PlayInstallReferrer"

  @ReactMethod
  fun getInstallReferrer(promise: Promise) {
    val settled = AtomicBoolean(false)
    val resolveOnce: (Any?) -> Unit = { value ->
      if (settled.compareAndSet(false, true)) {
        promise.resolve(value)
      }
    }

    try {
      val client = InstallReferrerClient.newBuilder(reactApplicationContext).build()
      client.startConnection(object : InstallReferrerStateListener {
        override fun onInstallReferrerSetupFinished(responseCode: Int) {
          try {
            if (responseCode == InstallReferrerClient.InstallReferrerResponse.OK) {
              val details = client.installReferrer
              val map = Arguments.createMap().apply {
                putString("installReferrer", details?.installReferrer ?: "")
                putDouble(
                  "referrerClickTimestampSeconds",
                  (details?.referrerClickTimestampSeconds ?: 0L).toDouble()
                )
                putDouble(
                  "installBeginTimestampSeconds",
                  (details?.installBeginTimestampSeconds ?: 0L).toDouble()
                )
              }
              resolveOnce(map)
            } else {
              resolveOnce(null)
            }
          } catch (_: Exception) {
            resolveOnce(null)
          } finally {
            try {
              client.endConnection()
            } catch (_: Exception) {
            }
          }
        }

        override fun onInstallReferrerServiceDisconnected() {
          resolveOnce(null)
        }
      })
    } catch (_: Exception) {
      resolveOnce(null)
    }
  }
}
`;

const PACKAGE_KT = `package com.farmsking.app

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class PlayInstallReferrerPackage : ReactPackage {
  override fun createNativeModules(
    reactContext: ReactApplicationContext
  ): List<NativeModule> = listOf(PlayInstallReferrerModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
`;

module.exports = function withPlayInstallReferrer(config) {
  config = withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes('com.android.installreferrer:installreferrer')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        'implementation("com.facebook.react:react-android")',
        `implementation("com.facebook.react:react-android")\n    ${INSTALL_REFERRER_DEP}`
      );
    }
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    if (!cfg.modResults.contents.includes('PlayInstallReferrerPackage()')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        '// add(MyReactNativePackage())',
        '// add(MyReactNativePackage())\n          add(PlayInstallReferrerPackage())'
      );
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const pkgDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app/src/main/java/com/farmsking/app'
      );
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(path.join(pkgDir, 'PlayInstallReferrerModule.kt'), MODULE_KT);
      fs.writeFileSync(path.join(pkgDir, 'PlayInstallReferrerPackage.kt'), PACKAGE_KT);
      return cfg;
    },
  ]);

  return config;
};
