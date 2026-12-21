const { withAppBuildGradle } = require("expo/config-plugins");

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (gradleConfig) => {
    if (gradleConfig.modResults.contents.includes("AGRICREDIT_RELEASE_STORE_FILE")) {
      return gradleConfig;
    }

    gradleConfig.modResults.contents = gradleConfig.modResults.contents.replace(
      "signingConfigs {\n        debug {",
      `signingConfigs {
        release {
            def releaseStore = System.getenv("AGRICREDIT_RELEASE_STORE_FILE")
            if (releaseStore) {
                storeFile file(releaseStore)
                storePassword System.getenv("AGRICREDIT_RELEASE_STORE_PASSWORD")
                keyAlias System.getenv("AGRICREDIT_RELEASE_KEY_ALIAS")
                keyPassword System.getenv("AGRICREDIT_RELEASE_KEY_PASSWORD")
            }
        }
        debug {`,
    );

    gradleConfig.modResults.contents = gradleConfig.modResults.contents.replace(
      "signingConfig signingConfigs.debug\n            def enableShrinkResources",
      'signingConfig System.getenv("AGRICREDIT_RELEASE_STORE_FILE") ? signingConfigs.release : signingConfigs.debug\n            def enableShrinkResources',
    );

    return gradleConfig;
  });
}

module.exports = withReleaseSigning;
