# AME museum

- 後台 👉 https://annieshyu.github.io/ame-museum/preview/ （只有自己看，在這裡直接改）
- 正式網站 👉 https://annieshyu.github.io/ame-museum/

## 後台怎麼用

後台的網站畫面跟正式網站一模一樣；所有後台的東西都在 **後台側欄**（Mac 在左邊、iPhone 按最下面的「後台」從下面升起）。像 Notion 的側欄一樣操作。

| 想做的事 | 怎麼做 |
|---|---|
| 改某一項的設定 | 側欄點那一列 → 設定從右邊滑出（iPhone 從下面升起），網站露在旁邊，改了馬上看得到；按 ✕ 關；iPhone 按左上「‹ 後台」回到清單 |
| 改文字 | 設定裡的文字欄位；文章在編輯頁改（點文章的字就會打開） |
| 換照片 | 那一項的設定 → 照片（點網站上的照片不會跳出選照片） |
| 側欄怎麼分 | 六組，照網站由上到下，每個東西只出現一次：**頁首**（頁首樣式、選單〔只有選單鈕排法才出現〕、搜尋）｜**首頁**（封面、捲動方式）｜**資料夾**（What's new! 和每個資料夾，一份清單）｜**頁尾**（頁尾內容、頁尾樣式）｜**外觀**（配色、字型、圓角）｜**設定**（網站資料、瀏覽方式） |
| 首頁有哪些區、順序 | 首頁由上到下＝封面 → 側欄「資料夾」清單的順序。資料夾要不要出現在首頁：資料夾設定 → 顯示 → 首頁。清單拖一次順序，頁首選單、首頁、頁尾一起變 |
| 出現在哪裡 | 每個資料夾自己的設定 → 顯示：頁首選單／首頁／頁尾 三個開關（側欄的眼睛＝三個地方一起隱藏／顯示） |
| 資料夾 | 側欄「資料夾」：點一下＝設定、▶ 展開子資料夾、點兩下名字＝改名、拖曳排順序（拖到另一個上變藍框＝放進去、往左拖＝拿出來）、滑鼠移上去有 眼睛 ⋯、右鍵＝設定／打開／在裡面新增資料夾／重新命名／隱藏／複製／刪除；最下面「新增資料夾」。iPhone：按住一列＝選單 |
| 隱藏的東西 | 網站上不出現（跟正式網站一樣）；側欄裡還在，變淡，點眼睛就顯示 |
| 新增文章 | 側欄「資料夾」點那個資料夾 → 內容 →「＋ 新增文章」（先不公開，寫好再到文章設定打開） |
| 改這篇文章 | 打開那篇文章後，側欄最上面多一組「文章」 |
| 從 iPhone 分享進來（試做中） | Notes 或 Photos 按 Share → **AME** → 直接打開後台的編輯頁，看過、改過再按 Share。捷徑由 `tools/share-shortcut.py` 產生，`src/editor/share.ts` 打開。舊捷徑還在用的時候留著（新的裝好後刪）：`.github/workflows/share.yml`、`tools/share-in.mjs`、`src/pages/share.txt.ts` |
| 編輯頁（文章和相冊只在這裡改） | Studio 裡的一頁：Mac 在右邊、iPhone 從下面升起，網站就是預覽（iPhone 按 Preview 看整頁）。Studio 上面的 ＋ Article／＋ Photos、資料夾的 ＋、文章的 ⋯ → Edit、在網頁上點文章的字，都打開同一頁；最上面切 Album／Photo（文章是 Article／Photo）。程式 `src/editor/compose.ts`、內文 `src/editor/article.ts` |
| 文章、相冊的 tag；相冊的封面、排法、輪播、地點 | 編輯頁的 Tags；照片左下的 ☆、Layout、Slideshow、Show places。存在文章檔案的 `tags`、`cover`、`look`、`slideshow`、`hidePlaces`；tag 顯示 `src/components/Tags.astro`，點了打開搜尋 `src/search.ts` |
| 改文章內文 | 按住內文約半秒 → 下面出現工具列（標題、粗體、引用、清單、連結、插入照片）→ 完成 |
| 大小、程度（圓角、文字大小、高度…） | 滑桿，旁邊顯示 %，每 5% 一格；「原本」回到預設 |
| 發佈到正式網站 | 側欄最上面 **Publish** → 再按一次確認；有修改還沒發佈時，上面會出現藍點和 Changes not published（發佈時會保留最近 2 天的舊檔，開著的舊網頁不會跑版；`.github/workflows/deploy.yml`） |

