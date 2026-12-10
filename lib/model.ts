// Launch Aperture v2: deterministic ensemble fitting and costed farm scenarios.
export interface Protocol {
  slug: string; name: string; category: string; chains: string[];
  tvl_usd: number | null; change_7d: number | null; listed_at: string | null;
  symbol: string | null; mcap_usd: number | null; gecko_id: string | null;
}
export const AS_OF = '2026-11-14';
export const SIZE_CURVE = [6.964566512435219, 0.5222655485140031];
export const BASE_FEATURES = ['log10 TVL', 'log1p age (365.25 days/year)', 'log1p chain count', '7d change clipped ±0.5', 'missing date'];
export const CHAIN_NAMES = ['Ethereum', 'BSC', 'Arbitrum', 'Solana', 'Base', 'Polygon', 'Avalanche', 'Optimism'];
export const CHAIN_FEATURES = [...BASE_FEATURES, ...CHAIN_NAMES.map(c => `chain ${c}`), 'is Ethereum', 'is L2'];
const L2 = new Set(['Arbitrum', 'Optimism', 'Base', 'zkSync Era', 'Linea', 'Scroll']);
export interface Logit {
  chain: boolean; means: number[]; scales: number[]; weights: number[];
  category_intercepts: Record<string, number>;
  penalties: {intercept: number; feature: number; category: number};
}
export function features(p: Protocol, chain = false): number[] {
  const age = p.listed_at === null ? 1 : Math.max(0, (Date.parse(AS_OF) - Date.parse(p.listed_at)) / (365.25 * 86400000));
  const x = [Math.log10(Math.max(1, p.tvl_usd ?? 1)), Math.log1p(age), Math.log1p(p.chains.length),
    Math.max(-0.5, Math.min(0.5, p.change_7d ?? 0)), Number(p.listed_at === null)];
  return chain ? [...x, ...CHAIN_NAMES.map(c => Number(p.chains.includes(c))), Number(p.chains.includes('Ethereum')), Number(p.chains.some(c => L2.has(c)))] : x;
}
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
function linearSolve(h: number[][], g: number[]): number[] {
  const a = h.map((r, i) => [...r, g[i]]), n = g.length;
  for (let k = 0; k < n; k++) {
    let pivot = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[pivot][k])) pivot = i;
    [a[k], a[pivot]] = [a[pivot], a[k]];
    if (Math.abs(a[k][k]) < 1e-14) throw Error('Singular ridge system');
    for (let i = k + 1; i < n; i++) {
      const factor = a[i][k] / a[k][k];
      for (let j = k; j <= n; j++) a[i][j] -= factor * a[k][j];
    }
  }
  const result = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let v = a[i][n];
    for (let j = i + 1; j < n; j++) v -= a[i][j] * result[j];
    result[i] = v / a[i][i];
  }
  return result;
}
// Eliminate the diagonal category block, then solve the small feature block.
export function fitLogit(rows: Protocol[], chain = false, feature = 2, category = 2): Logit {
  const raw = rows.map(p => features(p, chain)), nf = raw[0].length, d = nf + 1;
  const means = raw[0].map((_, j) => raw.reduce((s, x) => s + x[j], 0) / raw.length);
  const scales = means.map((m, j) => Math.sqrt(raw.reduce((s, x) => s + (x[j] - m) ** 2, 0) / raw.length) || 1);
  const cats = [...new Set(rows.map(p => p.category))].sort();
  const lookup = new Map(cats.map((c, i) => [c, i]));
  const ci = rows.map(p => lookup.get(p.category)!);
  const xs = raw.map(x => [1, ...x.map((v, j) => (v - means[j]) / scales[j])]);
  const w = Array(d).fill(0), cw = Array(cats.length).fill(0);
  const rate = rows.filter(p => p.symbol !== null).length / rows.length;
  if (rate <= 0 || rate >= 1) throw Error('Logit training requires both outcomes');
  w[0] = Math.log(rate / (1 - rate));
  const pen = w.map((_, j) => j === 0 ? 1e-8 : feature);
  for (let iteration = 0; iteration < 60; iteration++) {
    const g = w.map((v, j) => v * pen[j]), gc = cw.map(v => v * category);
    const a = w.map((_, j) => w.map((_, k) => j === k ? pen[j] : 0));
    const b = w.map(() => Array(cats.length).fill(0)), diagonal = cw.map(() => category);
    for (let i = 0; i < rows.length; i++) {
      const x = xs[i], c = ci[i];
      let z = cw[c];
      for (let j = 0; j < d; j++) z += x[j] * w[j];
      const p = sigmoid(z), error = p - Number(rows[i].symbol !== null), variance = p * (1 - p);
      gc[c] += error; diagonal[c] += variance;
      for (let j = 0; j < d; j++) {
        g[j] += error * x[j]; b[j][c] += variance * x[j];
        for (let k = 0; k <= j; k++) a[j][k] += variance * x[j] * x[k];
      }
    }
    for (let j = 0; j < d; j++) for (let k = 0; k < j; k++) a[k][j] = a[j][k];
    for (let c = 0; c < cats.length; c++) for (let j = 0; j < d; j++) {
      g[j] -= b[j][c] * gc[c] / diagonal[c];
      for (let k = 0; k < d; k++) a[j][k] -= b[j][c] * b[k][c] / diagonal[c];
    }
    const delta = linearSolve(a, g);
    const dc = gc.map((v, c) => (v - b.reduce((s, row, j) => s + row[c] * delta[j], 0)) / diagonal[c]);
    for (let j = 0; j < d; j++) w[j] -= delta[j];
    for (let c = 0; c < cw.length; c++) cw[c] -= dc[c];
    if (Math.max(...delta.map(Math.abs), ...dc.map(Math.abs)) < 1e-8) break;
    if (iteration === 59) throw Error('Ridge solver failed to converge');
  }
  return {chain, means, scales, weights: w, category_intercepts: Object.fromEntries(cats.map((c, i) => [c, cw[i]])), penalties: {intercept: 1e-8, feature, category}};
}
export function predict(m: Logit, p: Protocol): number {
  return sigmoid(m.weights[0] + features(p, m.chain).reduce((s, v, j) => s + m.weights[j + 1] * (v - m.means[j]) / m.scales[j], 0) + (m.category_intercepts[p.category] ?? 0));
}
export const fitEnsemble = (rows: Protocol[]) => [fitLogit(rows), fitLogit(rows, true)];
export const ensembleOdds = (models: Logit[], p: Protocol) => (predict(models[0], p) + predict(models[1], p)) / 2;
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled<T>(items: T[], seed: number): T[] {
  const copy = [...items], rng = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function metrics(probs: number[], y: number[], baseline: number[]) {
  const brier = (p: number[]) => p.reduce((s, v, i) => s + (v - y[i]) ** 2, 0) / y.length;
  const order = probs.map((p, i) => ({p, y: y[i]})).sort((a, b) => a.p - b.p);
  const positives = y.reduce((a, b) => a + b, 0); let rankSum = 0;
  for (let i = 0; i < order.length;) {
    let end = i + 1;
    while (end < order.length && order[end].p === order[i].p) end++;
    for (let j = i; j < end; j++) rankSum += order[j].y * (i + 1 + end) / 2;
    i = end;
  }
  return {brier: brier(probs), auc: (rankSum - positives * (positives + 1) / 2) / (positives * (y.length - positives)), constant_baseline_brier: brier(baseline), constant_baseline_auc: 0.5, n_test: y.length};
}
export function validate(rows: Protocol[], seed = 11, holdout = false, component: null | boolean = null, feature = 2, category = 2) {
  const order = shuffled(rows.map((_, i) => i), seed), probs = Array(rows.length).fill(0), bases = [...probs];
  const evaluate = (train: Protocol[], test: number[]) => {
    const models = component === null ? fitEnsemble(train) : [fitLogit(train, component, feature, category)];
    const base = train.filter(p => p.symbol !== null).length / train.length;
    for (const i of test) { probs[i] = component === null ? ensembleOdds(models, rows[i]) : predict(models[0], rows[i]); bases[i] = base; }
  };
  let tested = order;
  if (holdout) {
    const cut = Math.floor(rows.length * 0.8); tested = order.slice(cut);
    evaluate(order.slice(0, cut).map(i => rows[i]), tested);
  } else for (let f = 0; f < 5; f++) {
    const test = new Set(order.filter((_, i) => i % 5 === f));
    evaluate(rows.filter((_, i) => !test.has(i)), [...test]);
  }
  return metrics(tested.map(i => probs[i]), tested.map(i => Number(rows[i].symbol !== null)), tested.map(i => bases[i]));
}
export function percentile(values: number[], p: number): number {
  const s = [...values].sort((a, b) => a - b), x = (s.length - 1) * p / 100;
  return s[Math.floor(x)] + (s[Math.ceil(x)] - s[Math.floor(x)]) * (x % 1);
}
export const median = (x: number[]) => percentile(x, 50);
export function ols(x: number[], y: number[], weights = x.map(() => 1)): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const mx = x.reduce((s, v, i) => s + v * weights[i], 0) / sum, my = y.reduce((s, v, i) => s + v * weights[i], 0) / sum;
  const slope = x.reduce((s, v, i) => s + weights[i] * (v - mx) * (y[i] - my), 0) / x.reduce((s, v, i) => s + weights[i] * (v - mx) ** 2, 0);
  return [my - slope * mx, slope];
}
export function huber(x: number[], y: number[]): number[] {
  let fit = ols(x, y);
  for (let i = 0; i < 60; i++) {
    const residual = y.map((v, j) => v - fit[0] - fit[1] * x[j]), center = median(residual);
    const scale = 1.4826 * median(residual.map(v => Math.abs(v - center))) || 1;
    const next = ols(x, y, residual.map(v => Math.min(1, 1.345 * scale / Math.abs(v))));
    const delta = Math.max(...next.map((v, j) => Math.abs(v - fit[j]))); fit = next;
    if (delta < 1e-8) break;
  }
  return fit;
}
export const sizeFit = (rows: Protocol[], robust = false) => (robust ? huber : ols)(rows.map(p => Math.log(p.tvl_usd!)), rows.map(p => Math.log(p.mcap_usd!)));
export const curveUsd = (tvl: number, fit = SIZE_CURVE) => Math.exp(fit[0] + fit[1] * Math.log(tvl));
export const standardDeviation = (x: number[]) => {
  const mean = x.reduce((a, b) => a + b, 0) / x.length;
  return Math.sqrt(x.reduce((s, v) => s + (v - mean) ** 2, 0) / (x.length - 1));
};

