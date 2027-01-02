# AME museum

- 後台 👉 https://annieshyu.github.io/ame-museum/preview/ （只有自己看，在這裡直接改）
- 正式網站 👉 https://annieshyu.github.io/ame-museum/

## 後台怎麼用

後台的網站畫面跟正式網站一樣，多了 **Studio**：Mac 在左邊，iPhone 按最下面的 **Studio** 從下面升起。

| 想做的事 | 怎麼做 |
|---|---|
| 改某一區的設定 | Studio 點那一列（Cover、Header、What's new!、article、photography、bookshelf、Footer、資料夾、General）→ 網站跳到那一區並打開設定，改了馬上看得到 |
| 寫文章 | Studio 上面的 **＋ Article**，或資料夾那一列的 **＋** |
| 發照片 | Studio 上面的 **＋ Photos**，或相簿資料夾那一列的 **＋** |
| 改文章、相冊 | 那一列的 **⋯ → Edit**，或直接點網頁上文章的字。都是同一個編輯頁：Mac 在右邊、左邊是預覽；iPhone 從下面升起，上面切 Edit／Preview |
| 文章的其他動作 | **⋯**：Edit、Open page、Hide、Pin、Duplicate、Delete |
| 新增資料夾 | Studio 的 Folders 標題右邊 **＋** |
| 資料夾的其他動作 | 按住 **≡** 拖曳排順序；**⋯**：Open page、Hide、Rename、Duplicate、Delete |
| 資料夾的名稱、出現在哪裡 | 點 **Folders** 標題 → 一張表：改名稱（全站一起變），開關 Cover、Header、Home、Footer（文章資料夾有兩個以上時多 New＝What's new!）。程式在 `src/editor/folders.ts` |
| 首頁的每一區 | Site → Home 那一列的 **⋯**：Hide／Show（只動首頁）、Rename（跟資料夾同一個名字）。跟 Folders 那張表連動。還沒有內容的區也會出現 |
| 存檔 | 會自動存；最下面的 **Save** 可以馬上存：有修改變藍、存好顯示 Saved、沒存到變紅（再按一次） |
| 放上正式網站 | Studio 最上面 **Publish** → 再按一次確認。有修改還沒發佈時顯示 Changes not published |
| 從 iPhone 分享進來（試做中） | Notes 或 Photos 按 Share → **AME** → 打開編輯頁，看過再按 Share |

- 文章刪光了，資料夾還是留在封面、選單、頁尾和搜尋；要拿掉就在 Studio 把資料夾 Hide 或刪掉。
- Hide 的東西正式網站看不到，Studio 裡還在。
- 第一次在一台裝置上改東西時，會請你登入 GitHub 一次。
- iPhone 建議用 Safari 的 **Share > Add to Home Screen** 把後台加到主畫面，登入才不會因為太久沒開被清掉。

## 什麼東西在哪裡

「Studio」欄是在哪裡改，「檔案」欄是它存在 GitHub 的哪個檔案。

### 設定

| 網站上看到的 | Studio | 檔案 |
|---|---|---|
| 網站名稱、Logo 字樣開關 | Site → Header → Site name、Logo | [`src/data/site.json`](src/data/site.json) `title`、[`src/data/theme.json`](src/data/theme.json) `logo`（字樣圖 `public/img/ame-logo.svg`） |
| Header 的排法、高度、底色、透明度、毛玻璃、選單分組名稱、搜尋 | Site → Header | [`src/data/theme.json`](src/data/theme.json) `navLayout`、`navAlign`、`navGap`、`navBg`、`navClear`、`search`、`look.head`；字在 [`src/data/labels.json`](src/data/labels.json) |
| Cover 的排法、背景（照片／純色／霧光）、副標題、標題大小和顏色 | Site → Cover | [`src/data/home.json`](src/data/home.json) `hero` |
| What's new!、article、photography（View、Color、Title、Sort、Max、Card shows、Corners、Autoplay、Speed；photography 另有 Animation、Direction） | Site → Home → 各區 | [`src/data/home.json`](src/data/home.json) `latest`、`all`、`photos`（預設值在 `src/theme-css.ts` 的 `SECTIONS`） |
| Footer 的排法、留白、分隔線、底色、照片、文字、連結、© | Site → Footer | [`src/data/footer.json`](src/data/footer.json) |
| 資料夾的名稱、副標題、介紹、底色、Featured、卡片顯示什麼 | Folders → 資料夾 | [`src/content/halls/`](src/content/halls/)（底色沒選＝跟首頁那一區一樣，`src/site.ts` 的 `pageBg`） |
| 資料夾的順序 | Folders 拖曳 ≡ | [`src/data/nav.json`](src/data/nav.json) |
| 網站簡介、小圖示、瀏覽數（GoatCounter） | General → Site info | [`src/data/site.json`](src/data/site.json) `intro`、`favicon`、`goatcounter` |
| 顏色、字型、內文字、照片說明的樣子、文章頁底色、全站照片圓角、照片色調、Preview、Smooth scroll | General → Theme | [`src/data/theme.json`](src/data/theme.json) `dark`、`titleFont`、`bodyFont`、`articleFont`、`photoText`、`postBg`、`radius`、`photoColor`、`preview`、`smooth` |
| 日期格式、Previous、Next、404 等固定的字 | General → Date & text | [`src/data/labels.json`](src/data/labels.json) |
| 各區自己的字型、大小、顏色、圓角 | 各區的 Style | [`src/data/theme.json`](src/data/theme.json) `look` |

