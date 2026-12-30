const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidColors, withAndroidStyles, withDangerousMod } = require('expo/config-plugins');

const COLOR = 'splashscreen_background';
const SPLASH_XML = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/${COLOR}"/>
  <item android:drawable="@drawable/splash_logo" android:width="112dp" android:height="112dp" android:gravity="center"/>
</layer-list>
`;

/**
 * 项目未使用 expo-splash-screen，app.json 的 splash 配置不会写入 Android 工程，
 * 启动时会先闪白屏。这里直接生成品牌启动屏，并让启动后的窗口底色保持一致。
 * Android 12+ 的系统启动屏固定显示应用图标，只需指定底色。
 */
module.exports = function withBrandSplash(config, { image, backgroundColor }) {
  config = withAndroidColors(config, (result) => {
    result.modResults = AndroidConfig.Colors.assignColorValue(result.modResults, { name: COLOR, value: backgroundColor });
    return result;
  });

  config = withAndroidStyles(config, (result) => {
    const set = (style, name, value) => {
      const target = result.modResults.resources.style?.find((entry) => entry.$.name === style);
      if (!target) throw new Error(`withBrandSplash: 未找到样式 ${style}`);
      target.item = [...(target.item ?? []).filter((item) => item.$.name !== name), { $: { name }, _: value }];
    };
    set('AppTheme', 'android:windowBackground', `@color/${COLOR}`);
    set('Theme.App.SplashScreen', 'android:windowBackground', '@drawable/splash_screen');
    set('Theme.App.SplashScreen', 'android:windowSplashScreenBackground', `@color/${COLOR}`);
    return result;
  });

  return withDangerousMod(config, [
    'android',
    (result) => {
      const res = path.join(result.modRequest.platformProjectRoot, 'app/src/main/res');
      fs.mkdirSync(path.join(res, 'drawable-nodpi'), { recursive: true });
      fs.copyFileSync(path.join(result.modRequest.projectRoot, image), path.join(res, 'drawable-nodpi/splash_logo.png'));
      fs.writeFileSync(path.join(res, 'drawable/splash_screen.xml'), SPLASH_XML);
      return result;
    },
  ]);
};
