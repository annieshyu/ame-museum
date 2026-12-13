# AME museum

- 後台 👉 https://annieshyu.github.io/ame-museum/preview/ （只有自己看，在這裡直接改）
- 正式網站 👉 https://annieshyu.github.io/ame-museum/
- 色票 👉 https://annieshyu.github.io/ame-museum/preview/colors/

## 後台怎麼用

後台的網站畫面跟正式網站一模一樣；所有後台的東西都在 **後台側欄**（Mac 在左邊、iPhone 按最下面的「後台」從下面升起）。像 Notion 的側欄一樣操作。

| 想做的事 | 怎麼做 |
|---|---|
| 改某一項的設定 | 側欄點那一列 → 設定從右邊滑出（iPhone 從下面升起），網站露在旁邊，改了馬上看得到；按 ✕ 關；iPhone 按左上「‹ 後台」回到清單 |
| 改文字 | 設定裡的文字欄位；或在網站上按住那段字約半秒直接改 |
| 換照片 | 那一項的設定 → 照片（點網站上的照片不會跳出選照片） |
| 側欄怎麼分 | 六組，照網站由上到下，每個東西只出現一次：**頁首**（頁首樣式、選單、搜尋）｜**首頁**（封面、捲動方式）｜**資料夾**（What's new! 和每個資料夾，一份清單）｜**頁尾**（頁尾內容、頁尾樣式）｜**外觀**（配色、字型、圓角）｜**設定**（網站資料、瀏覽方式） |
| 首頁有哪些區、順序 | 首頁由上到下＝封面 → 側欄「資料夾」清單的順序。資料夾要不要出現在首頁：資料夾設定 → 顯示 → 首頁。清單拖一次順序，頁首選單、首頁、頁尾一起變 |
| 出現在哪裡 | 每個資料夾自己的設定 → 顯示：頁首選單／首頁／頁尾 三個開關（側欄的眼睛＝三個地方一起隱藏／顯示） |
| 資料夾 | 側欄「資料夾」：點一下＝設定、▶ 展開子資料夾、點兩下名字＝改名、拖曳排順序（拖到另一個上變藍框＝放進去、往左拖＝拿出來）、滑鼠移上去有 眼睛 ⋯、右鍵＝設定／打開／在裡面新增資料夾／重新命名／隱藏／複製／刪除；最下面「新增資料夾」。iPhone：按住一列＝選單 |
| 隱藏的東西 | 網站上不出現（跟正式網站一樣）；側欄裡還在，變淡，點眼睛就顯示 |
| 新增文章 | 側欄「資料夾」點那個資料夾 → 內容 →「＋ 新增文章」（先不公開，寫好再到文章設定打開） |
| 改這篇文章 | 打開那篇文章後，側欄最上面多一組「文章」 |
| 改文章內文 | 按住內文約半秒 → 下面出現工具列（標題、粗體、引用、清單、連結、插入照片）→ 完成 |
| 大小、程度（圓角、文字大小、高度…） | 滑桿，旁邊顯示 %，每 5% 一格；「原本」回到預設 |
| 發佈到正式網站 | 側欄最上面 **發佈到正式網站** → 再按一次確認 |

- 改完會立刻顯示，背景自動存檔；側欄最上面顯示「存檔中／已存・網站更新中／已是最新」。
- Mac 上側欄可以按 « 收起，左下角「後台 »」再打開。
- 先不公開的文章：網站上變淡、有「先不公開」小標籤（才能點進去寫），正式網站看不到。
- 第一次在一台裝置上改東西時，會請你登入 GitHub 一次（照畫面步驟做），之後這台裝置就不用再登入。
- iPhone 建議用 Safari 的 **Share > Add to Home Screen** 把後台加到主畫面，登入才不會因為太久沒開被清掉。

## 什麼東西在哪裡

「後台」欄是在網站上怎麼改，「檔案」欄是它存在 GitHub 的哪個檔案。點檔案名稱可以直接打開。