- 沒有公開文章的資料夾不列在選單和頁尾的 article 下面，放了文章就自動出現（Studio 側欄一直看得到）。檢查：`tools/folder-links-check.cjs`。
- 側欄和設定面板最下面有 **Save**：有修改變藍、存好顯示 Saved、沒存到變紅（再按一次）。檢查：`tools/save-button-check.cjs`。
- 改完會立刻顯示，背景自動存檔（先記在這台裝置，沒存完就關掉也會在下次打開時補存；檢查：`tools/save-check.cjs`）；側欄最上面顯示「存檔中／已存・網站更新中／已是最新」。
- Mac 上側欄可以按 « 收起，左下角「後台 »」再打開。
- 先不公開的文章：網站上變淡、有「先不公開」小標籤（才能點進去寫），正式網站看不到。
- 第一次在一台裝置上改東西時，會請你登入 GitHub 一次（照畫面步驟做），之後這台裝置就不用再登入。
- iPhone 建議用 Safari 的 **Share > Add to Home Screen** 把後台加到主畫面，登入才不會因為太久沒開被清掉。

## 什麼東西在哪裡

「後台」欄是在網站上怎麼改，「檔案」欄是它存在 GitHub 的哪個檔案。點檔案名稱可以直接打開。

### 整個網站共用（側欄「頁首」「外觀」「設定」）

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 網站名稱（左上角、瀏覽器分頁標題、分享連結；分享時的封面＝文章封面，其他頁＝首頁封面） | 設定 → 網站資料 | [`src/data/site.json`](src/data/site.json) `title` |
| 網站簡介（分享連結時顯示） | 設定 → 網站資料 | [`src/data/site.json`](src/data/site.json) `intro` |
| 網站小圖示 | 設定 → 網站資料 | [`src/data/site.json`](src/data/site.json) `favicon`，沒設定時用 `public/favicon.svg` |
| 顏色：整頁背景、文字、連結和按鈕、卡片背景、說明小字（只有一組，固定深色，不跟著裝置切換） | 外觀 → 配色：點右邊色塊選色，網站上用到的地方會閃橘色 | [`src/data/theme.json`](src/data/theme.json) `dark`；沒選的用 `src/site.ts` 的 `BASE_COLORS` |
| 照片顏色：網站上的照片、影片一起變淡（封面不變）（降低彩度、稍微提亮，不會變灰） | 外觀 → 配色 → 照片顏色 | [`src/data/theme.json`](src/data/theme.json) `photoColor`（`src/theme-css.ts` 的 `photoFilter`） |
| 標題字型、內文字型 | 外觀 → 字型 | [`src/data/theme.json`](src/data/theme.json) `titleFont`、`bodyFont` |
| 文章內文的字、照片說明的樣子（文章、相簿、點開照片、首頁照片） | General → Theme → Article font、Photo text | [`src/data/theme.json`](src/data/theme.json) `articleFont`、`photoText`（選項和樣子在 `src/theme-css.ts` 的 `readingCss`、`PHOTO_TEXT`） |
| 頁首：排法（名稱左連結右／置中兩行／只有選單鈕／只有 Logo）、連結位置、資料夾間距 %（`navGap`）、毛玻璃、在封面上透明。每一種排法：首頁往下捲時封面大標題都會縮成左上的網站名稱（`src/logo-nav.ts`） | 頁首 → 頁首樣式（iPhone 名稱左連結右排法是兩排：上排名稱置中、搜尋在右，下排資料夾平均分開；`src/layouts/Base.astro`） | [`src/data/theme.json`](src/data/theme.json) `navLayout`、`navAlign`、`brandAlign`、`navBg`、`navClear` |
| 選單：打開的樣子、文字大小（%）、子分頁先收起來 | 頁首 → 選單（排法是「只有選單鈕」時才有） | [`src/data/theme.json`](src/data/theme.json) `menuStyle`、`menuSize`、`menuCollapse` |
| 選單按鈕的朗讀文字（畫面上看不到） | 頁首 → 選單（排法是「只有選單鈕」時才有） | [`src/data/labels.json`](src/data/labels.json) `menu` |
| 卡片圓角（%） | 外觀 → 圓角 | [`src/data/theme.json`](src/data/theme.json) `radius` |
| 搜尋（放大鏡）：開關、放在頁首／選單裡、提示字 | 頁首 → 搜尋 | [`src/data/theme.json`](src/data/theme.json) `search`、`searchPos`；字在 [`src/data/labels.json`](src/data/labels.json) `search`、`quickLinks`、`noResults` |
| 點文章先展開預覽、平滑捲動、首頁一區一個畫面 | 設定 → 瀏覽方式（預覽、平滑捲動）；首頁 → 捲動方式（一區一個畫面） | [`src/data/theme.json`](src/data/theme.json) `preview`、`smooth`、`snap` |
| 瀏覽數（GoatCounter 代碼） | 設定 → 網站資料（代碼 annieshyu；次數不顯示在網站上，後台「看瀏覽數 ↗」打開 GoatCounter 統計；填了代碼排序才有「瀏覽數」；畫廊、輪盤、三欄錯落都能照瀏覽數排〔三欄錯落在 `src/components/PostColumns.astro`〕） | [`src/data/site.json`](src/data/site.json) `goatcounter` |
| 日期顯示方式 | 設定 → 網站資料 | [`src/data/labels.json`](src/data/labels.json) `dateFormat` |
| 頁首和選單的順序、子頁面 | 側欄「資料夾」（拖曳） | [`src/data/nav.json`](src/data/nav.json)（`items` 依序排，`children` 是子資料夾；`@latest`＝What's new! 排在第幾個） |
| 隱藏的頁面 | 側欄「資料夾」眼睛（頁首選單、首頁、頁尾一起） | `src/content/halls/*.json` 的 `nav` |
| All articles、Home、Previous、Next、頁面沒文章時的話 | 按住那段字約半秒 | [`src/data/labels.json`](src/data/labels.json) |

