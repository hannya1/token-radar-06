# Launch Aperture v2

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hannya1/token-radar-06/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hannya1/token-radar-06/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A reproducible research dashboard for 198 pre-token protocols: peer-based conditional value × chain-aware token-presence odds, bootstrap rank ranges, and costed farm scenarios. Built for make.fun's token-radar-01 bounty; all verification here is local.

The sealed 2026-11-14 snapshot contains 758 protocols. Positive TVL and market cap give 128 priced comps. OLS fits `ln(mcap) = 6.964566512435219 + 0.5222655485140031 × ln(TVL)`. Every-fifth TVL holdout median miss is 3.7212449541174393x (Huber 3.8045096366936013x); the separate seeded 80/20 split gives 3.66781864331485x (Huber 3.672363883123328x). P25–P75 factors 0.2925601538761682–4.188973812200902 cover 52% of those same residuals; this is descriptive coverage, not a temporal walk-forward test.

Odds average two ridge logits 50/50: five base features and category intercepts, plus ten chain-identity features in component B. Runtime validation, with training-only preprocessing:

| Test | Ensemble Brier / AUC | Round-5 base, same harness |
|---|---|---|
| CV, 5 folds seed 11 | 0.18785584606166367 / 0.7865567363922628 | 0.1904018473570546 / 0.7808001574448943 |
| H1, seed 20261114 | 0.1813278962170584 / 0.8068840579710145 | 0.18145108880073474 / 0.807427536231884 |
| H2, seed 7 | 0.192962831345513 / 0.7755926251097454 | 0.1958407985229319 / 0.7755926251097454 |

Brier improves on all three checks and CV AUC improves; holdout AUCs effectively tie, slightly lower on H1. Both CV targets (Brier ≤0.175 and AUC ≥0.80) are missed. The outcome is current token presence, not a future launch forecast. Top-10 claimed Briers of 0.159–0.172 are not reproducible from this snapshot with honest validation; their withheld source prevents verification.

Bootstrap: 200 independent protocol/comp resamples, mulberry32 seed 20261211; refit both logits and OLS. Report implied-value and rank P10–P90; outside a replicate's top 198 means rank 199. Coefficient bootstrap SEs are available for both components.

Farm scenarios assume $100, 7.5% drop share / 2,000 farmers, $28 gas, 2.25 hours over 12 weeks. FARM ≥$100 net/hour: **35 FARM / 152 MARGINAL / 11 SKIP**. Ten steps carry cost, time and transactions (12 total). Compare net after gas with `100 × (1.05^(12/52) − 1)` = **$1.132289278263654** T-bill gain. Rewards, eligibility and principal recovery are assumptions.

Exact accounting: **758 = 198 ranked + 144 pre-token set aside + 416 token-bearing; watchlist 40/40**. There are 207 eligible candidates before board selection.

## Run

Node 22.18+ with TypeScript stripping (verified on v24.22.1); standard library only, no install. Place the supplied kit in `kit/`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input kit/token-radar-01-kit/input/snapshot.json
```

Open **out/dashboard/index.html** locally. The source template needs the generated data.js from a run. Outputs: board.json, dashboard/data.js, dashboard/00-model-evidence.md, static dashboard files, screenshots and canonical dossier.json. No network access is needed.

## Dashboard and evidence

Evidence-first KPIs and integrity strip; sortable board with verdict/category/chain/search filters, rank ranges, CSV/JSON exports and price cloud. Each detail includes both uncertainty bands, value arithmetic, neighbours, same-category priced peers, farm dials, break-even share, ten-step route and a T-bill comparison. Live tokens lists all 128 comps. Proof & checks includes both model specifications, CV and two holdouts beside round 5, 18 candidate-term decisions, penalty grids, coefficient SEs, band honesty and limits.

Deep links: `#detail-steakhouse-financial`, `#filter-FARM`, `#live`, `#proof`. See [METHOD.md](dashboard/METHOD.md) and [Session B verification](SESSION-B-REPORT.md). Three real 1440×800 screenshots are in screenshots/. Two fresh runs must produce identical artifact bytes; seven local gate rows must pass. No remote judge score is claimed.

---

<sub>Entered on [make.fun](https://make.fun/?ref=tv86zvxh&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