### 整個網站共用（側欄「頁首」「外觀」「設定」）

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 網站名稱（左上角、瀏覽器分頁標題） | 設定 → 網站資料 | [`src/data/site.json`](src/data/site.json) `title` |
| 網站簡介（分享連結時顯示） | 設定 → 網站資料 | [`src/data/site.json`](src/data/site.json) `intro` |
| 網站小圖示 | 設定 → 網站資料 | [`src/data/site.json`](src/data/site.json) `favicon`，沒設定時用 `public/favicon.svg` |
| 外觀（跟著裝置／永遠淺色／永遠深色） | 外觀 → 配色 | [`src/data/theme.json`](src/data/theme.json) `mode` |
| 顏色：整頁背景、文字、連結和按鈕、卡片背景、說明小字（淺色、深色各一組） | 外觀 → 配色：點右邊色塊選色，網站上用到的地方會閃橘色 | [`src/data/theme.json`](src/data/theme.json) `light`、`dark`；沒選的用 `src/site.ts` 的 `BASE_COLORS` |
| 照片顏色：網站上的照片、影片一起變淡（封面不變）（降低彩度、稍微提亮，不會變灰） | 外觀 → 配色 → 照片顏色 | [`src/data/theme.json`](src/data/theme.json) `photoColor`（`src/theme-css.ts` 的 `photoFilter`） |
| 標題字型、內文字型 | 外觀 → 字型 | [`src/data/theme.json`](src/data/theme.json) `titleFont`、`bodyFont` |
| 頁首：排法（名稱左連結右／置中兩行／只有選單鈕／只有 Logo）、連結位置、資料夾間距 %（`navGap`）、毛玻璃、在封面上透明。每一種排法：首頁往下捲時封面大標題都會縮成左上的網站名稱（`src/logo-nav.ts`） | 頁首 → 頁首樣式（手機上資料夾也排在最上面那一條：名稱最左、資料夾平均排在右邊；只有「只有選單鈕」才收進選單） | [`src/data/theme.json`](src/data/theme.json) `navLayout`、`navAlign`、`brandAlign`、`navBg`、`navClear` |
| 選單：打開的樣子、文字大小（%）、子分頁先收起來 | 頁首 → 選單（排法是「只有選單鈕」時才有） | [`src/data/theme.json`](src/data/theme.json) `menuStyle`、`menuSize`、`menuCollapse` |
| 選單按鈕的朗讀文字（畫面上看不到） | 頁首 → 選單（排法是「只有選單鈕」時才有） | [`src/data/labels.json`](src/data/labels.json) `menu` |
| 卡片圓角（%） | 外觀 → 圓角 | [`src/data/theme.json`](src/data/theme.json) `radius` |
| 搜尋（放大鏡）：開關、放在頁首／選單裡、提示字 | 頁首 → 搜尋 | [`src/data/theme.json`](src/data/theme.json) `search`、`searchPos`；字在 [`src/data/labels.json`](src/data/labels.json) `search`、`quickLinks`、`noResults` |
| 點文章先展開預覽、平滑捲動、首頁一區一個畫面 | 設定 → 瀏覽方式（預覽、平滑捲動）；首頁 → 捲動方式（一區一個畫面） | [`src/data/theme.json`](src/data/theme.json) `preview`、`smooth`、`snap` |
| 瀏覽數（GoatCounter 代碼、「views」字樣） | 設定 → 網站資料 | [`src/data/site.json`](src/data/site.json) `goatcounter`、[`src/data/labels.json`](src/data/labels.json) `views` |
| 日期顯示方式 | 設定 → 網站資料 | [`src/data/labels.json`](src/data/labels.json) `dateFormat` |
| 頁首和選單的順序、子頁面 | 側欄「資料夾」（拖曳） | [`src/data/nav.json`](src/data/nav.json)（`items` 依序排，`children` 是子資料夾；`@latest`＝What's new! 排在第幾個） |
| 隱藏的頁面 | 側欄「資料夾」眼睛（頁首選單、首頁、頁尾一起） | `src/content/halls/*.json` 的 `nav`（舊式頁面 `src/content/pages/*/index.md` 的 `draft`） |
| All articles、Home、Previous、Next、頁面沒文章時的話 | 按住那段字約半秒 | [`src/data/labels.json`](src/data/labels.json) |

### 首頁

