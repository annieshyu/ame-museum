---
paths:
  - "src/pages/**"
  - "src/components/**"
  - "src/layouts/**"
  - "src/styles/**"
  - "src/*.ts"
---

# 改網站前台的規則

- 前台英文為主，用一般的詞。
- 風格簡約低調。版面結構參考 Vogue，瀏覽和動畫參考 Apple 官網。
- Mac 橫式、iPhone 直式是同一個概念，一起改。
- 每個區塊上下留白一樣、左右留白一樣；量字和照片本身，用截圖量像素，不用眼睛看。
- 顏色、圓角、字級用網站現有的設定，不另外寫死。
- 圖片的替代文字、出處是選填；用別人的照片或音樂要填出處。
- 改完照改的地方跑：Cover `npm run check:cover`、首頁文章區 `check:views`、選單和頁尾 `check:links`。