### 首頁

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 封面大標題、副標題（副標題空白＝不顯示） | 側欄「首頁 → 封面」→ 文字 | [`src/data/home.json`](src/data/home.json) `hero.title`、`hero.subtitle` |
| 封面照片 | 側欄「首頁 → 封面」→ 封面圖片 | [`src/data/home.json`](src/data/home.json) `hero.image`，沒設定時用 `src/assets/hero.jpg` |
| 封面：背景（照片／純色、底色、圖片變暗 %）、文字（顏色、標題大小 %、上下位置、左右對齊）、版面（高度 %、往下箭頭） | 側欄「首頁 → 封面」 | [`src/data/home.json`](src/data/home.json) `hero` |
| 封面名稱：名稱用後台的標題字型（和左上角同一種）、文字顏色、淡淡的在後面（不模糊，太寬自動縮小）。往下捲時名稱縮成左上角的網站名稱 | 側欄「首頁 → 封面」→ 文字 → 文字顏色、標題大小 | [`src/data/home.json`](src/data/home.json) `hero.textColor`（版面在 `src/pages/index.astro` 的 `.name-back`；捲動在 `src/logo-nav.ts`） |
| 封面分類：名稱下面直排，跟頁首同一份清單、同順序；往下捲時一個一個飛回頁首自己的位置（大字排好再縮小，不糊、不跳） | 側欄「首頁 → 封面」→ 封面分類（開關）；順序在側欄「資料夾」 | [`src/data/home.json`](src/data/home.json) `hero.about`（樣子在 `src/pages/index.astro` 的 `.cover-nav`，飛回頁首在 `src/logo-nav.ts`） |
| 頁尾連結：about AME 這類小書自己一項，放文章的分類（dear diary、reviews）收進 All articles 下面當小項，大項橫排置中；© 那行上下不留多的空白 | 側欄「頁尾」；分類要不要出現＝資料夾設定 → 顯示 → 頁尾；All articles 字樣長按就能改 | `src/site.ts` 的 `footGroups`，樣子在 `src/layouts/Base.astro` 的 `.footer-links`、`.fsub` |
| 全站按鈕的點擊效果（按下去瞬間往下沉一點、變暗一點，放開平順回來不彈；「啵」一聲＋iPhone 輕震）。文章卡片、照片、內文連結、後台不套用；名稱和分類在 iPhone 點或長按不反白、不跳複製選單 | 沒有設定 | `src/press.ts`，聲音 `public/sounds/press.mp3`（Mixkit 免費音效 Liquid bubble 剪 0.075 秒） |
| 滑過換色（只有 Mac）：頁首、封面、頁尾的分類和搜尋平常 55%，滑到的那個 0.3 秒亮到全亮；iPhone 維持原本 | 沒有設定 | `src/layouts/Base.astro` 最後的「滑過換色」、首頁在 `src/pages/index.astro`（`--nav-dim`） |
| 封面：顯示封面、水波互動、平常的水滴 %、波紋大小 %、平靜下來的速度 %（水波程式 `src/water.ts`） | 側欄「首頁 → 封面」→ 版面、水波 | [`src/data/home.json`](src/data/home.json) `hero.show`、`hero.water`、`hero.idle`、`hero.ripple`、`hero.calm` |
| 文章頁：標題靠左、照片和頁首同寬、兩張照片放同一段＝並排（iPhone 上下排）、照片後面只有斜體的一段＝圖說；底色跟它的資料夾一樣（米色），頁首頁尾不變 | Studio → General → Post background（選了＝全部文章頁另外用這個顏色，空白＝跟資料夾一樣）；文章內容在後台點一下就能打字（下方工具列：標題 粗體 斜體 引言 清單 照片 並排 連結；點照片：換照片 圖說 上下移 刪除） | `src/pages/posts/[id].astro`（底色 [`src/data/theme.json`](src/data/theme.json) `postBg`）；編輯在 `src/editor/body.ts`、`src/editor/text.ts` |
| 文章最後：頁尾顏色的一整塊，Previous 上一篇＋大大的 Next 下一篇（標題、兩行內文、封面）；到底再往下拉＝下一篇、到頂再往下拉＝上一篇（整頁被拉動，圓圈畫滿就換篇，放開彈回）；右下角 Top 鈕 | Previous、Next 字樣在後台長按就能改 | `src/pages/posts/[id].astro` 的 `.endband`；拉和 Top 鈕在 `src/pull.ts` |
| 封面下面有哪些區、上下順序、隱藏 | 側欄「資料夾」：拖曳、眼睛；資料夾設定 → 顯示 → 首頁 | [`src/data/home.json`](src/data/home.json) `blocks`（`latest`＝What's new!；`hall` 有填的 posts 區＝那個資料夾的一區，標題＝資料夾的名字） |
| What's new! 標題 | 側欄「資料夾 → What's new!」 | [`src/data/home.json`](src/data/home.json) `latest.title` |
| 樣子：畫廊（超大標題，永遠一行；電腦上剛好和頁首同寬〔「AME museum」到搜尋圖示〕，手機和頁首連結同寬〔「about AME」到「reviews」〕；「標題後面的照片」可關掉〔`titlePhoto`〕；`src/components/PostGallery.astro`）。下面一排卡片用 `PostWheel.astro` 的 `look="gallery"`：每張固定大小，照片不管橫直都裁成固定比例（電腦 16:9、手機 3:4）；說明＝主題 · 日期／標題／一行簡介（跟 All articles 同一種）；電腦整排和頁首同寬、第二張露約 1/3，手機第二張露約 1/5；照片間距電腦用全站的 `--photo-gap`（40px，`src/styles/global.css`）；電腦留白跟 All articles 一樣約 51px（`src/pages/index.astro`）。輪盤用 Embla Carousel（loop、Autoplay、WheelGestures：整區任何位置觸控板左右滑都換篇；滑鼠拖、手指滑）。其他樣子：三欄錯落（`src/components/PostColumns.astro`）、輪盤、格子。目前 what's new! 是畫廊 | 側欄「資料夾」點那一個 → 樣子 | [`src/data/home.json`](src/data/home.json) 每一區的 `layout` |
| （手機、一區一個畫面時，輪盤卡片幾乎滿版、拉長到畫面底，`src/pages/index.astro`）What's new! 和每個主題分區：放哪些文章、最多幾篇、輪盤或格子、一次看到幾篇、滑動時兩旁縮小 %、自動換下一篇和秒數、影片自動播放、封面照片、分類和日期、簡介、排序（發布時間／瀏覽數／自訂） | 側欄「首頁」點那一區 | [`src/data/home.json`](src/data/home.json) `latest`（輪盤程式在 `src/components/PostWheel.astro`） |