| 網站上看到的 | 後台 | 檔案 |
|---|---|---|
| 封面大標題、副標題（副標題空白＝不顯示） | 側欄「首頁 → 封面」→ 文字 | [`src/data/home.json`](src/data/home.json) `hero.title`、`hero.subtitle` |
| 封面照片 | 側欄「首頁 → 封面」→ 封面圖片 | [`src/data/home.json`](src/data/home.json) `hero.image`，沒設定時用 `src/assets/hero.jpg` |
| 封面：背景（照片／純色、底色、圖片變暗 %）、文字（顏色、標題大小 %、上下位置、左右對齊）、版面（高度 %、往下箭頭） | 側欄「首頁 → 封面」 | [`src/data/home.json`](src/data/home.json) `hero` |
| 封面名稱樣式：原本／退到後方（名稱大大地在上面、深色、輕微失焦，about 在下面離遠一點、有倒影）／沉在水裡（預設；about AME 浮在上面、跟名稱拉開，名稱用 Montserrat 粗體畫進封面的水面裡，帶水色、越下面越深，水滴、手指劃過時跟著水波慢慢折射；整片水面沒碰時也一直慢慢起伏；about 字片被水波推開後像磁鐵一樣慢慢吸回原位）；名稱濃淡 %。往下捲時名稱淡掉，左上角的網站名稱浮現 | 側欄「首頁 → 封面」→ 文字 → 名稱樣式、名稱濃淡 | [`src/data/home.json`](src/data/home.json) `hero.nameStyle`、`hero.nameFade`（水裡的名稱、水波、字片起伏在 `src/water.ts`；版面在 `src/pages/index.astro` 的 `.name-water`、`.name-back`；捲動在 `src/logo-nav.ts`） |
| 封面上的 about：文字是「about AME」時換成一片一片半透明、像泡過水的字片，浮在水面上輕輕晃（字片圖在 `public/img/float/`），其他文字就顯示一般字；點了水面泛起水波再進 about AME（開關、文字） | 側欄「首頁 → 封面」→ 文字 | [`src/data/home.json`](src/data/home.json) `hero.about`、`hero.aboutText`、`hero.aboutLink`（樣子在 `src/pages/index.astro` 的 `.drop-btn`，點下去的水波在 `src/water.ts`） |
| 封面：顯示封面、水波互動、平常的水滴 %、波紋大小 %、平靜下來的速度 %（水波程式 `src/water.ts`） | 側欄「首頁 → 封面」→ 版面、水波 | [`src/data/home.json`](src/data/home.json) `hero.show`、`hero.water`、`hero.idle`、`hero.ripple`、`hero.calm` |
| 封面下面有哪些區、上下順序、隱藏 | 側欄「資料夾」：拖曳、眼睛；資料夾設定 → 顯示 → 首頁 | [`src/data/home.json`](src/data/home.json) `blocks`（`latest`＝What's new!、`halls`＝頁面卡片；`hall` 有填的 posts 區＝某一頁的文章，標題＝那一頁的名字；自己加的區設定寫在區塊裡） |
| 頁面卡片區標題、「articles」字樣 | 側欄「首頁」點那一區 | [`src/data/home.json`](src/data/home.json) `halls.title`、`halls.countText` |
| 頁面卡片區：顯示、隱藏沒文章的頁面、顯示文章數量、卡片大小 % | 側欄「首頁」點那一區 | [`src/data/home.json`](src/data/home.json) `halls` |
| What's new! 標題、「See all」字樣 | 側欄「資料夾 → What's new!」 | [`src/data/home.json`](src/data/home.json) `latest.title`、`latest.moreText` |
| 樣子：畫廊（超大標題、後面照片跟著捲動或滑鼠切換；照片換的時候淡入、不閃；下面一排卡片像輪盤一樣輪換，第一張最大、後面越來越小，輪換時由遠變近，「後面越來越小」可調；`src/components/PostGallery.astro`，那一排用 `PostWheel.astro` 的 `look="gallery"`）；「標題後面的照片」可關掉，只留大標題（`titlePhoto`）；大標題永遠一行，太寬自動縮小；手機上那一排每張一樣大、第一張佔 78%、第二張露不到 1/3（電腦才有後面越來越小）、照片直的（4:5）；手機上整區高度＝看得到的畫面（dvh）、三欄錯落（中間欄捲動速度不同、手機兩欄，`src/components/PostColumns.astro`）、輪盤、格子。目前 what's new! 是畫廊，dear diary、reviews 是三欄錯落 | 側欄「資料夾」點那一個 → 樣子 | [`src/data/home.json`](src/data/home.json) 每一區的 `layout` |
| （手機、一區一個畫面時，輪盤卡片幾乎滿版、拉長到畫面底，`src/pages/index.astro`）What's new! 和每個主題分區：放哪些文章、最多幾篇、輪盤或格子、一次看到幾篇、滑動時兩旁縮小 %、自動換下一篇和秒數、影片自動播放、封面照片、分類和日期、簡介、排序（發布時間／瀏覽數／自訂） | 側欄「首頁」點那一區 | [`src/data/home.json`](src/data/home.json) `latest`（輪盤程式在 `src/components/PostWheel.astro`） |
| 文字區、照片區、影片區 | 側欄「首頁」點那一區：文字、照片、上傳影片或貼 YouTube、說明文字 | [`src/data/home.json`](src/data/home.json) `blocks` 裡那一區 |

### 頁面

以前的「分類」和「分頁」合成一種：**頁面**。每一頁一個檔案，放在 [`src/content/halls/`](src/content/halls/)，網址是 `/hall/檔名/`。新增的頁面用日期時間當檔名。設定在側欄「資料夾」點那一頁（不管從哪裡點進來都是同一個設定）。

