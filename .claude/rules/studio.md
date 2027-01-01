---
paths:
  - "src/editor/**"
  - "src/components/Editor.astro"
---

# 改 Studio 的規則

- 編輯工具只在後台，不出現在正式網站。Mac 在左側欄，iPhone 在最下面的 Studio 列。
- 操作照 Notion、Finder（Mac）和 Files、Settings（iPhone）。每個操作都有看得到的按鈕。
- 前台看得到的都能在 Studio 改。每個設定改了要馬上看得到效果，沒作用的不放。
- 一個東西一個名字、一個入口，只放在自己那一區。名稱用名詞、簡短；改名全站一起改。
- 介面全用英文。欄位留空＝用預設值。
- 大小、程度用滑桿：%、每 5% 一格、可還原。速度用秒。
- 選項超過兩個，用圖片卡或分段按鈕。
- 順序照頁面由上到下；面板一律 Layout → Background → Content → Style。
- 新設定要在 `src/site.ts` 補預設值，不然重建後會不見。
- 改完跑 `npm run check:studio`、`check:panel`、`check:buttons`；動到存檔再跑 `check:save`。
