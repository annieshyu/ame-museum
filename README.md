# AME museum

我的雲端美術館 👉 **https://annieshyu.github.io/ame-museum/**
預覽網站（只有自己看）👉 https://annieshyu.github.io/ame-museum/preview/

## 後台（最簡單）

打開 👉 **[app.pagescms.org](https://app.pagescms.org)**，用 GitHub 登入，選 **ame-museum**。改好按 **Save**，約 2 分鐘後**預覽網站**更新。確認沒問題，按左邊 **發佈到正式網站**，正式網站約 1～2 分鐘後跟著更新。

| 左邊選單 | 可以做什麼 |
|---|---|
| 發佈到正式網站 | 把預覽網站目前的樣子發佈成正式網站 |
| 文章 | 寫日記、心得、好物分享；放照片、影片、音樂；選分類 |
| 分類 | 新增、改名、刪除分類；入口圖片、順序、要不要放導覽列和首頁 |
| 分頁 | 「關於我」這類獨立頁面，會出現在導覽列 |
| 網站設定 → 外觀 | 配色組合、標題與內文字型、圓角、自訂顏色 |
| 網站設定 → 首頁 | 封面（圖片或純色、標題、高度）、展廳區、最新文章區 |
| 網站設定 → 頁尾 | 頁尾文字、連結、背景圖、顏色 |
| 網站設定 → 基本資料 | 網站名稱、簡介、小圖示 |
| 網站設定 → 其他文字 | 前台其他固定文字、日期格式 |

- 欄位留空會用預設值，網站不會壞掉
- 只想先藏起分類：關掉「顯示在導覽列」「顯示在首頁展廳區」

## 新增一篇文章（不用後台的方法）

1. 點 👉 **[新增文章](https://github.com/annieshyu/ame-museum/new/main/src/content/posts?filename=my-post/index.md&value=---%0Atitle%3A%20%E6%96%B0%E7%9A%84%E5%B1%95%E8%A6%BD%0Adate%3A%202026-11-13%0Ahall%3A%20photo%0Asummary%3A%20%E4%B8%80%E5%8F%A5%E8%A9%B1%E4%BB%8B%E7%B4%B9%E9%80%99%E7%AF%87%E3%80%82%0Acover%3A%20./cover.jpg%0A---%0A%0A%E5%9C%A8%E9%80%99%E8%A3%A1%E5%AF%AB%E5%85%A7%E6%96%87%E3%80%82%0A%0A%23%23%20%E5%B0%8F%E6%A8%99%E9%A1%8C%0A%0A%3E%20%E6%83%B3%E5%BC%B7%E8%AA%BF%E7%9A%84%E4%B8%80%E5%8F%A5%E8%A9%B1%0A)**（範本已填好）
2. 最上方的檔名 `my-post` 改成這篇的英文短名，例如 `kyoto-trip`
3. 改標題、日期、內文，按右上 **Commit changes…** → **Commit changes**
4. 有照片：進到 [文章資料夾](https://github.com/annieshyu/ame-museum/tree/main/src/content/posts) → 點剛剛的資料夾 → **Add file** → **Upload files** → 把照片拖進來（iPhone 從 Photos 選）→ **Commit changes**。封面請命名為 `cover.jpg`
5. 約 2 分鐘後網站自動更新

## 文章最上方的設定

```yaml
title: 標題
date: 2026-11-13
hall: photo        # 分類的英文名：video 影像 / music 音樂 / photo 圖片 / text 文字 / diary 日記 / books 閱讀 / movies 電影 / goods 好物
summary: 一句話介紹
cover: ./cover.jpg # 封面照片
video: https://www.youtube.com/watch?v=...   # YouTube / Vimeo 網址，或 ./短片.mp4
audio: ./song.mp3  # 音檔，或 SoundCloud 網址
draft: true        # 先不公開（要公開就刪掉這行）
```

不需要的行直接刪掉即可。

## 內文寫法

| 想要 | 這樣打 |
|---|---|
| 小標題 | `## 小標題` |
| 照片 | `![說明](./photo.jpg)` |
| 圖說（放在照片下一行） | `*說明文字*` |
| 大字引言 | `> 一句話` |
| 粗體 | `**粗體**` |

## 其他

- 網站設定：`src/data/`（site 基本資料、theme 外觀、home 首頁、footer 頁尾、labels 其他文字）
- 分類：`src/content/halls/`
- 分頁：`src/content/pages/`
- 後台上傳的檔案：`src/assets/uploads/`
- 檔案太大（超過 25 MB）的影片請放 YouTube，再貼網址
- 範例文章在 `src/content/posts/`，不要的整個資料夾刪掉即可
