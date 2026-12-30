# Capacity baselines

Targets and measured capacity from the [load suite](../../load/README.md). Re-run
each scenario against staging before a release and update the *measured* columns;
a regression past the SLOs blocks the release.

## SLO targets (the release gate)
| Metric | Target |
|--------|--------|
| API latency (p95) | **< 300 ms** |
| API error rate | **< 1%** |

## Measured baselines
Fill from the latest staging run (`k6` summary output). `RPS/node` = sustained
requests/sec per API replica at which p95 stays under target.

| Scenario | Max sustained load | RPS / node | API p95 | Error rate | Notes |
|----------|--------------------|-----------|---------|------------|-------|
| Login storm | _TBD_ | _TBD_ | _TBD_ | _TBD_ | ramp to 1.5k logins/s |
| Lesson traffic | _TBD_ | _TBD_ | _TBD_ | _TBD_ | 300 VU soak, 3 min |
| Story quiz surge | _TBD_ | _TBD_ | _TBD_ | _TBD_ | 300 quizzes started/s |

### One opening of the app
Measured with 400 people opening the phone app, 10 times a second, each opening asking the 23 questions a phone asks:

| Database | Server CPU | Database CPU | Home answers in |
|----------|-----------|--------------|-----------------|
| 100 posts | 28 ms | 37 ms | 34 ms |
| 50,000 people, 58,000 posts | 31 ms | 55 ms | 57 ms |

What grows with the posts is choosing Home's 400 newest, which reads no further than those, and Community's "Most popular"
over all time, which reads every post: 0.7 s at 58,000. Before there are that many, keep each post's count with the post.

## Method
- Environment: staging, sized to match one production node class (document CPU/mem
  + replica count with each baseline so RPS/node is comparable).
- Warm caches first so numbers reflect steady state, not cold start.
- Capture the k6 end-of-test summary (`http_req_duration`, `http_req_failed`) and
  attach it to the release notes.

## Regression policy
- The suite runs in CI on demand and **before each release**. k6 exits non-zero on
  any threshold breach, failing the job.
- Investigate any p95 regression > 20% vs the last recorded baseline before
  shipping; update this file when a new baseline is accepted.
