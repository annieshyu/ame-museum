# AME museum

- 正式網站 👉 https://annieshyu.github.io/ame-museum/
- 預覽網站（只有自己看）👉 https://annieshyu.github.io/ame-museum/preview/
- 後台 👉 https://app.pagescms.org （用 GitHub 登入，選 ame-museum）
- 色票 👉 https://annieshyu.github.io/ame-museum/preview/colors/

## 什麼東西在哪裡

「後台」欄是在後台左邊選單點哪裡，「檔案」欄是在 GitHub 上的位置。平常用後台改就好，檔案位置是給想直接看檔案時參考。

### 整個網站共用

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 網站名稱（左上角、瀏覽器分頁標題） | 網站設定 → 基本資料 | `src/data/site.json` |
| 網站簡介（分享連結時顯示） | 網站設定 → 基本資料 | `src/data/site.json` |
| 網站小圖示（分頁圖示、iPhone 主畫面圖示） | 網站設定 → 基本資料 | `src/data/site.json`，沒上傳時用 `public/favicon.svg` |
| 配色組合（底色、文字、連結、卡片顏色） | 網站設定 → 外觀 | `src/data/theme.json` |
| 自訂顏色（淺色模式、深色模式） | 網站設定 → 外觀 | `src/data/theme.json` |
| 標題字型、內文字型 | 網站設定 → 外觀 | `src/data/theme.json` |
| 卡片圓角 | 網站設定 → 外觀 | `src/data/theme.json` |
| 導覽列上的項目 | 分類（「顯示在導覽列」）＋ 分頁 | `src/content/halls/`、`src/content/pages/` |
| 其他固定文字（所有文章、回到大廳、上一間、下一間、展廳沒文章時的話） | 網站設定 → 其他文字 | `src/data/labels.json` |
| 日期顯示方式 | 網站設定 → 其他文字 | `src/data/labels.json` |

### 首頁

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 封面：圖片或純色、大標題、副標題、文字顏色、高度、往下箭頭 | 網站設定 → 首頁 → 封面 | `src/data/home.json` |
| 封面預設照片（沒上傳封面時） | 封面圖片欄位上傳新的即可取代 | `src/assets/hero.jpg` |
| 展廳區和最新文章區的上下順序 | 網站設定 → 首頁 → 區塊順序（拖曳） | `src/data/home.json` |
| 展廳區：顯示與否、標題、「件作品」字樣、隱藏沒文章的分類 | 網站設定 → 首頁 → 展廳區 | `src/data/home.json` |
| 最新文章區：顯示與否、標題、顯示幾篇、「查看全部」字樣 | 網站設定 → 首頁 → 最新文章區 | `src/data/home.json` |

### 分類（展廳）

每個分類一個檔案，放在 `src/content/halls/`。後台：**分類**。

| 檔案 | 現在的名稱 |
|---|---|
| `video.json` | Film |
| `music.json` | 音樂 |
| `photo.json` | 圖片 |
| `text.json` | 文字 |
| `diary.json` | dear diary |
| `books.json` | 閱讀 |
| `movies.json` | 電影 |
| `goods.json` | 好物 |

每個分類可以改：名稱、上方小字、順序、入口圖片、沒圖片時的底色、要不要放在導覽列和首頁。後台新增的分類會用日期時間當檔名。

### 文章

每篇文章一個資料夾，放在 `src/content/posts/`，資料夾裡的 `index.md` 是文字，旁邊放這篇的照片、短片、音檔。後台：**文章**。

| 文章裡看到的 | 後台欄位 |
|---|---|
| 標題、日期、分類、一句話簡介 | 文章 → 標題／日期／分類／一句話簡介 |
| 最上方大圖（也是卡片圖） | 文章 → 封面照片 |
| YouTube、Vimeo 影片 | 文章 → 影片 |
| 音樂 | 文章 → 音樂：上傳音檔，或音樂：SoundCloud 網址 |
| 內文、內文照片、圖說 | 文章 → 內文 |
| 先藏起來不公開 | 文章 → 先不公開 |

現有的範例文章：`hello-museum`（開館的話）、`first-film`（第一部影片）、`morning-light`（晨光）、`sea-sound`（海的聲音）。`_template` 是範本，網站上不會顯示。

### 分頁

像「關於我」這種獨立頁面，每頁一個資料夾，放在 `src/content/pages/`，會出現在導覽列。後台：**分頁**。現有的 `about`（關於）目前設定為不公開。

### 頁尾（網頁最下面）

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 頁尾文字、分類連結、背景圖、底色、文字顏色、最下面一行 | 網站設定 → 頁尾 | `src/data/footer.json` |

### 照片和音檔

| 東西 | 位置 |
|---|---|
| 後台上傳的照片、音檔 | `src/assets/uploads/`（後台選照片時看到的圖片庫） |
| 範例文章的照片、短片、音檔 | 各自文章的資料夾裡 |

## 存檔方法

1. **後台改**：改好按右上角 **Save**。
2. **看預覽**：打開預覽網站，約 1 分鐘內會自動換成新版。
3. **發佈**：確認沒問題，按後台左邊的 **發佈到正式網站**，正式網站約 1 分鐘後更新。

也可以在 GitHub 網頁上直接改檔案：點檔案 → 右上角鉛筆 ✏️ → 改好按 **Commit changes**。效果和後台按 Save 一樣，一樣要再按「發佈到正式網站」。

## 初學者訣竅

- 欄位留空不會壞，網站會用預設值。
- 每個欄位下面的灰色小字有建議的圖片比例、尺寸和字數。
- 上傳照片直接按欄位的 **Upload**；**Select** 是挑以前上傳過的。
- iPhone 照片若無法上傳，到 **Settings > Camera > Formats** 改成 **Most Compatible**。
- 預覽網站底部的「編輯這頁」會直接跳到後台對應的地方。
- 後台跳出「configuration changed」，重新整理後台頁面就好。
- 改壞了不用怕，所有修改都有紀錄，可以請 Claude 幫你還原。