### 資料夾

每個資料夾一個檔案，網址是 `/hall/檔名/`。Studio 新增的資料夾用日期時間當檔名。

| 檔案 | 是什麼 |
|---|---|
| `diary.json` | about AME（翻頁小書 `book`；紙的圖在 `public/img/book/`，翻頁工具在 `public/dflip/`） |
| `article.json` | article |
| `album.json` | 相簿（`album`）：裡面每一篇是一本相冊，內文的照片就是相冊的照片 |

### 文章和相冊

每篇一個資料夾，放在 [`src/content/posts/`](src/content/posts/)，裡面的 `index.md` 是文字和設定。`_template` 是範本，網站上不會顯示。

| 編輯頁上的 | 欄位 |
|---|---|
| 標題、Summary（相冊是 Caption） | `title`、`summary` |
| Folder、Date | `hall`、`date` |
| Cover（照片左下 ☆） | `cover` |
| Tags（點了打開搜尋） | `tags` |
| Featured（放進資料夾頁上面的輪播） | `featured` |
| Video：YouTube、Vimeo，或上傳 MP4／MOV（20MB 以內） | `video` |
| Music、SoundCloud | `audio`、`audioLink` |
| 相冊的 Layout、Slideshow、Show places | `look`、`slideshow`、`hidePlaces` |
| Save draft（只有自己看得到） | `draft` |
| 內文、照片和照片說明 | `index.md` 下半部 |

後台上傳的照片、音檔、影片在 [`src/assets/uploads/`](src/assets/uploads/)。

## 網站是怎麼組成的

用 Astro 做的靜態網站，放在 GitHub Pages。

