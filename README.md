# AME museum

- 後台 👉 https://annieshyu.github.io/ame-museum/preview/ （只有自己看，在這裡直接改）
- 正式網站 👉 https://annieshyu.github.io/ame-museum/
- 色票 👉 https://annieshyu.github.io/ame-museum/preview/colors/

## 後台怎麼用

後台就是網站本身，只是多了編輯功能。正式網站的訪客看不到任何編輯按鈕。

| 想做的事 | 怎麼做 |
|---|---|
| 改文字 | 長按那段字 → 直接打字 → 鍵盤的 ✓ 或「完成」 |
| 換照片 | 打開那一區的設定 → 照片 |
| 改詳細設定 | 點區塊右上角的 **⋮**：Mac 從右邊滑出、iPhone 從下面升起；按 ✕、點旁邊或往下拉就關 |
| 改整個網站的設計 | 導覽列右邊的 **⋮** →「設計」：配色／字型／版型／網站資料 |
| 整理分類和分頁（像資料夾） | 導覽列右邊的 **資料夾按鈕** →「選單」側欄：最下面 **＋ 新增**、長按名字改名、按住再拖排順序、拖到另一項上面（藍框）＝放進去當子分頁、往左拖＝拿出來。網站上只顯示最後的樣子，隱藏的只在側欄裡（變淡） |
| 換順序 | 按住那一列（或分類卡、首頁區塊的 ⋮）不放再拖，藍線＝會放在這裡 |
| 隱藏／複製／刪除 | 在「選單」側欄往左滑那一列（Mac 按右鍵）→ 👁︎ 隱藏、⧉ 複製、🗑 刪除；刪錯了按下面的「復原」（到下一個動作前都可以按） |
| 導覽列連結的位置 | Mac：按住整排連結左右拖，黃色線吸附「緊接名稱／置中／靠右」；iPhone：按住網站名稱左右拖 |
| 大小、程度（圓角、文字大小、高度…） | 滑桿，旁邊顯示 %，每 5% 一格；「原本」回到預設 |
| 新增文章 | 「All articles」或分類頁標題旁的 **＋**（在分類頁新增的會直接歸到那個分類） |
| 新增分類（首頁） | 首頁「Categories」標題旁的 **＋** |
| 首頁加一區、換順序、刪掉 | 首頁最下面 **＋ 新增區塊**（文章／分類／文字／照片／影片）；按住每區的 ⋮ 上下拖；⋮ 裡最下面「刪除這一區」（可以復原） |
| 改文章內文 | 長按內文 → 下面出現工具列（標題、粗體、引用、清單、連結、插入照片）→ 完成 |
| 發佈到正式網站 | 畫面下方的 **發佈** → 再按一次確認 |

- 改完會立刻顯示，背景自動存檔；下方小字顯示「儲存中／已儲存」。
- 灰掉、有小標籤的東西（例如「先不公開」「已隱藏」）只有後台看得到。
- 點文章會先從卡片展開成大張預覽（點旁邊縮回）；要改那篇文章，按預覽右上角的 ↗ 打開完整頁面。
- 第一次在一台裝置上改東西時，會請你登入 GitHub 一次（照畫面三步驟做），之後這台裝置就不用再登入。
- iPhone 建議用 Safari 的 **Share > Add to Home Screen** 把後台加到主畫面，登入才不會因為太久沒開被清掉。

## 什麼東西在哪裡

「後台」欄是在網站上怎麼改，「檔案」欄是它存在 GitHub 的哪個檔案。點檔案名稱可以直接打開。

