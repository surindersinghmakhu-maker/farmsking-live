const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING_BLOCK = `        release {
            def ksPropsFile = rootProject.file('../keystore.properties')
            if (!ksPropsFile.exists()) {
                ksPropsFile = rootProject.file('keystore.properties')
            }
            if (ksPropsFile.exists()) {
                def ksProps = new Properties()
                ksProps.load(new FileInputStream(ksPropsFile))
                def storePath = ksProps['storeFile']
                def resolvedStore = new File(ksPropsFile.parentFile, storePath)
                storeFile resolvedStore.exists() ? resolvedStore : file(storePath)
                storePassword ksProps['storePassword']
                keyAlias ksProps['keyAlias']
                keyPassword ksProps['keyPassword']
            } else {
                storeFile file('debug.keystore')
                storePassword 'android'
                keyAlias 'androiddebugkey'
                keyPassword 'android'
            }
        }`;

/**
 * Preserves Play Store release signing across `npx expo prebuild --platform android`
 * by reading a root-level `keystore.properties` and upload keystore outside `android/`.
 */
module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;

    // 1. Inject or update signingConfigs.release
    if (!contents.includes("rootProject.file('../keystore.properties')")) {
      const existingReleasePattern = /signingConfigs\s*\{[\s\S]*?release\s*\{[\s\S]*?\}\s*\}\s*\r?\n\s*buildTypes/;
      if (existingReleasePattern.test(contents)) {
        contents = contents.replace(
          /release\s*\{[\s\S]*?\}(?=\s*\r?\n\s*\}\s*\r?\n\s*buildTypes)/,
          RELEASE_SIGNING_BLOCK.trimStart()
        );
      } else {
        const debugBlockPattern = /(signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\})/;
        if (debugBlockPattern.test(contents)) {
          contents = contents.replace(debugBlockPattern, `$1\n${RELEASE_SIGNING_BLOCK}`);
        }
      }
    }

    // 2. Point buildTypes.release.signingConfig to signingConfigs.release
    contents = contents.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
      '$1signingConfig signingConfigs.release'
    );

    cfg.modResults.contents = contents;
    return cfg;
  });
};
