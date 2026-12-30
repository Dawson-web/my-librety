const { withAndroidManifest } = require('expo/config-plugins');

/**
 * 部分预置 CMS 和视频分片只有 HTTP 地址，Android 9+ 默认会阻止。
 * 该配置只影响原生构建；iOS 对应设置位于 app.json 的 Info.plist。
 */
module.exports = function withCleartext(config) {
  return withAndroidManifest(config, (result) => {
    const application = result.modResults.manifest.application?.[0];
    if (application) {
      application.$['android:usesCleartextTraffic'] = 'true';
    }
    return result;
  });
};