export const FARM = {drop_share: 0.075, farmers: 2000, deposit_usd: 100, gas_usd: 28, hours: 2.25, weeks: 12, annual_tbill_rate: 0.05};
export const TBILL_GAIN = FARM.deposit_usd * ((1 + FARM.annual_tbill_rate) ** (FARM.weeks / 52) - 1);
export interface FarmStep {step: number; action: string; costUsd: number; minutes: number; txCount: number}
export function farmSteps(name: string, chain: string, category: string): FarmStep[] {
  // These are scenario budgets, not promises of actual protocol rewards or fees.
  const variants: Record<string, string[]> = {
    Dexs: [`Swap a small part of the $100 budget on ${name}`, `Provide the remaining budget as liquidity; check impermanent-loss exposure`, `Review pool depth and rebalance within the original $100 budget`, `Remove liquidity, settle swaps and check whether a drop is claimable`],
    Lending: [`Supply the $100 budget to ${name}; check collateral and withdrawal terms`, `If supported, borrow a small amount within the deposit budget and keep health factor conservative`, `Review health factor and repay borrowing if liquidation risk rises`, `Repay all debt, withdraw supply and check whether a drop is claimable`],
    Yield: [`Deposit the $100 budget into a supported ${name} yield strategy`, `Stake the receipt only if supported; read lockup and withdrawal terms`, `Review the strategy and compound any available rewards`, `Unstake, redeem the strategy and check whether a drop is claimable`],
    Derivatives: [`Fund ${name} with the $100 budget and inspect margin requirements`, `Open a small position with a hedge only if supported; budget trading fees separately`, `Review hedge and margin; reduce exposure before liquidation risk increases`, `Close the position and hedge, withdraw and check whether a drop is claimable`],
    Restaking: [`Deposit the $100 budget into a supported ${name} restaking route`, `Restake only after reviewing slashing risk, operator and withdrawal delay`, `Review operator exposure and any supported restaking rewards`, `Request unstaking early enough for the delay, redeem and check drop eligibility`],
    default: [`Deposit the $100 budget into a supported ${name} product`, `Activate a supported rewards route after checking lockup terms`, `Review usage and maintain activity within the original $100 budget`, `Withdraw at week 12 if permitted and check whether a drop is claimable`],
  };
  const key = category === 'Yield Aggregator' ? 'Yield' : category === 'Liquid Restaking' ? 'Restaking' : category;
  const actions = variants[key] ?? variants.default;
  const steps = [
    `Inspect ${name} on ${chain}; verify the official app, contract and risk disclosures`,
    `Bridge funds to ${chain} if needed; reserve gas outside the $100 deposit`,
    `Swap into the supported deposit asset on ${chain}; inspect approval limits`,
    actions[0], `Check whether ${name} actually offers points; record eligibility without assuming a token`,
    actions[1], `Set a week-6 reminder and record the position and withdrawal conditions`,
    actions[2], `Review supported rewards and eligibility over 12 weeks; avoid adding unbudgeted capital`, actions[3],
  ];
  const costs = [0, 4, 3, 6, 0, 5, 0, 4, 3, 3], minutes = [5, 15, 10, 10, 5, 10, 5, 15, 20, 40], txs = [0, 1, 2, 2, 0, 1, 0, 1, 3, 2];
  return steps.map((action, i) => ({step: i + 1, action, costUsd: costs[i], minutes: minutes[i], txCount: txs[i]}));
}
export function stepText(step: FarmStep): string {
  const text = `${step.action} Cost: $${step.costUsd}. Time: ${step.minutes} min. Txs: ${step.txCount}.`;
  if (text.length < 20 || text.length > 600) throw Error('Farm step outside text contract');
  return text;
}
export function farmPlan(name: string, chain: string, category: string, implied: number) {
  const dropUsd = implied * FARM.drop_share / FARM.farmers, netUsd = dropUsd - FARM.gas_usd, netPerHourUsd = netUsd / FARM.hours;
  const steps = farmSteps(name, chain, category);
  return {dropUsd, netUsd, netPerHourUsd, verdict: netPerHourUsd >= 100 ? 'FARM' : netPerHourUsd >= 0 ? 'MARGINAL' : 'SKIP',
    gasUsd: FARM.gas_usd, hours: FARM.hours, weeks: FARM.weeks, steps, txCount: steps.reduce((s, x) => s + x.txCount, 0),
    tbillGainUsd: TBILL_GAIN, netMinusTbillUsd: netUsd - TBILL_GAIN};
}

