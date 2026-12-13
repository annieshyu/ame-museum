# DearFlip lite（about AME 翻頁小書）

來源：github.com/dearhive/dearflip-jquery-flipbook（v1.7，CC BY-NC-ND 4.0，個人非營利可用，頁面上要標出處）。

為了手撕紙（透明紙邊）改過的地方：
- `js/libs/mockup.min.js`：清除色改成透明黑（iPhone 不再出現白底）；紙的四個側邊不畫；正反面用 alphaTest，紙圖載入前不顯示（打開時不閃白）。
- `js/dflip.min.js`：頁面底色改成透明；Mac Safari 也用 3D（原本會退回 2D）。
- `js/dflip.min.js`：紙的數量（stackCount）原本固定 6 張重複使用，翻到第 5 頁就像最後一頁、之後的紙從旁邊冒出來而且換紙邊；改成每張紙都有自己的一張（頁數＋2），一開始全部建好、全部載圖。
