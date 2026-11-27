# Digest worker

Sends the Family Hub's daily email. Setup lives in the parent [README](../README.md) (section 6). Short version:

1. Use the same D1 `database_id` as `../wrangler.toml`.
2. Run `node ../scripts/sync-config.mjs` so this folder's `family.config.json` and the send allow-list match the parents and the From address.
3. Turn on Email Routing for the From domain, and verify each parent as a destination address.
4. `npx wrangler secret put DIGEST_TEST_TOKEN` then `npx wrangler deploy`.

```bash
curl -sS "$DIGEST_URL/health"
curl -sS "$DIGEST_URL/digest" -H "Authorization: Bearer $DIGEST_TEST_TOKEN"
curl -sS -X POST "$DIGEST_URL/digest" -H "Authorization: Bearer $DIGEST_TEST_TOKEN" \
  -H "Content-Type: application/json" -d '{"send":true}'
```

`GET /digest` is a dry-run. `POST` with `{"send":true}` sends. `{"force":true}` sends again on a day that already went out. `DIGEST_DRY_RUN=1` makes the cron log the message and not send it.

The cron `0 7 * * *` is 07:00 UTC. Change `crons` in `wrangler.toml` and deploy again for a different morning.