### 整個網站共用（導覽列 ⋮ →「設計」）

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 網站名稱（左上角、瀏覽器分頁標題） | 長按左上角名稱 | [`src/data/site.json`](src/data/site.json) `title` |
| 網站簡介（分享連結時顯示） | 設計 → 網站資料 | [`src/data/site.json`](src/data/site.json) `intro` |
| 網站小圖示 | 設計 → 網站資料 | [`src/data/site.json`](src/data/site.json) `favicon`，沒設定時用 `public/favicon.svg` |
| 外觀（跟著裝置／永遠淺色／永遠深色） | 設計 → 配色 | [`src/data/theme.json`](src/data/theme.json) `mode` |
| 顏色：整頁背景、文字、連結和按鈕、卡片背景、說明小字（淺色、深色各一組） | 設計 → 配色：點右邊色塊選色，網站上用到的地方會閃橘色 | [`src/data/theme.json`](src/data/theme.json) `light`、`dark`；沒選的用 `src/site.ts` 的 `BASE_COLORS` |
| 標題字型、內文字型 | 設計 → 字型 | [`src/data/theme.json`](src/data/theme.json) `titleFont`、`bodyFont` |
| 導覽列：排法（名稱左連結右／置中兩行／只有選單鈕／只有 Logo）、連結位置、手機上名稱位置、毛玻璃、在封面上透明 | 設計 → 版型 → 導覽列 | [`src/data/theme.json`](src/data/theme.json) `navLayout`、`navAlign`、`brandAlign`、`navBg`、`navClear` |
| 選單：打開的樣子、文字大小（%）、子分頁先收起來 | 設計 → 版型 → 選單 | [`src/data/theme.json`](src/data/theme.json) `menuStyle`、`menuSize`、`menuCollapse` |
| 選單按鈕的朗讀文字（畫面上看不到） | 設計 → 版型 → 選單 | [`src/data/labels.json`](src/data/labels.json) `menu` |
| 卡片圓角（%） | 設計 → 版型 → 卡片 | [`src/data/theme.json`](src/data/theme.json) `radius` |
| 搜尋（放大鏡）：開關、放在導覽列／選單裡、提示字 | 設計 → 版型 → 搜尋 | [`src/data/theme.json`](src/data/theme.json) `search`、`searchPos`；字在 [`src/data/labels.json`](src/data/labels.json) `search`、`quickLinks`、`noResults` |
| 點文章先展開預覽、平滑捲動 | 設計 → 版型 → 整頁 | [`src/data/theme.json`](src/data/theme.json) `preview`、`smooth` |
| 瀏覽數（GoatCounter 代碼、「views」字樣） | 設計 → 網站資料 | [`src/data/site.json`](src/data/site.json) `goatcounter`、[`src/data/labels.json`](src/data/labels.json) `views` |
| 日期顯示方式 | 設計 → 網站資料 | [`src/data/labels.json`](src/data/labels.json) `dateFormat` |
| 導覽列和選單的順序、子分頁 | 「選單」側欄（按住拖） | [`src/data/nav.json`](src/data/nav.json)（`items` 依序排，`children` 是子分頁） |
| 隱藏的分類／分頁 | 「選單」側欄左滑 → 👁︎ | 分類 `src/content/halls/*.json` 的 `nav`；分頁 `src/content/pages/*/index.md` 的 `draft` |
| All articles、Home、Previous、Next、分類沒文章時的話 | 長按那段字 | [`src/data/labels.json`](src/data/labels.json) |

