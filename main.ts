// Session A entrypoint: sealed-snapshot fitting, validation and deterministic artifacts.
import * as fs from 'node:fs';
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {AS_OF, BASE_FEATURES, CHAIN_FEATURES, SIZE_CURVE, RECORDED_LOGITS, FARM, TBILL_GAIN,
  fitEnsemble, ensembleOdds, validate, sizeFit, curveUsd, percentile, median, shuffled,
  mulberry32, standardDeviation, farmPlan, stepText} from './lib/model.ts';
import type {Protocol, Logit} from './lib/model.ts';
import {buildDossier} from './vendor/makefun-board.ts';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BOOTSTRAP_B = 200, BOOTSTRAP_SEED = 20261211, N_BOARD = 198;
const excluded = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'CEX']);
const wrapped = ['wrapped', 'staked', 'wsteth', 'weeth', 'reth', 'cbeth', 'frxeth', 'steth'];
const eligible = (p: Protocol) => p.symbol === null && !excluded.has(p.category) &&
  !wrapped.some(w => p.name.toLowerCase().includes(w)) && !/v\d+\s*$/i.test(p.name) && (p.tvl_usd ?? 0) > 0;
const money = (x: number) => Math.round(x);
function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value).replace(/https?:\/\/[^\s"\\]+/g, '[source URL removed]'));
}
function agree(actual: unknown, recorded: unknown, label: string): void {
  if (typeof recorded === 'number') {
    if (typeof actual !== 'number' || !Number.isFinite(actual) || Math.abs(actual - recorded) > 0.01) throw Error(`Full-sample constant mismatch: ${label}`);
  } else if (recorded !== null && typeof recorded === 'object') {
    if (actual === null || typeof actual !== 'object' || Object.keys(actual).length !== Object.keys(recorded).length) throw Error(`Constant shape mismatch: ${label}`);
    for (const key of Object.keys(recorded)) agree(actual[key], recorded[key], `${label}.${key}`);
  } else if (actual !== recorded) throw Error(`Constant mismatch: ${label}`);
}
function copyFiles(from: string, to: string, skipData = false): string[] {
  if (!fs.existsSync(from)) return [];
  fs.mkdirSync(to, {recursive: true});
  const copied: string[] = [];
  for (const entry of fs.readdirSync(from, {withFileTypes: true}).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    if (entry.name.startsWith('.') || (skipData && ['data.js', '00-model-evidence.md'].includes(entry.name))) continue;
    const src = path.join(from, entry.name), dst = path.join(to, entry.name);
    if (entry.isDirectory()) copied.push(...copyFiles(src, dst, skipData).map(p => `${entry.name}/${p}`));
    else if (entry.isFile()) {
      if (path.resolve(src) !== path.resolve(dst)) fs.copyFileSync(src, dst);
      copied.push(entry.name);
    } else throw Error(`Refusing non-regular artifact: ${src}`);
  }
  return copied;
}
function rankedBoard(protocols: Protocol[], models: Logit[], curve: number[], watchlist: Set<string>) {
  const scored = protocols.map(p => {
    const odds = ensembleOdds(models, p), value = curveUsd(p.tvl_usd!, curve);
    return {p, odds, curve: value, implied: odds * value};
  }).sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));
  const selected = scored.slice(0, N_BOARD), present = new Set(selected.map(x => x.p.slug));
  for (const item of scored) if (watchlist.has(item.p.slug) && !present.has(item.p.slug)) {
    let index = -1;
    for (let i = 0; i < selected.length; i++) if (!watchlist.has(selected[i].p.slug) && (index < 0 || selected[i].implied < selected[index].implied)) index = i;
    if (index < 0) throw Error('Cannot guarantee watchlist');
    present.delete(selected[index].p.slug); selected[index] = item; present.add(item.p.slug);
  }
  return selected.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));
}
function sizeTest(train: Protocol[], test: Protocol[]) {
  const ols = sizeFit(train), robust = sizeFit(train, true);
  const ratios = test.map(p => p.mcap_usd! / curveUsd(p.tvl_usd!, ols));
  const miss = (fit: number[]) => median(test.map(p => Math.exp(Math.abs(Math.log(p.mcap_usd!) - Math.log(curveUsd(p.tvl_usd!, fit))))));
  return {n_train: train.length, n_test: test.length, ols_median_miss_x: miss(ols), huber_median_miss_x: miss(robust), ratios};
}
function main() {
  const start = performance.now();
  const argIndex = process.argv.indexOf('--input');
  if (argIndex >= 0 && !process.argv[argIndex + 1]) throw Error('--input requires a snapshot file or directory');
  const explicit = argIndex >= 0 ? process.argv[argIndex + 1] : null;
  let input = explicit ?? [path.join(process.cwd(), 'input/snapshot.json'), path.join(ROOT, 'kit/token-radar-01-kit/input/snapshot.json')].find(p => fs.existsSync(p));
  if (!input || !fs.existsSync(input)) throw Error('Snapshot not found; pass --input <file|directory>');
  if (fs.statSync(input).isDirectory()) input = path.join(input, 'snapshot.json');
  const snapshot = JSON.parse(fs.readFileSync(input, 'utf8'));
  const protocols: Protocol[] = snapshot.protocols, watchlist = new Set<string>(snapshot.watchlist);
  if (snapshot.as_of !== AS_OF || protocols.length !== 758 || watchlist.size !== 40) throw Error('Unexpected sealed snapshot date or universe');
  const candidates = protocols.filter(eligible), comps = protocols.filter(p => (p.mcap_usd ?? 0) > 0 && (p.tvl_usd ?? 0) > 0);
  if (comps.length !== 128 || [...watchlist].some(slug => !candidates.some(p => p.slug === slug))) throw Error('Comp count or eligible watchlist mismatch');
  const models = fitEnsemble(protocols), curve = sizeFit(comps);
  agree(models, RECORDED_LOGITS, 'odds'); agree(curve, SIZE_CURVE, 'size');
  const cv = validate(protocols), h1 = validate(protocols, 20261114, true), h2 = validate(protocols, 7, true);
  for (const [label, result, brier, auc] of [['CV', cv, 0.1876, 0.7872], ['H1', h1, 0.1813, 0.8069], ['H2', h2, 0.1930, 0.7754]] as const) {
    if (Math.abs(result.brier - brier) > 0.001 || Math.abs(result.auc - auc) > 0.002) throw Error(`${label} ensemble validation discrepancy: ${JSON.stringify(result)}`);
  }
  const baseline = {cv: validate(protocols, 11, false, false), h1: validate(protocols, 20261114, true, false), h2: validate(protocols, 7, true, false)};
  if (cv.brier >= baseline.cv.brier || h1.brier > baseline.h1.brier || h2.brier > baseline.h2.brier) throw Error('Ensemble failed Brier comparison against round-5 base features');
  const gridA = [1, 2, 3, 5, 8].flatMap(category => [0.5, 1, 2].map(feature => ({category, feature, ...validate(protocols, 11, false, false, feature, category)})));
  const gridB = [1, 2, 5].map(feature => {
    const seeds = [11, 23, 42].map(seed => ({seed, ...validate(protocols, seed, false, true, feature, 2)}));
    return {category: 2, feature, seeds, mean_brier: seeds.reduce((s, v) => s + v.brier, 0) / seeds.length, mean_auc: seeds.reduce((s, v) => s + v.auc, 0) / seeds.length};
  });
  const byTvl = [...comps].sort((a, b) => a.tvl_usd! - b.tvl_usd!);
  const first = sizeTest(byTvl.filter((_, i) => i % 5 !== 4), byTvl.filter((_, i) => i % 5 === 4));
  const random = shuffled(comps, 20261114), cut = Math.floor(comps.length * 0.8);
  const second = sizeTest(random.slice(0, cut), random.slice(cut));
  const low = percentile(first.ratios, 25), high = percentile(first.ratios, 75);
  const coverage = first.ratios.filter(r => r >= low && r <= high).length / first.ratios.length;
  const ranked = rankedBoard(candidates, models, curve, watchlist);
  const rng = mulberry32(BOOTSTRAP_SEED);
  const samples = new Map(candidates.map(p => [p.slug, {ranks: [] as number[], values: [] as number[]}]));
  const weights: number[][][] = [[], []];
  const bootStart = performance.now();
  const resample = <T,>(data: T[]) => data.map(() => data[Math.floor(rng() * data.length)]);
  for (let b = 0; b < BOOTSTRAP_B; b++) {
    const fitted = fitEnsemble(resample(protocols)), size = sizeFit(resample(comps));
    fitted.forEach((m, i) => weights[i].push(m.weights));
    const rankMap = new Map(rankedBoard(candidates, fitted, size, watchlist).map((v, i) => [v.p.slug, i + 1]));
    for (const p of candidates) {
      const record = samples.get(p.slug)!;
      record.ranks.push(rankMap.get(p.slug) ?? 199);
      record.values.push(curveUsd(p.tvl_usd!, size) * ensembleOdds(fitted, p));
    }
  }
  const bootSeconds = (performance.now() - bootStart) / 1000;
  const weightSEs = weights.map((draws, i) => {
    const names = ['intercept', ...(i === 0 ? BASE_FEATURES : CHAIN_FEATURES)];
    const all = names.map((name, j) => ({name, weight: models[i].weights[j], se: standardDeviation(draws.map(w => w[j]))}));
    return {component: i === 0 ? 'A' : 'B', all, intercept_and_top_features: [all[0], ...all.slice(1).sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)).slice(0, 5)]};
  });
  const rows = ranked.map((item, i) => {
    const {p, odds, curve, implied} = item, sample = samples.get(p.slug)!;
    const plan = farmPlan(p.name, p.chains[0] ?? 'its supported chain', p.category, implied);
    return {rank: i + 1, slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      tvl_usd: p.tvl_usd, change_7d: p.change_7d, listed_at: p.listed_at, curve_usd: money(curve), odds,
      implied_value_usd: money(implied), implied_low_usd: money(implied * low), implied_high_usd: money(implied * high),
      rank_low: percentile(sample.ranks, 10), rank_high: percentile(sample.ranks, 90),
      implied_p10_usd: money(percentile(sample.values, 10)), implied_p90_usd: money(percentile(sample.values, 90)),
      verdict: plan.verdict, drop_usd: plan.dropUsd, net_usd: plan.netUsd, net_per_hour_usd: plan.netPerHourUsd, farm_steps: plan.steps.map(stepText)};
  });
  const verdicts = {FARM: 0, MARGINAL: 0, SKIP: 0};
  rows.forEach(r => verdicts[r.verdict]++);
  const tokenBearing = protocols.filter(p => p.symbol !== null).length;
  const accounting = {total_protocols: protocols.length, ranked: rows.length, set_aside: protocols.length - tokenBearing - rows.length,
    token_bearing: tokenBearing, no_token: protocols.length - tokenBearing, eligible: candidates.length, watchlist_total: watchlist.size, watchlist_in_board: rows.filter(r => watchlist.has(r.slug)).length};
  const board = clean({title: 'Launch Aperture v2', model: 'aperture-ensemble-2', as_of: AS_OF, source: snapshot.source,
    count: rows.length, watchlist_total: watchlist.size, watchlist_in_board: accounting.watchlist_in_board,
    totals: {tvl_usd: rows.reduce((s, r) => s + r.tvl_usd!, 0), implied_value_usd: rows.reduce((s, r) => s + r.implied_value_usd, 0)}, verdicts, rows});
  const dossier = clean({title: 'Launch Aperture v2 — model evidence', as_of: AS_OF, source: snapshot.source, accounting,
    size_curve: {form: 'ln(mcap) = intercept + slope * ln(TVL)', intercept: curve[0], slope: curve[1], n_comps: comps.length,
      filter: 'mcap_usd > 0 AND tvl_usd > 0', held_out: {method: 'TVL ascending, every fifth index 4 held out', ...first,
        ratio_p25: low, ratio_p75: high, coverage_p25_p75: coverage, second_split: {method: '80/20 mulberry32 seed 20261114', ...second}}},
    odds: {form: '0.5 * sigmoid(logit A) + 0.5 * sigmoid(logit B); outcome = symbol != null',
      components: models.map((m, i) => ({name: i === 0 ? 'A' : 'B', features: i === 0 ? BASE_FEATURES : CHAIN_FEATURES, ...m})),
      preprocessing: 'Training-only population means/scales and category sets; unseen category intercept 0. Missing listed_at = 1 year. No mcap/gecko/symbol predictors.',
      fitting: 'Block Newton/IRLS; max 60 iterations, stop max |delta| < 1e-8; intercept starts at training base-rate log-odds',
      validation: {method: 'Average component predictions on identical held-out rows before scoring; training-only preprocessing',
        cv: {method: '5-fold mulberry32 seed 11', ...cv}, h1: {method: '80/20 seed 20261114', ...h1}, h2: {method: '80/20 seed 7', ...h2}, round5_base5_same_harness: baseline,
        targets: {brier_max: 0.175, auc_min: 0.80}},
      penalty_grid: {A: {method: 'Recomputed round-5 grid, 5-fold seed 11; selected feature 2/category 2', cells: gridA},
        B: {method: 'Component B only; 5-fold seeds 11/23/42; ensemble validation is separately reported above', selected_feature: 2, selected_category: 2, cells: gridB}}},
    bootstrap: {B: BOOTSTRAP_B, seed: BOOTSTRAP_SEED, method: 'Independently resample 758 protocols and 128 comps with replacement per replicate; refit both logits and OLS; rank eligible protocols with watchlist guarantee; outside top 198 = rank 199. Linear-interpolated P10/P90; SE uses sample standard deviation across refits.', weight_SEs: weightSEs},
    farm: {...FARM, drop_formula: 'implied_value_usd * 0.075 / 2000; odds already included', verdict_rule: 'FARM net/h >= 100; MARGINAL net/h >= 0; else SKIP', verdicts,
      tbill_gain_usd: TBILL_GAIN, tbill_formula: '100 * (1.05 ** (12/52) - 1)', comparison: 'Compare net drop after gas to T-bill gain over the same 12 weeks; deposit principal is returned only under the scenario assumptions.',
      plan_totals: {gas_usd: 28, minutes: 135, transactions: farmPlan('Example', 'Ethereum', 'Dexs', 0).txCount}},
    range: {low_factor: low, high_factor: high, note: 'P25/P75 actual/predicted on first size split; descriptive coverage on those same residuals, not an independent coverage test.'},
    term_selection: termSelection(), top: rows.slice(0, 10).map(r => ({rank: r.rank, slug: r.slug, name: r.name,
      category: r.category, implied_value_usd: r.implied_value_usd, odds: r.odds, verdict: r.verdict,
      net_per_hour_usd: r.net_per_hour_usd, rank_low: r.rank_low, rank_high: r.rank_high})),
    method_notes: [
      'Outcome is current recorded token presence, not a future launch, timing forecast or airdrop probability. Market-cap and gecko fields never enter odds predictors.',
      'Both CV targets (Brier <= 0.175 / AUC >= 0.80) are missed. The ensemble improves round 5 Brier on CV, H1 and H2; holdout AUC is effectively tied and slightly lower on H1.',
      'The top-10 claimed Brier 0.159–0.172 is not reproducible from this snapshot with honest validation; their withheld source prevents independent verification.',
      'Snapshot is fixed at 2026-11-14; age uses 365.25 days/year as specified in Session A, whereas reference experiments use 365.',
      'Full-sample constants are checked at runtime; bootstrap ranges describe refitting sensitivity conditional on this snapshot and modeling assumptions.',
      'The board ranks 198 eligible rows, reserving places for all 40 watchlist rows. No symbol, excluded categories, wrapped/staked names and trailing vN filters define eligibility.',
      'Farm plans are hypothetical category-specific scenarios. Verify supported actions, slashing, liquidation, lockups, fees and eligibility; no drop is guaranteed. Gas and time are fixed scenario budgets.',
      'Equal allocation of a 7.5% drop pool to 2000 farmers and returned $100 principal are assumptions; net excludes deposit loss, market moves, opportunity cost of work and extra trading fees.',
    ]});
  const out = path.resolve(process.env.MAKEFUN_OUTPUT_DIR ?? ROOT);
  fs.mkdirSync(out, {recursive: true});
  fs.writeFileSync(path.join(out, 'board.json'), JSON.stringify(board) + '\n');
  copyFiles(path.join(ROOT, 'dashboard'), path.join(out, 'dashboard'), true);
  const shots = copyFiles(path.join(ROOT, 'screenshots'), path.join(out, 'screenshots')).filter(p => /\.(png|jpe?g)$/i.test(p));
  if (shots.length < 3) throw Error(`Session B must add screenshots/: found ${shots.length} images; need at least 3 real screenshots (board, detail, filtered view).`);
  fs.mkdirSync(path.join(out, 'dashboard'), {recursive: true});
  // Keep the evidence readable in buildDossier even when the large data.js line is cut.
  const evidencePath = path.join(out, 'dashboard/00-model-evidence.md');
  if (fs.existsSync(evidencePath)) fs.unlinkSync(evidencePath);
  fs.writeFileSync(evidencePath, '# Runtime model evidence\n\n' + JSON.stringify(dossier) + '\n');
  const data = {...board, dossier, comps: comps.map(p => ({slug: p.slug, name: p.name, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, category: p.category})), watchlist: [...watchlist].sort()};
  // Unlink any old generated file: data.js must be newly created, including on read-only-copy reruns.
  const dataPath = path.join(out, 'dashboard/data.js');
  if (fs.existsSync(dataPath)) fs.unlinkSync(dataPath);
  fs.writeFileSync(dataPath, 'window.LAUNCH_APERTURE_DATA = ' + JSON.stringify(data).replace(/</g, '\\u003c') + ';\n');
  fs.writeFileSync(path.join(out, 'dossier.json'), buildDossier(out, {text_max_bytes: 65536, screenshots: {max: 4, max_bytes: 524288}, dashboard: {max_files: 400, max_bytes: 4194304}}));
  if (fs.statSync(path.join(out, 'dossier.json')).size > 1572864) throw Error('Dossier exceeds gate 1.5 MiB');
  console.log(`rows ${rows.length}; watchlist ${accounting.watchlist_in_board}/${watchlist.size}; accounting ${protocols.length} = ${rows.length} ranked + ${accounting.set_aside} set-aside + ${tokenBearing} token-bearing`);
  console.log(`size curve intercept ${curve[0]}; slope ${curve[1]}; comps ${comps.length}`);
  console.log(`size every-fifth OLS ${first.ols_median_miss_x}x / Huber ${first.huber_median_miss_x}x; 80/20 OLS ${second.ols_median_miss_x}x / Huber ${second.huber_median_miss_x}x; ratios ${low}–${high}; coverage ${coverage}`);
  for (const [label, result] of [['CV', cv], ['H1', h1], ['H2', h2]] as const) console.log(`odds ${label} Brier ${result.brier}; AUC ${result.auc}; constant Brier ${result.constant_baseline_brier}; constant AUC 0.5`);
  console.log(`bootstrap B ${BOOTSTRAP_B}; seed ${BOOTSTRAP_SEED}; runtime ${bootSeconds.toFixed(3)} s; total runtime ${((performance.now() - start) / 1000).toFixed(3)} s`);
  console.log(`verdicts ${JSON.stringify(verdicts)}`);
  console.log(`top 5 ${JSON.stringify(rows.slice(0, 5).map(r => ({rank: r.rank, name: r.name, implied_value_usd: r.implied_value_usd, verdict: r.verdict})))}`);
  console.log(`files written: ${out}/board.json; ${out}/dashboard/ (data.js and 00-model-evidence.md fresh); ${out}/screenshots/ (${shots.length} images); ${out}/dossier.json (last)`);
}

