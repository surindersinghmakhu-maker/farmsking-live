const { withAndroidStyles } = require('expo/config-plugins');

/**
 * Prevents Android 15 (API 35) forced edge-to-edge from drawing the app's bottom tabs
 * underneath the system 3-button navigation bar on phones with on-screen navigation buttons.
 */
module.exports = function withAndroidSafeNavBar(config) {
  return withAndroidStyles(config, (cfg) => {
    const styles = cfg.modResults;
    const resources = styles.resources || {};
    const styleList = Array.isArray(resources.style) ? resources.style : [];
    const appTheme = styleList.find((s) => s?.$?.name === 'AppTheme');

    if (appTheme) {
      appTheme.item = Array.isArray(appTheme.item) ? appTheme.item : [];
      const setItem = (name, value) => {
        const existing = appTheme.item.find((it) => it?.$?.name === name);
        if (existing) {
          existing._ = value;
        } else {
          appTheme.item.push({ $: { name }, _: value });
        }
      };

      setItem('android:windowOptOutEdgeToEdgeEnforcement', 'true');
      setItem('android:navigationBarColor', '#060e20');
      setItem('android:navigationBarDividerColor', '#060e20');
      setItem('android:enforceNavigationBarContrast', 'true');
    }

    return cfg;
  });
};
