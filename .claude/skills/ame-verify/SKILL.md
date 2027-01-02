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
| 選單、頁尾、Folders 表、改名 | `npm run check:links` |
| 書櫃 | `npm run check:shelf` |
| 全部 | `npm run check:all` |
| 檢查本身（`tools/*-check.cjs`） | `npm run check:self` |

- 沒指定網址時，把「現在的程式＋示範內容」（`tools/fixtures/`）複製到暫存資料夾，建好再檢查。repo 的 `src/` 不會動到，合併前就能跑。
- 檢查預覽網址：前面加 `BASE=https://annieshyu.github.io/ame-museum/preview/`。那裡沒有文章時，文章的項目會寫「沒檢查到」，不是壞掉。
- 只檢查一個面板：`PANEL=Header npm run check:studio`。自己打開來看：`npm run check:serve`。
- 都用假登入，不會存到 GitHub。要有 Playwright；`check:compose` 還要 Python 的 Pillow。
- 最後印總表：過了幾項、沒過幾項、沒檢查到幾項。沒過的會自動再跑一次，兩次都沒過才算；寫「第一次沒過、重跑過了」的是偶發，要查原因。
- `≠` 和 `⚠`（總表的「要看」）是要人看的，不一定是壞掉。
- 網站功能改了，檢查跟著改；不能為了變綠燈刪掉檢查項目。
- **反測試**：修改或新增檢查，一定跑 `npm run check:self`（只試一支：`ONLY=cover`）。它在暫存那一份故意弄壞一處，要亮紅燈，復原後要全綠。新的檢查要在 `tools/check-self.cjs` 加一列。

## 真 iPhone 快檢清單

自動檢查測不到的。每次交付都附在最後，請 Ann 用 iPhone 開後台試：

1. 往下滑關閉：打開 Studio → Cover，從標題往下滑會關掉；上下捲設定時，滑桿的數字不會變。
2. 鍵盤：寫文章時鍵盤彈起來，正在打的那一行和上面的格式列都看得到；收鍵盤後畫面回原位。
3. 橫拿、直拿：首頁和一篇文章各轉一次，字沒被瀏海擋住、沒跑出畫面，轉回來一樣。
4. 照片：＋ Photos 從相簿選 2 張，都看得到、方向對，按 Save 顯示 Saved；試完刪掉。
5. 手感：首頁一區一區往下滑不卡、不彈回，點按鈕有輕震和聲音。

## 回報格式

第一行：沒驗到的項目（都驗到就不寫）。
狀態，三選一：「還沒好」「已上預覽，Claude 驗過」「Ann 看過，定案」。

1. 改了什麼
2. 在哪裡看
3. 怎麼驗的（跑了哪些檢查、過幾項、沒過幾項；改到檢查的，寫反測試結果）

最後附上「真 iPhone 快檢清單」，跟這次無關的條目可以不列，但至少 3 條。

## 更新資料

- Ann 說定案的設計 → `notes/已定案清單.md`。
- 待辦 → `notes/待辦.md`；技術現況 → `notes/筆記/`，每份 6 KB 內。
- 檔案搬動、新增 → `README.md`。
