#!/usr/bin/env bash
# One-command deploy to a Cloudflare account, using an API token rather than the
# machine's wrangler login, so it never touches whatever account `wrangler login` holds.
#
#   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... ./scripts/deploy.sh
#
# Token permissions: Account > Workers Scripts: Edit, Account > D1: Edit,
# Account > Account Settings: Read, User > User Details: Read.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}"
: "${CLOUDFLARE_ACCOUNT_ID:?set CLOUDFLARE_ACCOUNT_ID}"

id=$(npx wrangler d1 list --json | node -e 'const t=require("fs").readFileSync(0,"utf8");const l=JSON.parse(t.slice(t.indexOf("[")));const d=l.find(x=>x.name==="countersign");console.log(d?d.uuid:"")')
if [ -z "$id" ]; then
  npx wrangler d1 create countersign >/dev/null
  id=$(npx wrangler d1 list --json | node -e 'const t=require("fs").readFileSync(0,"utf8");const l=JSON.parse(t.slice(t.indexOf("[")));console.log(l.find(x=>x.name==="countersign").uuid)')
fi
sed -i.bak -E "s/\"database_id\": \"[^\"]*\"/\"database_id\": \"$id\"/" wrangler.jsonc && rm wrangler.jsonc.bak
npx wrangler d1 migrations apply countersign --remote
npm run build
npx wrangler deploy
