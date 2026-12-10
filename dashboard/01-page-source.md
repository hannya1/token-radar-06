# Exact index.html source mirror

The kit stops source inclusion at data.js; this mirror keeps the later index.html visible.

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Launch Aperture v2</title><link rel="stylesheet" href="app.css">
<script defer src="data.js"></script><script defer src="app.js"></script>
</head>
<body>
<header class="mast"><a href="#" class="brand"><span class="mark">◉</span> APERTURE <b>/ 02</b></a><span id="snapshot"></span><span class="offline">● SEALED SNAPSHOT · OFFLINE</span></header>
<div class="hero"><div class="eyebrow">TOKEN RESEARCH / EVIDENCE BEFORE CONVICTION</div><h1>Launch Aperture <em>v2</em></h1><p class="tagline">Price the possibility. See the uncertainty. Cost the route.</p><p id="hero-evidence"></p><div class="hero-art" aria-hidden="true"><i></i><i></i><i></i><span>VALUE × ODDS</span></div></div>
<main>
<nav aria-label="Dashboard views"><button data-tab="board" class="active">01 / Opportunity board</button><button data-tab="live">02 / Live tokens</button><button data-tab="proof">03 / Proof & checks</button><a href="METHOD.md">Read the method ↗</a></nav>
<section id="board" class="view">
<div id="kpis" class="kpis"></div><div id="integrity" class="integrity"></div>
<div class="board-layout"><div class="board-main"><div class="section-title"><div><span class="eyebrow">THE PRE-TOKEN UNIVERSE</span><h2>Opportunity board</h2></div><div class="exports"><button id="csv">↓ CSV</button><button id="json">↓ JSON</button></div></div>
<div class="filters"><label>Search<input id="search" type="search" placeholder="Find a protocol…"></label><label>Verdict<select id="verdict"><option value="">All verdicts</option><option>FARM</option><option>MARGINAL</option><option>SKIP</option></select></label><label>Category<select id="category"><option value="">All categories</option></select></label><label>Chain<select id="chain"><option value="">All chains</option></select></label></div>
<p id="board-count" class="count" aria-live="polite"></p><div class="table-wrap"><table id="board-table"><thead><tr><th data-key="rank">Rank</th><th data-key="name">Protocol</th><th data-key="category">Category</th><th data-key="tvl_usd">TVL</th><th data-key="implied_value_usd">Implied</th><th data-key="odds">Odds</th><th data-key="rank_low" title="Bootstrap rank P10–P90">Rank band</th><th data-key="verdict">Verdict</th><th data-key="net_per_hour_usd">Net/h</th></tr></thead><tbody id="board-rows"></tbody></table></div></div>
<aside><div class="panel"><span class="eyebrow">THE PRICE CLOUD</span><h3>Capital ≠ token value</h3><svg id="cloud" viewBox="0 0 320 265" role="img" aria-label="Log TVL versus log implied value scatter"></svg><p class="legend"><span class="dot FARM"></span> Farm <span class="dot MARGINAL"></span> Marginal <span class="dot SKIP"></span> Skip</p><p class="muted">Dashed: fitted size curve at 50% odds. Both axes use log₁₀ USD. Points follow the filters.</p></div><div class="panel thesis"><span class="eyebrow">READ THIS FIRST</span><h3>Presence is a proxy.</h3><p>Odds describe current token presence among snapshot peers. They are not a 12-month launch forecast.</p><div id="verdict-totals"></div><p class="muted">Implied = curve × odds. Ranges describe different kinds of uncertainty; neither is a promise.</p><a href="#proof" id="proof-link">Inspect all evidence →</a></div></aside></div>
</section>
<section id="detail" class="view" hidden></section>
<section id="live" class="view" hidden><div class="section-title"><div><span class="eyebrow">MARKET ANCHORS</span><h2>128 priced peers</h2></div><p class="muted">Positive TVL and cap · TVL descending</p></div><div id="live-table" class="table-wrap"></div></section>
<section id="proof" class="view" hidden><span class="eyebrow">AUDIT THE ASSUMPTIONS</span><h2>Proof & checks</h2><div id="proof-body"></div></section>
<footer>LAUNCH APERTURE / v2 <span>Fixed input. Refit models. Reproducible output.</span></footer>
</main>
</body></html>
```
