# Launch Aperture v2 — method

## Snapshot and eligibility

Sealed DefiLlama snapshot: 2026-11-14; 758 protocols. Eligibility: symbol === null, TVL > 0; exclude Bridge, Canonical Bridge, Liquid Staking and CEX; reject wrapped/staked-name markers (wrapped, staked, wsteth, weeth, reth, cbeth, frxeth, steth) and trailing vN. There are 207 eligible candidates. Select 198 by implied value, guarantee all 40 watchlist slots by replacing the lowest non-watchlist rows, then rerank. Accounting: 758 = 198 ranked + 144 pre-token set aside + 416 token-bearing; watchlist 40/40. Set-aside includes excluded rows and eligible rows outside the board.

## Conditional size

128 comps have TVL > 0 AND market cap > 0; the -1 cap is excluded. Runtime OLS on natural logs:

    ln(mcap) = 6.964566512435219 + 0.5222655485140031 * ln(TVL)

Exponentiate directly, without smearing correction. Implied = curve × odds. TVL ascending, every fifth index 4 held out: 103 train / 25 test; median multiplicative miss OLS 3.7212449541174393x, Huber 3.8045096366936013x. Separate 80/20 mulberry32 seed 20261114: 102 train / 26 test; OLS 3.66781864331485x, Huber 3.672363883123328x. Huber uses residual MAD and tuning 1.345. Retain OLS.

First-test actual/predicted P25/P75 factors: 0.2925601538761682–4.188973812200902. Multiplying implied value gives the curve-ratio band. Coverage 0.52 is descriptive on those same residuals, not independently tested. The design's exploratory walk-forward OLS 2.69x / Huber 2.70x is not a runtime dossier field. The KPI honestly reports the every-fifth TVL split; neither runtime split is temporal. Exploratory random CV rejected category size intercepts (3.89x vs 3.65x) and extra age/chains/change terms (3.67x vs 3.65x); separate two-test ablations are unavailable.

## Ensemble odds

Prediction = 0.5 × sigmoid(A) + 0.5 × sigmoid(B). Both include a global intercept and ridge category intercepts. A has five standardized features: log10(max(1, TVL)); log1p(nonnegative age years); log1p(chain count); signed 7d change clipped ±0.5 (missing=0); missing-date flag. Missing date means one year; age uses 365.25 days/year, whereas reference experiments used 365. Snapshot change values are clipped directly without unit conversion.

B adds ten chain features: Ethereum/BSC/Arbitrum/Solana/Base/Polygon/Avalanche/Optimism membership, is-Ethereum, and is-L2 (Arbitrum/Optimism/Base/zkSync/Linea/Scroll). Ethereum indicators coincide here. Literal BSC has zero variance and zero weight; no alias substitution occurs. Symbol is the outcome, never a predictor; market cap and gecko ID are excluded from odds predictors.

Block Newton/IRLS: ≤60 iterations, stop max absolute update <1e-8, intercept initialized at training base-rate log-odds. Ridge: intercept 1e-8, feature 2, category 2. Population means/scales and category sets use training rows only inside every fold; unseen categories contribute zero. Runtime full-sample parameters agree with recorded constants. Both components' features, weights, means, scales, category intercepts and penalties appear in Proof & checks.

A grid crosses category ridge 1/2/3/5/8 with feature 0.5/1/2; retains 2/2. B-only category=2 and feature=1/2/5 yields three-seed mean Briers 0.1878690951212412 / 0.18769245570014856 / 0.18738404255783372 (seeds 11/23/42). Seed-11 B-only: 0.18874863439894324 / 0.18856238410951956 / 0.1882048566889643. Prescribed B 2/2 is retained, not claimed as the B-only minimum. Average component predictions on identical held-out rows before scoring.

| Test | Ensemble Brier / AUC | Round-5 base, same harness |
|---|---|---|
| CV, 5 folds seed 11, n=758 | 0.18785584606166367 / 0.7865567363922628 | 0.1904018473570546 / 0.7808001574448943 |
| H1, 80/20 seed 20261114, n=152 | 0.1813278962170584 / 0.8068840579710145 | 0.18145108880073474 / 0.807427536231884 |
| H2, 80/20 seed 7, n=152 | 0.192962831345513 / 0.7755926251097454 | 0.1958407985229319 / 0.7755926251097454 |

Training-rate constant Briers: CV 0.24802577727720973; H1 0.24390539627177904; H2 0.2466632671604836; constant AUC=0.5. Ensemble beats round 5 on Brier everywhere and CV AUC. Holdout AUCs tie within noise: H1 0.806884 vs base 0.807428, H2 0.775593 vs rounded base 0.7756 (exactly equal here). No significance claim. Both CV targets (Brier ≤0.175 / AUC ≥0.80) are missed. Design headline 0.1876/0.7872 is an exploratory three-seed summary, not runtime seed 11.

Outcome is current token presence, not future launch, timing or airdrop probability. Top-10 claimed Brier 0.159–0.172 is not reproducible with honest validation here; withheld source prevents verification. All 18 candidate decisions appear in Proof; unavailable H1/H2 ablations are explicitly unavailable. Model-level evidence is not individual-term proof.

## Bootstrap

B=200, mulberry32 seed 20261211. Independently resample 758 protocols and 128 comps with replacement per replicate, refit both logits and OLS, rank eligible rows with watchlist guarantee. Outside replicate top 198 = rank 199. Linear-interpolated P10/P90 supply rank and implied-value ranges; fractional rank quantiles are valid (display one decimal). Weight SEs are sample standard deviations across refits. Proof shows intercept + five largest absolute feature weights per component. These describe conditional refit sensitivity, not calibrated future prices; they differ from the peer residual band.

## Farm and T-bill

Drop = implied × 0.075 / 2000 × (deposit / 100). Odds enter once. $100 deposit; $28 gas; 135 minutes (2.25 h), 12 transactions, 12 weeks. Net = drop − gas; net/h = net / 2.25. FARM ≥$100/h: 35 rows; MARGINAL ≥$0: 152; SKIP: 11. Ten category-aware steps each contain cost/time/tx; routes vary for Dexs, Lending, Yield, Derivatives, Restaking and default.

T-bill gain = 100 * (1.05 ** (12/52) - 1) = 1.132289278263654 USD, the same capital and duration at 5% annual effective yield. Detail compares base-case net to this gain. Dials scale allocation and T-bill gain with deposit, report gas break-even share and the share clearing the T-bill hurdle; they do not refit models or bands. Verdict thresholds remain independent of this capital hurdle.

Equal sharing, claimable rewards and recoverable principal are assumptions. Routes are hypothetical, not verified reward programs. Extra fees, dilution, eligibility, price moves, liquidation, lockups, principal loss and work opportunity cost are unpriced. Curated/shared TVL need not create tokenholder value.

## Artifacts

Offline source reads flat window.LAUNCH_APERTURE_DATA. main.ts writes board.json, fresh data.js and 00-model-evidence.md, copies sources/screenshots and writes canonical dossier.json last. The kit sorts source paths and stops at the huge single-line data.js; 01-page-source.md mirrors index.html exactly so all authored page source is visible before that cut. Full generated data exceeds the design's 64 KiB aspiration; evidence + authored sources fit the dossier text cap. No network, current clock or unseeded randomness is used by the dashboard.
