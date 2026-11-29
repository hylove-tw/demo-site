# Rails response fixtures

Captured verbatim from the Taiwan Rails brain-analysis API
on 2026-11-29 18:22 (Asia/Taipei), using music-gen `sample_data/01_relaxation`
(前測.csv / 後測.csv) as `beforeBrainData` / `afterBrainData`.

| File | Request |
|---|---|
| `sentiment.json` | `POST /api/v1/analysis/sentiment` |
| `treasure_stage1.json` | `POST /api/v1/treasure/stage1` |
| `perfume_stage1.json` | `POST /api/v1/perfume/stage1` |

Rails is maintained by another team; these files pin the response shape the
frontend renders. If Rails changes its output, refresh them and the tests will
show what broke.