### 頁面

以前的「分類」和「分頁」合成一種：**頁面**。每一頁一個檔案，放在 [`src/content/halls/`](src/content/halls/)，網址是 `/hall/檔名/`。新增的頁面用日期時間當檔名。設定在側欄「資料夾」點那一頁（不管從哪裡點進來都是同一個設定）。

| 網站上看到的 | 後台 | 欄位 |
|---|---|---|
| 名稱、上方小字、介紹 | 頁面設定 → 文字 | `name`、`en`、`intro` |
| 放不放文章、這一頁的文章清單、＋ 新增文章 | 頁面設定 → 文章 | `posts`（文章歸哪一頁在文章的 `hall`） |
| 點進資料夾看到的文章排法：三欄錯落（跟首頁那一區同一個樣子，手機兩欄，`src/components/PostColumns.astro`；頁面本身在 `src/pages/hall/[hall].astro`） | — | — |
| 做成一本小書（3D 真的一張一張翻：封面＋29 張手撕紙，中間暗紅縫線；左右圓形箭頭翻頁；內頁目前空白） | about AME 專屬（其他資料夾沒有這個選項，後台沒有設定） | `book`（紙的圖 `public/img/book/`：c＝封面、f＝正面、b＝背面；翻頁工具 DearFlip 在 `public/dflip/`，改過的地方寫在那裡的 README；樣子在 `src/pages/hall/[hall].astro`） |
| 頁首（隱藏／顯示；關掉頁首選單不影響頁尾） | 資料夾設定 → 顯示 → 頁首選單 | `nav` |
| 首頁分區（放這一頁的文章） | 頁面設定 → 出現在哪裡 | [`src/data/home.json`](src/data/home.json) `blocks` 裡 `hall` 是這一頁的那一區 |
| 頁尾（要不要出現在頁尾連結） | 資料夾設定 → 顯示 → 頁尾 | `footer` |
| 順序、子頁面 | 側欄「資料夾」拖曳 | [`src/data/nav.json`](src/data/nav.json)（全站共用一個順序） |
| 改名、複製、刪除 | 側欄「資料夾」點兩下名字／右鍵 | 整個檔案 |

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
| 標題、一句話簡介 | 文章設定（打開文章 → 側欄「文章」） | `title`、`summary` |
| 最上方大圖（也是卡片圖） | 文章設定 → 封面照片 | `cover` |
| 內文、內文照片 | 按住內文約半秒；編輯時點內文照片可換 | `index.md` 下半部 |
| 日期、放在哪一頁、先不公開 | 文章設定 | `date`、`hall`、`draft` |
| YouTube、Vimeo 影片、上傳的短片（MP4／MOV，25MB 以內；首頁卡片上自動靜音播放） | 文章設定 → 影片、上傳影片 | `video` |
| 音樂（上傳音檔或 SoundCloud 網址） | 文章設定 → 音樂 | `audio`、`audioLink` |
| 刪除 | 文章設定 → 刪除（按兩次） | 整個資料夾 |