// Recorded full-sample fits; main.ts independently refits and checks every constant.
export const RECORDED_LOGITS: Logit[] = [
  {
    "chain": false,
    "means": [
      7.702070502697378,
      0.9632253393623191,
      1.2855786156483924,
      -0.3551114775725594,
      0.14907651715039577
    ],
    "scales": [
      0.785123612633641,
      0.44811679277633887,
      0.8376306580040118,
      0.3291993484441043,
      0.35616387967437513
    ],
    "weights": [
      0.2588555107401041,
      0.16511504172444894,
      0.6857570217961364,
      0.27012802500039057,
      -0.13498566409165424,
      0.6189028285493354
    ],
    "category_intercepts": {
      "AI Agents": 0.36378738254409654,
      "Algo-Stables": 0.19444511729775274,
      "Anchor BTC": -0.08026704746139794,
      "Basis Trading": 0.6700599147416887,
      "Bridge": -0.4343735150004889,
      "CDP": -0.13244606783052126,
      "CDP Manager": -0.22285874693048605,
      "CEX": -1.867274290281069,
      "Canonical Bridge": -0.5239206551238133,
      "CeDeFi": -0.28462329144659565,
      "Chain": -0.5640596449446592,
      "Collateral Management": 0.2506502838846041,
      "Collateral Markets": -0.2695413824966463,
      "Cross Chain Bridge": 0.37277520604002534,
      "Crypto Card Issuer": -0.08122522528529812,
      "DOR": 0.18053776358666954,
      "Decentralized AI": 0.3042351363201044,
      "Decentralized BTC": -0.22857989465254333,
      "Derivatives": 0.12050418423626347,
      "Dexs": 0.9921352119736571,
      "Dual-Token Stablecoin": -0.13805785971327722,
      "Farm": -0.12114021937570241,
      "Governance Incentives": 0.03151052373730784,
      "Indexes": 0.13286601935189976,
      "Insurance": -0.053958727953948536,
      "Interest Rate Derivatives": -0.1659683414633106,
      "Launchpad": 0.541087627505873,
      "Lending": 1.000957688623501,
      "Leveraged Farming": 0.3522516502545889,
      "Liquid Restaking": 0.13665853928279162,
      "Liquid Staking": -0.24451587843881037,
      "Liquidity Manager": -0.012709828867196677,
      "NFT Marketplace": 0.14123843070425382,
      "OTC Marketplace": -0.15401765974990153,
      "Onchain Capital Allocator": -0.6670959483276124,
      "Options": 0.5229749105464662,
      "Options Vault": -0.19807582739158433,
      "Payments": -0.13439563218253497,
      "Prediction Market": -0.21177121120959858,
      "Privacy": 0.22445475691979544,
      "RWA": 0.15867399192828746,
      "Reserve Currency": 0.1377161284402928,
      "Restaked BTC": -0.217476498909544,
      "Restaking": 0.29959568548937254,
      "Risk Curators": -1.085496747788174,
      "Stablecoin Issuer": 0.2386100824150234,
      "Stablecoin Wrapper": -0.25619492479140843,
      "Staking Pool": -0.1654668586819035,
      "Synthetics": 0.4661218872611082,
      "Token Locker": 0.44495798308938567,
      "Uncollateralized Lending": -0.12890109778613637,
      "Yield": 0.3896241118627799,
      "Yield Aggregator": -0.024017192659146005
    },
    "penalties": {
      "intercept": 1e-8,
      "feature": 2,
      "category": 2
    }
  },
  {
    "chain": true,
    "means": [
      7.702070502697378,
      0.9632253393623191,
      1.2855786156483924,
      -0.3551114775725594,
      0.14907651715039577,
      0.5593667546174143,
      0,
      0.24802110817941952,
      0.20052770448548812,
      0.23218997361477572,
      0.16094986807387862,
      0.16490765171503957,
      0.15435356200527706,
      0.5593667546174143,
      0.31926121372031663
    ],
    "scales": [
      0.785123612633641,
      0.44811679277633887,
      0.8376306580040118,
      0.3291993484441043,
      0.35616387967437513,
      0.4964630786334429,
      1,
      0.43186414307843674,
      0.4003952350106904,
      0.4222295462986296,
      0.36748470449922005,
      0.3710971815048871,
      0.36128733703461197,
      0.4964630786334429,
      0.46619040223297914
    ],
    "weights": [
      0.24073259966007507,
      0.17064745706127746,
      0.670737735635062,
      -0.48141031688808544,
      -0.15917146399522855,
      0.587459599354557,
      0.1270897112682857,
      0,
      0.05699531419218698,
      -0.03967116510474782,
      0.22426734726469313,
      0.3083036759387694,
      0.1008536974723809,
      0.1664450587621128,
      0.12708971126828547,
      0.11742463300833497
    ],
    "category_intercepts": {
      "AI Agents": 0.29609565412835465,
      "Algo-Stables": 0.22621694914008128,
      "Anchor BTC": -0.02827117081130689,
      "Basis Trading": 0.6808643300862632,
      "Bridge": -0.36688219506702074,
      "CDP": -0.06261288745607758,
      "CDP Manager": -0.336684720160072,
      "CEX": -1.8808700978141883,
      "Canonical Bridge": -0.6623579852713707,
      "CeDeFi": -0.22032511075009062,
      "Chain": -0.5340312317595972,
      "Collateral Management": 0.21844896524686652,
      "Collateral Markets": -0.30127869937625534,
      "Cross Chain Bridge": 0.27428675371420425,
      "Crypto Card Issuer": -0.06332870328774666,
      "DOR": 0.18691010660000526,
      "Decentralized AI": 0.32555731068839094,
      "Decentralized BTC": -0.21089561072481586,
      "Derivatives": 0.18667175899476846,
      "Dexs": 1.1378232851221777,
      "Dual-Token Stablecoin": -0.09363184704372086,
      "Farm": -0.06267192474568055,
      "Governance Incentives": 0.08022469800650094,
      "Indexes": 0.11442095634981392,
      "Insurance": -0.050544736994236665,
      "Interest Rate Derivatives": -0.18287179736321785,
      "Launchpad": 0.4627722950319584,
      "Lending": 1.1024744568607467,
      "Leveraged Farming": 0.35177875691739363,
      "Liquid Restaking": 0.1135265016718191,
      "Liquid Staking": -0.0586947891236082,
      "Liquidity Manager": -0.007476334120666244,
      "NFT Marketplace": 0.1500592008560715,
      "OTC Marketplace": -0.12806067894881892,
      "Onchain Capital Allocator": -0.7543875831406037,
      "Options": 0.5613987931597929,
      "Options Vault": -0.19100652187878922,
      "Payments": -0.15586108456565548,
      "Prediction Market": -0.2075655440009566,
      "Privacy": 0.09630532846738694,
      "RWA": 0.18129939209023826,
      "Reserve Currency": 0.1150893119616427,
      "Restaked BTC": -0.1880097608339487,
      "Restaking": 0.4219970469668648,
      "Risk Curators": -1.2717678488447008,
      "Stablecoin Issuer": 0.21423713945607803,
      "Stablecoin Wrapper": -0.2543397544220324,
      "Staking Pool": -0.05271223994607019,
      "Synthetics": 0.35642863705920125,
      "Token Locker": 0.30233597164965365,
      "Uncollateralized Lending": -0.14929406214862007,
      "Yield": 0.40381496607432116,
      "Yield Aggregator": -0.08460364449706838
    },
    "penalties": {
      "intercept": 1e-8,
      "feature": 2,
      "category": 2
    }
  }
];
