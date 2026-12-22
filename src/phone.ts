// 手機版面＝iPhone 直拿（窄、而且夠高）；iPhone 橫拿（矮）用電腦版面，只有選單是手機的 ≡ 側欄（Ann 12/22）
// CSS 裡同一個條件寫成 @media (max-width: 833px) and (min-height: 501px)；電腦版面＝(min-width: 834px), (max-height: 500px)
export const PHONE_Q = '(max-width: 833px) and (min-height: 501px)';
export const isPhone = () => matchMedia(PHONE_Q).matches;