### 首頁

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 封面大標題、副標題 | 長按那段字 | [`src/data/home.json`](src/data/home.json) `hero.title`、`hero.subtitle` |
| 封面照片 | 封面 ⋮ → 封面圖片 | [`src/data/home.json`](src/data/home.json) `hero.image`，沒設定時用 `src/assets/hero.jpg` |
| 封面：背景（照片／純色、底色、圖片變暗 %）、文字（顏色、標題大小 %、上下位置、左右對齊）、版面（高度 %、往下箭頭） | 封面 ⋮ | [`src/data/home.json`](src/data/home.json) `hero` |
| 封面：顯示封面、水波互動、平常的微波 %、波紋大小 %、平靜下來的速度 % | 封面 ⋮ → 版面、水波 | [`src/data/home.json`](src/data/home.json) `hero.show`、`hero.water`、`hero.idle`、`hero.ripple`、`hero.calm` |
| 封面下面有哪些區、上下順序 | 最下面「＋ 新增區塊」；按住每區的 ⋮ 拖曳 | [`src/data/home.json`](src/data/home.json) `blocks`（`latest`＝What's new!、`halls`＝分類區；自己加的區設定寫在區塊裡） |
| 分類區標題、「articles」字樣 | 長按那段字 | [`src/data/home.json`](src/data/home.json) `halls.title`、`halls.countText` |
| 分類區：顯示、隱藏沒文章的分類、顯示文章數量、卡片大小 % | 分類區標題旁 ⋮ | [`src/data/home.json`](src/data/home.json) `halls` |
| What's new!標題、「See all」字樣 | 長按那段字 | [`src/data/home.json`](src/data/home.json) `latest.title`、`latest.moreText` |
| What's new!：放哪些文章、最多幾篇、輪盤或格子、一次看到幾篇、滑動時兩旁縮小 %、自動換下一篇和秒數、影片自動播放、封面照片、分類和日期、簡介、排序（發布時間／瀏覽數／自訂） | What's new!標題旁 ⋮ | [`src/data/home.json`](src/data/home.json) `latest`（輪盤程式在 `src/components/PostWheel.astro`） |
| 文字區、照片區、影片區 | 長按字；⋮ 換照片、上傳影片或貼 YouTube | [`src/data/home.json`](src/data/home.json) `blocks` 裡那一區 |

### 分類

每個分類一個檔案，放在 [`src/content/halls/`](src/content/halls/)。新增的分類用日期時間當檔名。

| 網站上看到的 | 後台 | 欄位 |
|---|---|---|
| 名稱、上方小字 | 長按分類卡上的字 | `name`、`en` |
| 首頁上的順序 | 按住分類卡的 ⋮ 拖曳 | `order`（導覽列的順序另外存在 `src/data/nav.json`） |
| 入口圖片、沒圖片時的底色 | 分類卡 ⋮ | `cover`、`tint` |
| 放在首頁 | 分類卡 ⋮ | `home` |
| 放在導覽列（隱藏／顯示） | 「選單」側欄，左滑 → 👁︎ | `nav` |
| 刪除 | 分類卡 ⋮ → 刪除（按兩次） | 整個檔案 |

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

### 文章

每篇文章一個資料夾，放在 [`src/content/posts/`](src/content/posts/)，資料夾裡的 `index.md` 是文字，旁邊放這篇的照片、短片、音檔。文章依日期排列（新的在前）。

| 文章裡看到的 | 後台 | 欄位 |
|---|---|---|
| 標題、一句話簡介 | 長按那段字 | `title`、`summary` |
| 最上方大圖（也是卡片圖） | 文章設定 → 封面照片 | `cover` |
| 內文、內文照片 | 長按內文；點內文照片可換 | `index.md` 下半部 |
| 日期、分類、先不公開 | 文章標題旁 ⋮ | `date`、`hall`、`draft` |
| YouTube、Vimeo 影片、上傳的短片（MP4／MOV，25MB 以內；首頁卡片上自動靜音播放） | 文章標題旁 ⋮ → 影片、上傳影片 | `video` |
| 音樂（上傳音檔或 SoundCloud 網址） | 文章標題旁 ⋮ → 音樂 | `audio`、`audioLink` |
| 刪除 | 文章標題旁 ⋮ → 刪除（按兩次） | 整個資料夾 |

`_template` 是範本，網站上不會顯示。

### 分頁

像「關於我」這種獨立頁面，每頁一個資料夾，放在 [`src/content/pages/`](src/content/pages/)，會出現在導覽列。標題、封面、內文的改法和文章一樣；順序、子分頁、隱藏、複製、刪除都在「選單」側欄裡做。

