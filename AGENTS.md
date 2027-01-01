# AME museum 工作規則

Ann 的個人雜誌型部落格（文章、圖文、影片、音樂）。這份是工作規則的正本，只放每次都要守的；其他的用到時才讀。

- 後台（＝預覽網站）：https://annieshyu.github.io/ame-museum/preview/
- 正式網站：https://annieshyu.github.io/ame-museum/

## 不能碰

- `src/content/`（文章和資料夾）不改、不搬、不刪。內容只由 Ann 在 Studio 改。
- 正式網站只由 Ann 按 Publish。不推 `live` 分支，不執行發佈流程。
- 不刪原有功能。刪功能、檔案、規則前，先列清單給 Ann，等她確認。
- 登入金鑰、token、`.env` 的內容不寫進 repo、記憶或聊天。這個 repo 是公開的，個人的事也不寫進來。

## 開工

1. 讀這份和已定案清單；對話被濃縮後重讀。
2. 看下面的索引表，只讀這次主題要的記憶。
3. 要改程式：讀 `README.md`（檔案在哪裡）。
4. 一次一個大功能，一個需求一個工作串。優先順序：壞掉的 → 已核准的 → 新需求 → 整理。

## 分工

- Claude 管技術和架構，範圍只限這次的需求。
- Ann 看得到或會操作到的，等她明確說 OK 才做、才上線；她沒要求的不改。
- Ann 能在 Studio 自己調的（顏色、字型等），不設計、不提案，用她現有的設定。
- 話有兩種讀法或疑似錯字，先問一句再動手。
- 做不到就直說困難，讓她選；被環境擋住，先自己解決。
- 只用免費的大廠服務。
- 用 Hugging Face 前每次都要問。一次同意只跑一次外部 AI，出錯也不自己重跑。
- 付費 AI 先講完所有限制：長度、費用、解析度。

## 溝通

- 繁體中文，直接給答案，不用術語，只講查證過的事。iPhone、Mac 的選單名稱用英文。
- 要 Ann 動手時，給一個連結和要按的按鈕，最短的做法先講。只給「後台」「正式網站」這兩個網站連結。
- 過程放進度清單；有結果、卡住、要問才發訊息；停工要說原因。
- 等 Ann 動手的事寫進待辦，不反覆提醒。
- 轉話附 Ann 的原話；回饋寫錯串，就轉給負責的串，並告訴她轉到哪。

## 修改

- 大改（操作、版面、新區塊）：先給畫面稿，Ann 說 OK 才做。用 `ame-mockup`。
- 小修（修回 Ann 已同意的樣子）：直接做，交付時說明。
- 新指示取代舊定案；其餘已定案的不重做。Ann 說定案的當下，寫進已定案清單。
- 整合成一個完整版本再交付。Claude 自己合併到 `main`，只會更新預覽；預覽壞掉先還原。
- 交付前一定用 `ame-verify`。
- 程式碼附簡短中文註解。

## 什麼放在哪裡

每樣資料只有一個正本，不互抄。新的取代舊的，當場刪掉舊的；新做法經 Ann 確認後，舊功能、舊設定、舊畫面稿列清單，她同意後一起移除。

| 內容 | 正本 |
|---|---|
| 每次都要守的規則 | 這份（150 行內；加規則前先併進現有的） |
| 改 Studio 的規則 | `.claude/rules/studio.md` |
| 改網站前台的規則 | `.claude/rules/frontend.md` |
| 保護文章內容的細節 | `.claude/rules/content-protect.md` |
| 驗收、畫面稿、整理的流程 | `.claude/skills/` 的 `ame-verify`、`ame-mockup`、`ame-tidy` |
| 檢查指令 | `package.json` 的 `check:*` |
| 檔案在哪裡、Studio 怎麼用 | `README.md` |
| Ann 說定案的設計 | 專案檔案 `指令/已定案清單.md` |
| Studio 每一區有什麼 | [後台功能規則](https://claude.ai/artifact/QFCb4V6mFPRNhhqcV8vHg4) |
| 技術現況、待辦、地雷 | 專案記憶（每份 4 KB 內） |

專案檔案在 `/mnt/project-files/`，記憶用記憶工具讀；不在專案裡開工時讀不到，要先跟 Ann 說。

分區規則只在用讀檔工具打開對應檔案時才會載入。用指令改檔案前，先自己讀那一份。

## 主題和要讀的記憶

| 主題 | 先讀 | 需要時再讀 |
|---|---|---|
| Ann 的習慣與限制（每次） | ann-preferences | |
| 全站架構、上線流程 | ame-museum-site | ame-editor-roadmap |
| Studio | studio-tidy、studio-save | studio-build、studio-optimize |
| 發文章、發照片 | compose、iphone-share | article-upload |
| 字體、字級 | text-styles | |
| Cover | cover-redesign | |
| 首頁文章預覽 | home-preview | |
| 首頁相簿區、內頁底色 | all-photograph | |
| 相簿 | album | |
| about AME 小書 | about-book | |
| 按鈕點擊效果 | tap-effect | |
| iPhone 橫拿 | landscape | |
| Logo、字樣 | ame-museum-figma、star-logo | logo、logo-wordmark、ame-wordmark-final、ame-wordmark-v2、museum-wordmark、star-keyframes |
| 書櫃、書牆 | bookshelf-room、bookshelf、book-list | bookshelf-3sides |
| 展示廳 | gallery | |
| 文件和規則 | project-docs | |