| 資料夾／檔案 | 是什麼 |
|---|---|
| `src/content/`、`src/data/` | 內容和設定（上面那些表）。後台改的就是這裡 |
| `src/pages/` | 每種頁面長怎樣：首頁、文章、資料夾、相簿、所有文章、找不到頁面（404） |
| `src/layouts/Base.astro` | 每頁共用的外框：頁首、頁尾、配色；手機不能放大縮小（viewport 標籤＋`src/styles/global.css` 的 `touch-action`） |
| `src/components/` | 小零件：文章卡片、輪播（`PostWheel.astro`、`PostGallery.astro`）、`AllArticles.astro`、資料夾頁的文章（`HallPosts.astro`）、相簿牆（`AlbumWall.astro`）、tag、影片、音樂播放器 |
| `src/water.ts` | 封面的水波程式：只有 Cover 的背景選 Photo 時才會跑（現在是 Mist，沒有用到） |
| `src/search.ts`、`src/pages/search.json.ts` | 搜尋（放大鏡）和它用的資料 |
| `src/components/AllPhoto.astro`、`src/push.ts` | 首頁 photography：所有相簿的名單＋大封面，和換照片的動畫（Slide over、Reveal、Push） |
| `src/components/Bookshelf.astro`、`src/bookshelf.ts`、`src/data/books.json` | 書櫃（bookshelf）：版面、抽書動作、書的資料（照順序排）；圖在 `public/img/bookshelf/`，檔名＝書的 `id` |
| `src/components/HomeBooks.astro` | 首頁的書櫃入口：精選的書封面朝外，點了進書櫃 |
| `src/styles/global.css` 的 `@view-transition` | 換頁動畫：舊頁微微縮小淡出、新頁淡入 |
| `src/phone.ts` | 手機版面的判斷：iPhone 直拿＝手機版面；iPhone 橫拿（畫面高 500 以下）＝電腦版面，但頁首用 ≡ 側欄（Ann 12/22）。CSS 寫成 `(max-width: 833px) and (min-height: 501px)` |
| `src/peek.ts` | 點文章時展開的大張預覽（General → Theme → Preview 可關）：左右換篇，往下滑打開成完整文章頁，✕ 或點旁邊關掉 |
| `src/logo-nav.ts` | 首頁往下捲時封面標題縮成左上的網站名稱；封面跟著手指一起往上走，名稱同時縮到左上角（瀏覽器的捲動動畫；名字平常的樣子＝封面上的大名字，捲過封面才換成小名字；按上一頁回來會回到原本位置，見 `src/layouts/Base.astro`） |
| `src/smooth.ts` | 電腦上的平滑捲動 |
| `src/snap.ts` | 首頁一區一個畫面（電腦滾輪換區；手機用 `index.astro` 裡的吸附樣式：每區剛好一個畫面高、頁面不會被拉過頭彈回） |
| `src/site.ts` | 讀設定、補預設值、原本的顏色 |
| `src/tone.ts` | 首頁有底色的區塊：往下捲時整個畫面慢慢換成那一區的顏色 |
| `src/styles/global.css` 最上面的字級表（`--fs-*`、`--fw-*`） | 全站每一種字的大小和粗細只寫在這裡（頁面標題、區塊標題、文章標題、簡介、日期、小標、內文）；照片說明是 `src/theme-css.ts` 的 `--pt-*`；字型是 Outfit＋中文 Noto Sans TC，載入網址在 `src/theme-css.ts` 的 `googleFonts` |
| `src/editor/editor.css` 最上面（`--es-*`） | Studio 的字級，一共五種 |
| `src/work-label.mjs` | 照片作品標籤的格式：英文名稱斜體、中文名稱加〈〉、後面接年份（網站和 Studio Preview 共用；存的內容不變） |
| `src/theme-css.ts` | 把顏色設定變成網頁的 CSS；滑桿 % 的範圍和換算（網站和後台共用） |
| `src/social.ts` | 頁尾小圖示（照網址認出 Instagram、YouTube…） |
| `src/colors.ts` | 100 種常用色（選色時的「常用色」） |
| `src/editor/` | 後台的編輯程式，只放進後台，正式網站沒有（後台側欄 `side.ts`、「資料夾」清單 `nav.ts`、文章和相冊的編輯頁 `compose.ts`、內文 `article.ts`、每一項的設定 `panels.ts`、發佈列和登入 `ui.ts`） |
| `.github/workflows/deploy.yml` | 每次存檔後自動建好後台和正式網站（約 1 分鐘）；保留最近 2 天的舊檔，開著的舊網頁不會跑版 |
| `.github/workflows/publish.yml` | 按 Publish 時，把後台的樣子複製到正式網站 |
| `.github/workflows/share.yml`、`tools/share-in.mjs`、`src/pages/share.txt.ts` | 舊的 iPhone 分享捷徑用的；新捷徑確認可用後刪 |
| `tools/*-check.cjs` | 交付前跑的自動檢查，一支檢查一件事，用假登入、不會存到 GitHub。網址和設定統一在 `tools/check-env.cjs` |
| `tools/check.cjs` | `npm run check:all` 全部跑完、印白話總表；`check:studio`、`check:panel`、`check:buttons`、`check:save`、`check:compose`、`check:cover`、`check:views`、`check:links`、`check:shelf` 只跑一組 |
| `tools/check-site.cjs`、`tools/fixtures/` | 檢查用的暫存網站和示範文章、相簿、小圖：只放進暫存資料夾，不會出現在網站上 |
| `tools/check-self.cjs` | `npm run check:self` 反測試：故意弄壞一處，看檢查抓不抓得到 |
| `tools/check-size.cjs` | `npm run check:size` 查容量，超過 800 MB 會提醒 |
| `AGENTS.md`、`CLAUDE.md`、`.claude/` | 給 Claude 看的工作規則、分區規則、固定流程和權限 |

後台存檔會存到 GitHub 的 `main`；按 Publish 會把 `main` 複製到 `live`，正式網站就是 `live` 的樣子。

## 初學者訣竅

- 欄位留空不會壞，網站會用預設值。
- 照片限 JPG、PNG、WebP、GIF，20MB 以內，太大的會自動縮小。iPhone 照片無法上傳時，到 **Settings > Camera > Formats** 改成 **Most Compatible**。
- 也可以在 GitHub 網頁上直接改檔案：點檔案 → 右上角鉛筆 ✏️ → **Commit changes**。效果和後台存檔一樣。
- 改壞了不用怕，所有修改都有紀錄，可以請 Claude 幫你還原。
