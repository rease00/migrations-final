# Site-Lock Worker → Cloudflare Transform Rule Migration

## Status: ⏳ TODO — Requires Cloudflare Dashboard Access

## Current Worker

The `v-flow-ai-site-lock` Worker (`src/index.js`) intercepts **every request** matching:

- `v-flow-ai.com/*`
- `www.v-flow-ai.com/*`

And adds these response headers to **all responses** (passthrough — no logic, no blocking):

| Header | Value |
|--------|-------|
| `X-Robots-Tag` | `noindex, nofollow, noarchive, nosnippet, noimageindex` |
| `X-V-Flow-AI-Lock` | `disabled` |

### Wrangler Config (`wrangler.jsonc`)

```jsonc
{
  "name": "v-flow-ai-site-lock",
  "main": "src/index.js",
  "compatibility_date": "2026-04-04",
  "vars": {
    "SITE_LOCK_PROTECTED_HOSTS": "v-flow-ai.com,www.v-flow-ai.com"
  },
  "routes": [
    { "pattern": "v-flow-ai.com/*", "zone_name": "v-flow-ai.com" },
    { "pattern": "www.v-flow-ai.com/*", "zone_name": "v-flow-ai.com" }
  ]
}
```

> **Note:** `SITE_LOCK_PROTECTED_HOSTS` is declared but never referenced in `index.js` — dead config.

---

## Migration Steps

### Step 1 — Create the Transform Rule

1. Go to **Cloudflare Dashboard** → `v-flow-ai.com` zone
2. Navigate to **Rules** → **Transform Rules** → **Modify Response Header**
3. Click **Create rule**
4. Configure:

| Field | Value |
|-------|-------|
| **Rule name** | `Site-Lock Headers` |
| **When incoming requests match** | Custom filter expression |
| **Field** | `http.host` |
| **Operator** | `equals` |
| **Value** | `v-flow-ai.com` |
| **Then** | Add a static header |
| **Header name** | `X-Robots-Tag` |
| **Value** | `noindex, nofollow, noarchive, nosnippet, noimageindex` |

5. Add a **second action** (same rule):

| Field | Value |
|-------|-------|
| **Header name** | `X-V-Flow-AI-Lock` |
| **Value** | `disabled` |

6. For `www.v-flow-ai.com`, either:
   - Use `or` in the filter: `(http.host eq "v-flow-ai.com") or (http.host eq "www.v-flow-ai.com")`
   - **OR** create a second rule for the `www` subdomain

7. Click **Deploy**

### Step 2 — Verify

Before deleting the Worker, confirm the Transform Rule works:

```bash
# Should return both headers
curl -sI https://v-flow-ai.com/ | grep -i "x-robots-tag\|x-v-flow-ai-lock"
curl -sI https://www.v-flow-ai.com/ | grep -i "x-robots-tag\|x-v-flow-ai-lock"
```

### Step 3 — Delete the Worker

Once verified:

1. Go to **Cloudflare Dashboard** → **Workers & Pages**
2. Find `v-flow-ai-site-lock`
3. Click **Settings** → **Delete this Worker**
4. Confirm deletion

> **Do NOT** run `wrangler delete` — the Worker uses route-based deployment (not Pages), so it must be removed from the dashboard or via `wrangler delete v-flow-ai-site-lock`.

---

## Benefit

| Aspect | Worker (Before) | Transform Rule (After) |
|--------|----------------|----------------------|
| **Execution** | JS Worker on every request | Edge-level header injection |
| **CPU time** | ~0.1ms per request | 0 (no compute) |
| **Memory** | Worker instance allocated | None |
| **Cold starts** | Possible | None |
| **Cost** | Counts against Worker requests | Free (included in zone) |
| **Maintenance** | Code + wrangler config to maintain | Dashboard config only |
| **Deploy risk** | Bad deploy can 5xx | Rule misconfiguration won't break site |

**Net result:** Eliminates 1 Worker deployment, zero CPU usage, same functionality.

---

## Files After Migration

Once the Worker is deleted, these files can be archived or removed:

```
infra/cloudflare/site-lock/
├── wrangler.jsonc        # DELETE — no longer needed
├── src/index.js          # DELETE — no longer needed
└── MIGRATION.md          # KEEP — documents what was done
```

---

## Related

- **F19 (CF Pages Headers)**: If `X-Robots-Tag` is also set via `_headers` in the Pages deployment, that may conflict. Ensure only one source sets these headers.
