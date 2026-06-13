# V-Flow AI — Cost Strategy & Auto-Scale Architecture

## Free Tier (0-10K users/month) — $0/mo
| Service | Allocation | Cost |
|---------|-----------|:----:|
| Cloudflare Workers Free | 100K req/day, 10ms CPU | $0 |
| Cloudflare Pages Free | Unlimited sites, 500 builds/mo | $0 |
| Cloudflare R2 Free | 10GB storage, 1M Class A ops/mo | $0 |
| Turso Free | 9GB DB, 1B rows read/mo | $0 |
| GCP Vertex AI Free | 60 min TTS audio/mo | $0 |
| **Total** | | **$0/mo** |

## Pro Tier (10K-100K users) — ~$65-230/mo
| Service | Upgrade | Cost |
|---------|---------|:----:|
| Workers Paid | Unlimited requests | ~$5/mo |
| R2 | $0.015/GB/mo, $4.50/TB | ~$5-15/mo |
| Turso Scale | $0.75/GB over 9GB | ~$5-10/mo |
| Vertex AI | TTS: $4-8/1M chars | ~$50-200/mo |
| **Total** | | **~$65-230/mo** |

## Scale Tier (100K-10M+ users) — ~$500-8K/mo
| Service | Strategy | Cost |
|---------|----------|:----:|
| Workers Enterprise | Volume pricing | ~$200-500/mo |
| R2 @ scale | Lifecycle reduces 7-day TTS | ~$50-1.5K/mo |
| Turso @ scale | Read replicas, partitions | ~$50-1K/mo |
| Vertex AI @ scale | 3 projects, auto-region | ~$200-5K/mo |

## Auto-Scale Architecture
User → Cloudflare Edge → Rate Limiting → Pages (SSR/SPA)
  → Pages Functions (API) → Turso DB
  → Vertex AI REST (auto-region, 3 projects)
  → R2 (CDN, lifecycle-managed)

## Cost Optimization Tips
1. Enable Brotli compression (CF dashboard) — saves 20% bandwidth
2. R2 lifecycle rules on TTS audio (7-day TTL) — prevents storage bloat
3. Cache headers on API responses — reduces origin load 5-10x
4. KV for frequently-accessed small data (costs less than DB reads)
5. Monitor via Cloudflare Analytics dashboard
6. Set budget alerts on GCP for each of 3 projects