function termSelection() {
  const unknown = 'Separate H1/H2 results were not supplied; no result inferred.';
  const table: {term: string; decision: string; evidence: string; two_held_out_tests: unknown}[] = [];
  for (const term of BASE_FEATURES) table.push({term, decision: 'KEPT (base 5)', evidence: 'Base model evaluated on CV and both holdouts; individual-term ablations not supplied.', two_held_out_tests: 'Base5 H1 Brier 0.1815/AUC 0.8074; H2 0.1958/0.7756 (verified reference harness).'});
  table.push({term: 'Chain identity (10 features), 50/50 ensemble', decision: 'KEPT', evidence: '3-seed CV Brier 0.1908 → 0.1876; chain identity supplies the gain.', two_held_out_tests: 'H1 0.1813/0.8069 vs base 0.1815/0.8074; H2 0.1930/0.7754 vs base 0.1958/0.7756. Runtime seed-11 CV is reported separately.'});
  for (const term of ['|7d change| volatility', 'logTVL × log1p(age)', 'logTVL minus category-median logTVL', 'Peer odds: leave-one-out same-category same-TVL-tercile token rate']) table.push({term, decision: 'DROPPED', evidence: 'No gain over base 5 (exp2 summary in DESIGN.md).', two_held_out_tests: unknown});
  for (const [term, evidence] of [
    ['Name tokens (swap/dao/finance/...)', 'CV Brier 0.1939, worse (exp4).'],
    ['Isotonic calibration', 'CV Brier 0.1956, worse (exp4).'],
    ['GBM', 'CV Brier 0.2017, worse (exp3).'],
    ['Random forest', 'CV Brier 0.2001, worse (exp3).'],
    ['kNN', 'CV Brier 0.2009, worse (exp3).'],
    ['Category intercepts in size curve', 'Random CV median miss 3.89x vs OLS 3.65x (exp5b).'],
    ['Extra size terms: age, chains, change', 'Median miss 3.67x vs OLS 3.65x (exp5b).'],
  ]) table.push({term, decision: 'DROPPED', evidence, two_held_out_tests: unknown});
  table.push({term: 'Huber size curve', decision: 'DROPPED (tie); keep OLS', evidence: 'Walk-forward median miss 2.70x vs OLS 2.69x (design).', two_held_out_tests: 'Both every-fifth and seed-20261114 holdout recomputed in size_curve.held_out; approximately 3.80x vs 3.72x and 3.67x vs 3.67x.'});
  return table;
}
main();