`_template` 是範本，網站上不會顯示。

### 頁尾（網頁最下面）

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 頁面連結（跟頁首同一份：同順序、子頁面排在母頁下面、隱藏／刪除的不出現） | 側欄「資料夾」 | [`src/data/nav.json`](src/data/nav.json)、`src/layouts/Base.astro` |
| 頁尾文字、最下面一行 | 側欄「頁尾 → 頁尾內容」 | [`src/data/footer.json`](src/data/footer.json) `text`、`copyright` |
| 內容：頁尾文字／頁面連結／最下面一行 開關、自己加的連結（`extraLinks`）、顯示成圖示（`icons`） | 側欄「頁尾 → 頁尾內容」 | [`src/data/footer.json`](src/data/footer.json) |
| 版面：排法（置左／置中／左右兩邊）、上下留白 %、文字大小 %、上方分隔線 | 側欄「頁尾 → 頁尾樣式」→ 版面 | [`src/data/footer.json`](src/data/footer.json) `layout`、`space`、`size`、`line` |
| 外觀：背景圖片、圖片變暗 %、底色、文字顏色、連結顏色 | 側欄「頁尾 → 頁尾樣式」→ 外觀 | [`src/data/footer.json`](src/data/footer.json) `image`、`dim`、`color`、`textColor`、`linkColor` |

### 照片和音檔

| 東西 | 位置 |
|---|---|
| 後台上傳的照片、音檔、影片 | [`src/assets/uploads/`](src/assets/uploads/) |
| 範例文章的照片、短片、音檔 | 各自文章的資料夾裡 |

## 網站是怎麼組成的

