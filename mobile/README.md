# LibreTV Mobile

基于 Expo + React Native 的独立移动端，包含分频道浏览、跨源搜索、详情选集、HLS 原生播放和点播源管理，列表与来源按分辨率从高到低排序。

## 运行

需要 Node.js 22.13 或更高版本（Expo 58 的最低要求）。

```bash
cd mobile
npm install
npm start
```

在 Expo 开发菜单中选择 iOS 模拟器或 Android 模拟器。需要生成原生工程时：

```bash
npm run ios
npm run android
```

## 数据源

`src/sources.ts` 内置需求中实际列出的 9 个去重 Apple CMS URL，首次启动默认全部开启。在「点播源」页可以自行添加、删除 Apple CMS 的 JSON 接口。启停状态和自行添加的源保存在设备本地，不会上传。

部分源和播放线路仅支持 HTTP，因此 `app.json` 已开启 iOS ATS 与 Android cleartext 兼容。正式发布前应根据实际使用的源尽量收紧域名白名单。