| 網站上看到的 | 後台 | 欄位 |
|---|---|---|
| 名稱、上方小字、介紹 | 頁面設定 → 文字 | `name`、`en`、`intro` |
| 放不放文章、這一頁的文章清單、＋ 新增文章 | 頁面設定 → 文章 | `posts`（文章歸哪一頁在文章的 `hall`） |
| 點進資料夾看到的文章排法：三欄錯落（跟首頁那一區同一個樣子，手機兩欄，`src/components/PostColumns.astro`；頁面本身在 `src/pages/hall/[hall].astro`） | — | — |
| 做成一本小書（手撕紙、暗紅縫線，右邊便利貼書籤點了翻頁；書籤幾個就幾頁，越多書越厚；內頁目前空白） | 資料夾設定 → 內容 → 小書、書籤 | `book`、`tabs`（書的圖 `public/img/book.webp`，書籤手寫字 `public/fonts/caveat.woff2`，樣子在 `src/pages/hall/[hall].astro`） |
| 頁首（隱藏／顯示；關掉頁首選單不影響頁尾） | 資料夾設定 → 顯示 → 頁首選單 | `nav` |
| 首頁分區（放這一頁的文章） | 頁面設定 → 出現在哪裡 | [`src/data/home.json`](src/data/home.json) `blocks` 裡 `hall` 是這一頁的那一區 |
| 首頁卡片、卡片圖片、沒圖片時的底色 | 頁面設定 | `home`、`cover`、`tint` |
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

### 舊式頁面

[`src/content/pages/`](src/content/pages/) 是以前的「分頁」格式（目前沒有）。如果有，會一樣出現在側欄「資料夾」，用法相同。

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
| `src/pages/` | 每種頁面長怎樣：首頁、文章、分類、分頁、所有文章 |
| `src/layouts/Base.astro` | 每頁共用的外框：頁首、頁尾、配色 |
| `src/components/` | 小零件：文章卡片、文章輪盤（`PostWheel.astro`）、影片、音樂播放器 |
| `src/water.ts` | 首頁封面的水波（一區一畫面時只鋪第一個畫面，整張照片都看得到；像 jQuery Ripples：平常隔幾秒落下一滴水、滑鼠滑過隔一段距離留一圈水波、點一下一圈水波） |
| `src/search.ts`、`src/pages/search.json.ts` | 搜尋（放大鏡）和它用的資料 |
| `src/arrow.ts` | 電腦上滑鼠移到文章上變成圓形箭頭；換頁動畫照 Möbius 錄影：舊頁微微縮小淡出、新頁從稍大淡入，點文章和按上一頁都一樣（`src/styles/global.css` 的 `@view-transition`）；三欄的中間欄捲動時走得比兩邊快（`src/components/PostColumns.astro`） |
| `src/peek.ts` | 點文章時展開的大張預覽（設定→瀏覽方式打開才用；現在關著，改用換頁動畫）（✕、點旁邊、往右滑、在最上面往下拉、上一頁 都能關） |
| `src/logo-nav.ts` | 首頁往下捲時封面標題縮成左上的網站名稱；封面跟著手指一起往上走，名稱同時縮到左上角 |
| `src/smooth.ts` | 電腦上的平滑捲動 |
| `src/snap.ts` | 首頁一區一個畫面（電腦滾輪換區；手機用 `index.astro` 裡的吸附樣式：每區剛好一個畫面高、頁面不會被拉過頭彈回） |
| `src/site.ts` | 讀設定、補預設值、原本的顏色 |
| `src/theme-css.ts` | 把顏色設定變成網頁的 CSS；滑桿 % 的範圍和換算（網站和後台共用） |
| `src/social.ts` | 頁尾小圖示（照網址認出 Instagram、YouTube…） |
| `src/colors.ts` | 100 種常用色（選色時的「常用色」和色票頁都用它） |
| `src/editor/` | 後台的編輯程式，只放進後台，正式網站沒有（後台側欄 `side.ts`、「資料夾」清單 `nav.ts`、每一項的設定 `panels.ts`、發佈列和登入 `ui.ts`） |
| `.github/workflows/deploy.yml` | 每次存檔後自動建好後台和正式網站（約 1 分鐘） |
| `.github/workflows/publish.yml` | 按「發佈」時，把後台的樣子複製到正式網站 |

後台存檔會存到 GitHub 的 `main`；按「發佈」會把 `main` 複製到 `live`，正式網站就是 `live` 的樣子。

## 初學者訣竅

- 欄位留空不會壞，網站會用預設值。
- 照片限 JPG、PNG、WebP、GIF，20MB 以內，太大的會自動縮小。iPhone 照片無法上傳時，到 **Settings > Camera > Formats** 改成 **Most Compatible**。
- 也可以在 GitHub 網頁上直接改檔案：點檔案 → 右上角鉛筆 ✏️ → **Commit changes**。效果和後台存檔一樣。
- 改壞了不用怕，所有修改都有紀錄，可以請 Claude 幫你還原。
- 舊後台 Pages CMS（app.pagescms.org，設定檔 `.pages.yml`）暫時還在，確認新後台好用後會移除。
