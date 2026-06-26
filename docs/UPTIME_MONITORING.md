# Uptime Monitoring Configuration

> **Target:** Production uptime monitoring for V-Flow AI using BetterStack or UptimeRobot free tier.
> **Last Updated:** 2026-06-23

---

## Why Monitor?

- Detect outages before users report them
- Track SLA compliance
- Measure response time trends across regions
- Get alerted on API degradation (partial outages)

---

## Recommended Monitors (BetterStack / UptimeRobot Free Tier)

Both [BetterStack](https://betterstack.com/) and [UptimeRobot](https://uptimerobot.com/) offer a free tier with 5× monitors at 5-minute intervals. Below are the **3 essential monitors** to set up:

| # | Monitor Name           | URL / Endpoint                          | Type       | Check Interval | Expected Status |
|---|------------------------|-----------------------------------------|------------|----------------|-----------------|
| 1 | **Landing Page**       | `https://v-flow-ai.com/`               | HTTPS (GET) | 5 minutes      | 200             |
| 2 | **API Health Check**   | `https://v-flow-ai.com/api/v2/ops/health` | HTTPS (GET) | 5 minutes      | 200 (JSON `{"ok":true}`) |
| 3 | **Auth Endpoint**      | `https://v-flow-ai.com/api/auth/session` | HTTPS (GET) | 5 minutes      | 200 or 401 (not 5xx) |

### Monitor Details

#### 1. Landing Page (`/`)
- Verifies the main site is reachable and SSR is working
- Will detect Cloudflare Pages, Worker, or DNS issues
- Alert if: non-200, timeout > 10s, or content missing

#### 2. API Health Check (`/api/v2/ops/health`)
- Returns a lightweight liveness probe with DB + KV connectivity checks
- Example response:
  ```json
  {
    "ok": true,
    "service": "v-flow-ai",
    "timestamp": "2026-06-23T00:00:00.000Z",
    "uptime": 3600,
    "version": "0.1.0"
  }
  ```
- Health endpoint is `bypassAuth: true` — no authentication required
- Single simple endpoint also available at `/api/health`

#### 3. Auth Endpoint (`/api/auth/session`)
- Verifies the better-auth integration is responsive
- Will return 200 (authenticated) or 401 (unauthenticated) — both are OK
- Alert ONLY on 5xx or timeout
- Also validates that the database connection (via Turso) is alive

---

## Alert Configuration

### Recommended Alert Contacts

| Contact Type | Example                     | Notes                                  |
|-------------|-----------------------------|----------------------------------------|
| Email       | `ops@v-flow-ai.com`         | Primary contact for all alerts         |
| Email       | `admin@v-flow-ai.com`       | Secondary/on-call backup               |
| Webhook     | Slack/Discord webhook URL   | Real-time alerts in team chat          |

### On-Call Rotation

For free tier, configure **email forwarding** to a group alias (e.g., `oncall@v-flow-ai.com`) that routes to whoever is on duty.

### Alert Rules (Recommendations)

- **Landing Page**: Alert if 2 consecutive checks fail (≈10 min downtime)
- **API Health**: Alert if 2 consecutive checks fail — indicates DB or KV issue
- **Auth Endpoint**: Alert if 3 consecutive checks fail — avoid alerting on brief auth token refresh windows

---

## Health Check Endpoints Reference

The following health/liveness endpoints are available:

| Endpoint                        | Description                         | Auth Required |
|--------------------------------|-------------------------------------|:---:|
| `/api/health`                  | Simple liveness probe (service name + uptime) | No |
| `/api/v2/ops/health`           | Full health (DB + KV connectivity)  | No |
| `/health`                      | Alias for `/api/health`             | No |

### Setting Up BetterStack (Free Tier)

1. Sign up at [betterstack.com](https://betterstack.com/)
2. Create a new **HTTP(S) Monitor** for each of the 3 endpoints
3. Set check interval to **5 minutes**
4. Set regions: **US East**, **Europe West**, **Asia Pacific** (or closest to Cloudflare edge)
5. Configure alert escalation: Email → Webhook (5 min delay)
6. **Optional**: Enable status page at `status.v-flow-ai.com`

### Setting Up UptimeRobot (Free Tier)

1. Sign up at [uptimerobot.com](https://uptimerobot.com/)
2. Add 3 **HTTP(S) Monitors** with the URLs above
3. Set check interval to **5 minutes**
4. Configure **Alert Contacts** (email + optional SMS/phone on paid tier)
5. Enable **SSL Monitoring** on all monitors
6. **Optional**: Enable status page at `stats.uptimerobot.com/XXXXX`

---

## Maintenance Windows

When performing scheduled maintenance:
1. BetterStack: Add a maintenance window from the monitor's settings
2. UptimeRobot: Use the "Pause Monitoring" feature on affected monitors
3. Always post in `#ops` channel before starting

---

## Incident Response

When an alert fires:

1. **Acknowledge** the alert in BetterStack/UptimeRobot
2. **Check** the [health endpoint](https://v-flow-ai.com/api/v2/ops/health) manually
3. **Check** Cloudflare Dashboard → Analytics → Pages for error spikes
4. **Check** [Sentry](https://sentry.io/) for new error events
5. **Respond** based on severity:
   - **Landing down** → DNS / Cloudflare Pages / CDN issue
   - **API unhealthy** → Database (Turso) or KV connectivity issue
   - **Auth failing** → better-auth config or database issue
6. **Resolve** the incident and post a post-mortem in `#ops`

---

## Future Improvements (Paid Tier)

- Add **region-specific probes** (US, EU, Asia, Oceania) — BetterStack paid tier
- Add **synthetic transaction monitoring** (login → generate audio → download)
- Add **SSL certificate expiry monitoring** (already covered by Cloudflare)
- Add **Cron Job monitoring** for the daily 06:00 UTC maintenance cron