### 頁尾（網頁最下面）

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 頁尾文字、最下面一行 | 長按那段字 | [`src/data/footer.json`](src/data/footer.json) `text`、`copyright` |
| 內容：頁尾文字／分類連結／最下面一行 開關、自己加的連結（`extraLinks`）、顯示成圖示（`icons`） | 頁尾 ⋮ → 內容 | [`src/data/footer.json`](src/data/footer.json) |
| 版面：排法（置左／置中／左右兩邊）、上下留白 %、文字大小 %、上方分隔線 | 頁尾 ⋮ → 版面 | [`src/data/footer.json`](src/data/footer.json) `layout`、`space`、`size`、`line` |
| 外觀：背景圖片、圖片變暗 %、底色、文字顏色、連結顏色 | 頁尾 ⋮ → 外觀 | [`src/data/footer.json`](src/data/footer.json) `image`、`dim`、`color`、`textColor`、`linkColor` |

### 照片和音檔

| 東西 | 位置 |
|---|---|
| 後台上傳的照片、音檔、影片 | [`src/assets/uploads/`](src/assets/uploads/) |
| 範例文章的照片、短片、音檔 | 各自文章的資料夾裡 |

## 網站是怎麼組成的

| 資料夾／檔案 | 是什麼 |
|---|---|
| `src/content/`、`src/data/` | 內容和設定（上面那些表）。後台改的就是這裡 |
| `src/pages/` | 每種頁面長怎樣：首頁、文章、分類、分頁、所有文章 |
| `src/layouts/Base.astro` | 每頁共用的外框：導覽列、頁尾、配色 |
| `src/components/` | 小零件：文章卡片、文章輪盤（`PostWheel.astro`）、影片、音樂播放器 |
| `src/water.ts` | 首頁封面的水波 |
| `src/search.ts`、`src/pages/search.json.ts` | 搜尋（放大鏡）和它用的資料 |
| `src/peek.ts` | 點文章時展開的大張預覽 |
| `src/logo-nav.ts` | 導覽列「只有 Logo」排法（封面標題縮成 Logo、分類從下面出現） |
| `src/smooth.ts` | 電腦上的平滑捲動 |
| `src/site.ts` | 讀設定、補預設值、原本的顏色 |
| `src/theme-css.ts` | 把顏色設定變成網頁的 CSS；滑桿 % 的範圍和換算（網站和後台共用） |
| `src/social.ts` | 頁尾小圖示（照網址認出 Instagram、YouTube…） |
| `src/colors.ts` | 100 種常用色（選色時的「常用色」和色票頁都用它） |
| `src/editor/` | 後台的編輯程式，只放進後台，正式網站沒有（手勢規則在 `gesture.ts`，「選單」側欄在 `nav.ts`，各區的 ⋮ 設定在 `panels.ts`） |
| `.github/workflows/deploy.yml` | 每次存檔後自動建好後台和正式網站（約 1 分鐘） |
| `.github/workflows/publish.yml` | 按「發佈」時，把後台的樣子複製到正式網站 |

後台存檔會存到 GitHub 的 `main`；按「發佈」會把 `main` 複製到 `live`，正式網站就是 `live` 的樣子。

## 初學者訣竅

- 欄位留空不會壞，網站會用預設值。
- 照片限 JPG、PNG、WebP、GIF，20MB 以內，太大的會自動縮小。iPhone 照片無法上傳時，到 **Settings > Camera > Formats** 改成 **Most Compatible**。
- 也可以在 GitHub 網頁上直接改檔案：點檔案 → 右上角鉛筆 ✏️ → **Commit changes**。效果和後台存檔一樣。
- 改壞了不用怕，所有修改都有紀錄，可以請 Claude 幫你還原。
- 舊後台 Pages CMS（app.pagescms.org，設定檔 `.pages.yml`）暫時還在，確認新後台好用後會移除。