| 資料夾／檔案 | 是什麼 |
|---|---|
| `src/content/`、`src/data/` | 內容和設定（上面那些表）。後台改的就是這裡 |
| `src/pages/` | 每種頁面長怎樣：首頁、文章、分類、所有文章、找不到頁面（404） |
| `src/layouts/Base.astro` | 每頁共用的外框：頁首、頁尾、配色；手機不能放大縮小（viewport 標籤＋`src/styles/global.css` 的 `touch-action`） |
| `src/components/` | 小零件：文章卡片、文章輪盤（`PostWheel.astro`）、影片、音樂播放器 |
| `src/water.ts` | 首頁封面的水波（一區一畫面時只鋪第一個畫面，整張照片都看得到；像 jQuery Ripples：平常隔幾秒落下一滴水、滑鼠滑過隔一段距離留一圈水波、點一下一圈水波） |
| `src/search.ts`、`src/pages/search.json.ts` | 搜尋（放大鏡）和它用的資料 |
| All articles 標題、停在這一區時的底色（淺暖米 #DDCFB5，往下滑時跟著捲動從海軍藍漸變過來〔oklch 色相混色，像天亮〕；頁首維持海軍藍，`html.aa-lit` 在 `src/layouts/Base.astro`） | 側欄「資料夾」點 dear diary 或 reviews → 樣子選「直欄輪播」後下面的「All articles」 | [`src/data/home.json`](src/data/home.json) `all.title`、`all.bg`（字色 `all.text`、淡字 `all.muted`） |
| What's new!、All articles、All photograph 的設定（同一套：View、Color、Title、Sort、Max、Card shows、Corners、Autoplay；預設值在 `src/theme-css.ts` 的 `SECTIONS`） | Studio → Home → 各區 | [`src/data/home.json`](src/data/home.json) `latest`、`all`、`photos` |
| 資料夾頁的底色（沒選＝跟首頁那一區一樣：文章用 All articles、相冊和相簿頁用 All photograph，`src/site.ts` 的 `pageBg`）、卡片顯示什麼、Featured 自動換幾秒 | Studio → Folders → 資料夾 | `src/content/halls/*.json` 的 `bg`、`showDate`、`showSummary`、`showCount`、`auto`、`speed` |
| All photograph：所有相簿的名單＋一張正方形大封面，滑鼠移到名字就淡入那本封面（iPhone 點名字或左右滑）；自動往上換、上下滑、滑過放大跟 All articles 同一套（`AllArticles.astro`，改一邊要一起改）；`src/components/AllPhoto.astro` | Studio → Home → All photograph | [`src/data/home.json`](src/data/home.json) 的 `photos`（title、bg、auto、speed） |
| `src/pages/index.astro` 標題列 | 首頁樣子是三欄錯落／輪盤／格子的資料夾名稱列：右邊固定圓形箭頭、下面一條細線，點名稱或圓圈進到那個類別（點名稱的程式在 `src/layouts/Base.astro`）；換頁動畫照 Möbius 錄影：舊頁微微縮小淡出、新頁從稍大淡入，點文章和按上一頁都一樣（`src/styles/global.css` 的 `@view-transition`）；三欄的中間欄捲動時走得比兩邊快（`src/components/PostColumns.astro`） |
| `src/phone.ts` | 手機版面的判斷：iPhone 直拿＝手機版面；iPhone 橫拿（畫面高 500 以下）＝電腦版面，但頁首用 ≡ 側欄（Ann 12/22）。CSS 寫成 `(max-width: 833px) and (min-height: 501px)` |
| `src/peek.ts` | 點文章時展開的大張預覽（只有在首頁點文章才會出現；設定→瀏覽方式可關）（✕、點旁邊、往右滑、在最上面往下拉、上一頁 都能關） |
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
| `.github/workflows/deploy.yml` | 每次存檔後自動建好後台和正式網站（約 1 分鐘） |
| `.github/workflows/publish.yml` | 按「發佈」時，把後台的樣子複製到正式網站 |

後台存檔會存到 GitHub 的 `main`；按「發佈」會把 `main` 複製到 `live`，正式網站就是 `live` 的樣子。

## 初學者訣竅

- 欄位留空不會壞，網站會用預設值。
- 照片限 JPG、PNG、WebP、GIF，20MB 以內，太大的會自動縮小。iPhone 照片無法上傳時，到 **Settings > Camera > Formats** 改成 **Most Compatible**。
- 也可以在 GitHub 網頁上直接改檔案：點檔案 → 右上角鉛筆 ✏️ → **Commit changes**。效果和後台存檔一樣。
- 改壞了不用怕，所有修改都有紀錄，可以請 Claude 幫你還原。
