---
name: ame-verify
description: AME museum 交付前的驗收和回報。改完網站或 Studio、準備說「做好了」之前使用：跑檢查、在預覽網址截 Mac 和 iPhone 圖、量留白、照固定格式回報。
---

# 驗收和交付

## 驗收 8 步

1. 整合成一個完整版本，合併到 `main`。只會更新預覽，不按 Publish。
2. 確認預覽已是新版，不是舊快取。預覽壞掉先還原。
3. 在預覽網址，用 Ann 現在的設定，截 Mac 和 iPhone 尺寸的圖。只截圖，不錄影。
4. 這次改的每個操作都實際做一次，含存檔、重新整理後還在。
5. 看過首頁、文章、資料夾頁、頁尾、後台。
6. 上下左右留白用截圖量像素。
7. 跑 `npm run check:size`，超過 800 MB 提醒 Ann。
8. iPhone 要 Ann 用手機看過，才算定案。

## 跑哪個檢查

| 改的地方 | 指令 |
|---|---|
| Studio 任何設定 | `npm run check:studio` |
| 面板、滑桿、往下滑關閉 | `npm run check:panel` |
| 按鈕 | `npm run check:buttons` |
| 存檔、Save、Publish | `npm run check:save` |
| 編輯頁、相簿頁 | `npm run check:compose` |
| Cover、網站名稱 | `npm run check:cover` |
| What's new!、All articles | `npm run check:views` |
| 選單、頁尾的資料夾 | `npm run check:links` |

- 沒指定就檢查預覽網址。檢查別的網址：前面加 `BASE=網址`。
- 合併前先在本機檢查：`LOCAL=1 npm run check:cover`，會自己建一份、開在本機。
- 只檢查一個面板：`PANEL=Header npm run check:studio`。
- 都用假登入，不會存到 GitHub。要有 Playwright；`check:compose` 還要 Python 的 Pillow。
- 沒過的先單獨重跑一次。同時跑太多會假失敗；還是沒過就是真的。
- `≠` 和 `⚠` 是要人看的，不一定是壞掉。現在沒有文章時，有些文章的項目會跳過或失敗，要跟改之前的結果比。

## 回報格式

第一行：沒驗到的項目（都驗到就不寫）。
狀態，三選一：「還沒好」「已上預覽，Claude 驗過」「Ann 看過，定案」。

1. 改了什麼
2. 在哪裡看
3. 怎麼驗的

## 更新資料

- Ann 說定案的設計 → 已定案清單。
- 技術現況、待辦 → 記憶，每份 4 KB 內。
- 檔案搬動、新增 → `README.md`。
