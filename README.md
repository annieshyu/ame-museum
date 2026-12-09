# AME museum

我的雲端美術館 👉 **https://annieshyu.github.io/ame-museum/**

## 後台（最簡單）

1. 打開 👉 **[app.pagescms.org](https://app.pagescms.org)**，用 GitHub 帳號登入，選 **ame-museum**
2. 左邊選單：
   - **文章**：新增、修改文章，上傳照片和音樂
   - **分頁**：新增「關於」這類分頁，會出現在導覽列
   - **分類**：新增或修改分類（日記、閱讀、電影、好物⋯），可設定入口圖片、順序、是否放在導覽列
   - **網站設定**：網站名稱、小圖示、字型、首頁封面、顏色、頁尾（封底）、首頁區塊開關、前台所有固定文字、日期格式
   - 刪除分類：進到 **分類** → 點那個分類 → 右上角選單裡的刪除；只想先藏起來就關掉「顯示在導覽列」「顯示在首頁展廳區」
   - 欄位留空就會用預設值，網站不會壞掉
3. 改好按 **Save**，約 2 分鐘後網站自動更新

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

- 網站名稱、字型、顏色、首頁封面、頁尾：後台「網站設定」（存在 `src/data/settings.json`）
- 分類：`src/content/halls/`
- 分頁：`src/content/pages/`
- 後台上傳的檔案：`src/assets/uploads/`
- 檔案太大（超過 25 MB）的影片請放 YouTube，再貼網址
- 範例文章在 `src/content/posts/`，不要的整個資料夾刪掉即可
