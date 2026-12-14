#!/usr/bin/env bash
# 把網站建一份 Cloudflare Pages 版並傳上去（網址在根目錄，預覽在 /preview/）
# 用法：在 deploy.yml 裡跑；需要 GitHub 密碼 CLOUDFLARE_API_TOKEN、CLOUDFLARE_ACCOUNT_ID（金鑰只放在 GitHub，不寫進程式）
set -euo pipefail
P=ame-museum
API="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects"
AUTH="Authorization: Bearer $CLOUDFLARE_API_TOKEN"

# 第一次：建立 Cloudflare 上的專案（失敗時印出 Cloudflare 的錯誤訊息，方便找原因）
cf() { curl -s -H "$AUTH" -H 'Content-Type: application/json' "$@"; }
R=$(cf "$API/$P")
if [ "$(echo "$R" | jq -r .success)" != "true" ]; then
  R=$(cf -X POST "$API" -d "{\"name\":\"$P\",\"production_branch\":\"main\"}")
  [ "$(echo "$R" | jq -r .success)" = "true" ] || { echo "Cloudflare 回覆錯誤："; echo "$R" | jq -c .errors; exit 1; }
fi
SUB=$(echo "$R" | jq -r .result.subdomain)   # 例如 ame-museum.pages.dev
export SITE_URL="https://$SUB"
echo "網址：$SITE_URL"

# 正式版（live 分支）放根目錄、預覽版（main）放 /preview
# 正式版沒變時 deploy.yml 會跳過建置（用上次的），這時 live 還沒裝套件，先裝
(cd live && { [ -d node_modules ] || npm ci; } && SITE_BASE=/ npx astro build --outDir ../cf)
(cd preview && SITE_BASE=/preview npx astro build --outDir ../cfp)
cp -r cfp cf/preview

# 有檔名編號的檔案內容永遠不變：讓瀏覽器記住一年（網頁本身每次都重新確認，發佈後馬上看到新版）
cat > cf/_headers <<'H'
/_astro/*
  Cache-Control: public, max-age=31536000, immutable
/preview/_astro/*
  Cache-Control: public, max-age=31536000, immutable
H
echo "url=$SITE_URL" >> "$GITHUB_OUTPUT"
