# Catchment Health scorecards

How the Scorecards tab rates a waterbody: what data goes in, how it is
processed, where the thresholds live, and what has to be updated by hand.

The short version: **almost everything is worked out in the browser when a
waterbody is selected**, from live services and from the settings files in
`data/`. Only two things are prepared ahead of time and need re-running when
the underlying data changes: the barriers counts (`data/barriers.json`) and
the waterbody list (`data/waterbodies.json` and `data/clip-area.json`).

## 1. How a rating is made

Every measure is rated on one five-step scale, **High (best), Good, Moderate,
Poor, Bad**. A measure with too little data is *not rated* and shows grey
("no data").

1. **A value is worked out for the waterbody** (a mean, a median, a count, a
   share, a density) from the data inside its boundary.
2. **The value is compared with that measure's thresholds**, giving a rank
   0 (High) to 4 (Bad). Code: `js/scorecards/ratings.js`.
3. **A theme's rating is the average of its rated measures.** Each rating is
   scored 1 (High) to 5 (Bad), the scores are averaged and rounded.
4. **The overall rating (the centre of the wheel) is the average of the
   rated themes**, in the same way. Themes not yet assessed are drawn grey
   and don't count.

A threshold is the *edge* of a band, and a value on the edge falls in the
better band:

* **"Lower is better"** measures: at or below the High figure is High, at or
  below Good is Good, and so on. Above the last figure is Bad.
* **"Higher is better"** measures: at or above the High figure is High, and
  so on. Below the last figure is Bad.

## 2. The measures and their thresholds

The themes and their measures are listed in
`CATCHMENT_HEALTH_SPOKES` (`js/scorecards/config.js`). Eight themes; five are rated
and three are placeholders.

| Theme | Measures | Rated? |
|---|---|---|
| Recreation | Visible Pollution (E. coli not yet) | yes |
| River Recovery | Action | yes |
| Biodiversity | Wildlife, Invasives, Invertebrates | yes |
| Habitat and Naturalness | Habitat, Barriers | yes |
| Nutrients and Sediment | Orthophosphate, Nitrate, Nitrite, Ammonia, Turbidity, Conductivity | yes |
| Chemicals | Metals, Pharma, PFAS | no |
| Drought | Flow, Abstraction | no |
| Flooding | Flow | no |

### Minimum data

A waterbody is only rated on a measure when it has enough data in the period.

| Measures | Minimum |
|---|---|
| Nutrients, Wildlife, Invasives, Visible Pollution | 2 sites and 6 readings (surveys for the survey-based ones), counted across every source switched on. For MoRPh, a *site* is a subreach and a *survey* is a module. |
| Invertebrates (Riverfly) | 2 sites and 6 samples. Only samples from 1 January 2026 on. |
| Habitat (MoRPh) | 2 subreaches, or one subreach of 10 modules (a full MoRPh10). |
| Barriers | 5 km of mapped river in the waterbody. |
| Action | None needed, but a waterbody with no delivered interventions is *not rated* (not Bad). |

### Nutrients and sediment

Thresholds are the agreed National River Survey bands. They are held **once**,
in `data/catalog.json` (`metrics[].scale.breaks`), and shared with the
Determinand explorer so the two can't disagree. A reading at or below the
first figure is High, then Good, Moderate, Poor, and above the last is Bad.

| Determinand | Unit | High | Good | Moderate | Poor | Bad | Rolled up as |
|---|---|---|---|---|---|---|---|
| Orthophosphate | mg/L PO₄ | ≤ 0.1 | ≤ 0.3 | ≤ 0.75 | ≤ 1 | > 1 | mean |
| Nitrate | mg/L N | ≤ 0.5 | ≤ 2 | ≤ 5 | ≤ 20 | > 20 | median |
| Nitrite | mg/L N | 0 | ≤ 0.15 | ≤ 0.3 | ≤ 1.5 | > 1.5 | median |
| Ammonia | mg/L | 0 | ≤ 0.5 | ≤ 1 | ≤ 3 | > 3 | median |
| Turbidity | NTU | ≤ 12 | ≤ 25 | ≤ 50 | ≤ 100 | > 100 | mean |
| Conductivity | µS/cm | ≤ 500 | ≤ 1000 | ≤ 1500 | ≤ 2000 | > 2000 | mean |

The statistic (mean or median) is set per measure in `data/scorecard.json`
(`measures.<key>.rating.statistic`).

How readings are read: every reading is first converted to the measure's
unit (for example phosphorus as P to phosphate by × 3.066, set per dataset in
`data/catalog.json`). Values outside an instrument's plausible range are left
out. A reading recorded as a *range* counts at the bottom of the range; a
reading *below a limit of detection* counts as 0 and one *at a limit* counts
at the limit. Only readings inside the waterbody boundary count (the
Determinand explorer also counts those within 250 m; the scorecard doesn't).

### Visible Pollution (lower is better)

The share of surveys showing at least one sign of pollution (a survey with
several signs counts once).

| High | Good | Moderate | Poor | Bad |
|---|---|---|---|---|
| ≤ 5% | ≤ 15% | ≤ 25% | ≤ 40% | > 40% |

Sources: River Guardians (eight pollution flags) and FreshWater Watch (the
water-surface answer, searched for foam, slurry, oily sheen and floating
algae). Set from 2026 data: the median southern waterbody had 17% of surveys
with a sign.

### Wildlife (higher is better)

Score = the share of surveys recording at least one indicator species × the
*effective number of species* ÷ 7. The effective number of species is the
inverse Simpson index of each species' share of all sightings, so sightings
spread evenly across the species score highest and sightings of one species
score low. For example, 20% of surveys with an indicator, all fish, scores
20% × 1/7 = 2.9%; the same 20% spread evenly across all seven species scores
20%.

| High | Good | Moderate | Poor | Bad |
|---|---|---|---|---|
| ≥ 15% | ≥ 9% | ≥ 4% | ≥ 1% | < 1% |

Indicator species: otter, water vole, kingfisher, grey wagtail, heron, fish,
dragonflies and damselflies. Sources: National River Survey (every survey
counts, since it has no "nothing seen" answer) and River Guardians. Thresholds
were set from the 2026 River Guardians data.

### Invasives (lower is better)

The number of different invasive plant species seen at any site in the
period; a species counts once however often it is seen.

| High | Good | Moderate | Poor | Bad |
|---|---|---|---|---|
| 0 | 1 | ≤ 2 | ≤ 3 | ≥ 4 |

Looked for: Himalayan balsam, Japanese knotweed, giant hogweed, skunk
cabbage, curly waterweed, floating pennywort. The National River Survey
records all six; MoRPh records four of them (balsam, knotweed, giant hogweed,
floating pennywort), counting trace, present or extensive (T, P or E) within
10 m of the bank top. A species seen by both sources counts once.

### Invertebrates (lower is better)

Confirmed Riverfly breaches ÷ assessed samples. Only samples actually taken
and judged against the site's trigger level count (clean, or a confirmed
breach); blank results, unconfirmed breaches and visits with no sample are
left out.

| High | Good | Moderate | Poor | Bad |
|---|---|---|---|---|
| 0 | ≤ 1/20 (5%) | ≤ 1/5 (20%) | ≤ 1/3 (33%) | > 1/3 |

### Action (higher is better)

The number of Nature-Based Solutions interventions with status Delivered
whose footprint touches the waterbody. Not limited by the period.

| High | Good | Moderate | Poor | Bad |
|---|---|---|---|---|
| ≥ 20 | ≥ 15 | ≥ 10 | ≥ 5 | < 5 |

With none delivered the measure is *not rated* (`whenNone: "no data"` in
`data/scorecard.json`; set it to `"bad"` to rate it Bad instead).

### Habitat (higher is better)

The Modular River Survey (MoRPh). A **module** is one surveyed 10–50 m
stretch; a **subreach** is the modules with the same river, reach and
subreach names surveyed within a week of each other.

* **Score**: each module's mean of channel habitat complexity (index 8),
  riparian habitat complexity (index 10) and riparian vegetation structure
  (index 11), averaged per subreach, then the mean of the subreaches.
  Siltation (7), bank-top land cover pressure (12), channel reinforcement (13)
  and invasive plant extent (14) are shown beside the score but don't change
  it.
* **Window**: not limited to the scorecard period. The latest surveys from
  the 5 years up to the period's end count.
* **Superseded modules**: a module is left out when a later survey (more than
  a week later, of any type) has a module within 25 m of it. This is matched
  on position, not name, because projects rename stretches. It works place by
  place, not subreach by subreach, so if a project re-surveys 4 of a
  subreach's 10 pre-project modules, those 4 are replaced and the other 6
  still count. A place with only a pre-project survey still counts, and the
  scorecard says so.
* **Left out**: training and scenario surveys; modules the service holds
  twice count once.

| High | Good | Moderate | Poor | Bad |
|---|---|---|---|---|
| ≥ 5 | ≥ 4 | ≥ 3 | ≥ 2 | < 2 |

These describe complexity, not an official standard. They were set from the
southern MoRPh data since 2021, where the median subreach scored 3.3.

### Barriers (lower is better)

Artificial barriers per 10 km of river: the mapped artificial barriers in the
waterbody ÷ the river length in it × 10.

| High | Good | Moderate | Poor | Bad |
|---|---|---|---|---|
| ≤ 2.5 | ≤ 5 | ≤ 10 | ≤ 15 | > 15 |

* **What counts**: obstacles with origin *artificial* (weirs, culverts,
  sluices, locks, dams, mills, fords and similar), excluding those recorded as
  *removed* or *collapsed*. Natural obstacles such as waterfalls are left out.
  **Height is ignored** (recorded for only about 4% of them).
* **River length**: Open River Network length inside the waterbody. A segment
  belongs to the waterbody containing its midpoint.
* **Bands are fixed, not recalculated.** England averages about 7.5 barriers
  per 10 km (0.75 per km after field correction; Jones et al. 2019, *Science
  of the Total Environment*). Moderate is centred on that: High is a third of
  it or less, Good up to two-thirds, Moderate up to about 1.3×, Poor up to
  twice, and Bad is more than twice. There is no official standard for a good
  barrier density, so this is a benchmark against the national picture.
* **Caveats**: it counts *mapped* barriers, a minimum (the same study found
  databases miss about two thirds); it says nothing about whether fish can
  pass them; culverts are over half the records and may or may not be a
  barrier.
* Removed barriers and fish passes could count towards River Recovery later,
  but the southern data holds almost none, so they are not used.

## 3. The period

The scorecard panel has a period drop-down: the whole of `periodYear` or one
of its quarters (`SCORECARD.periodYear` in `js/scorecards/config.js`, **which
must be changed by hand each year**).

Everything counts within the period **except**:

* **Habitat**: the 5 years up to the period's end.
* **Barriers**: as mapped now.
* **Action**: all delivered interventions, whenever delivered.
* **Invertebrates**: from 1 January 2026 (`samplesFrom`), inside the period.

## 4. Where each thing is calculated, stored and updated

### Settings and thresholds

| What | Where | Update how |
|---|---|---|
| Thresholds for every measure except nutrients, minimum data, the statistic, species lists, MoRPh and barrier rules, data sources per measure | `data/scorecard.json` | Edit the file and refresh. It is read in the browser each time the tab loads; no build. |
| Nutrient thresholds, units, conversions, plausible ranges | `data/catalog.json` | Edit and refresh. Shared with the Determinand explorer. |
| Period year, wheel themes and colours, marker colours, service URLs | `js/scorecards/config.js` | Edit the code. |
| Rating logic | `js/scorecards/ratings.js`, `rules.js` (reads the JSON into settings and reports problems to the console as `data/scorecard.json: …`) | Edit the code. |

Nothing about a rating is stored: ratings are recomputed in the browser every
time a waterbody is selected or the period changes.

### Data

| Data | Where it is processed | Stored? | Update how |
|---|---|---|---|
| **National River Survey** (nutrients, wildlife, invasives) | Live query to the NRS ArcGIS service when a waterbody is selected (sites by `water_body_id`, then their observations); cached per waterbody for the session | No | Automatic: always current |
| **FreshWater Watch, Angling Trust WQMN, River Guardians** | Fetched from their ArcGIS services once when the app starts (one query per partnership), held in memory, and placed in waterbodies in the browser. Samples within 50 m of each other are grouped into one site (`sites.groupWithinMetres`). | No | Automatic: always current |
| **Riverfly** | Live query when a waterbody is selected or the period changes | No | Automatic |
| **MoRPh** (Habitat, and invasives) | Live query (`js/scorecards/morph.js`) on selection / period change, then the superseding and subreach grouping is done in the browser | No | Automatic |
| **NBS interventions** (Action) | Live count when a waterbody is selected | No | Automatic |
| **Barriers** (counts and river length) | **Prepared ahead of time** by `scripts/build-barriers.mjs` from the River Obstacles layer and the Open River Network | **`data/barriers.json`** | **Run `npm run build:barriers` and commit the file.** It is not on a schedule. Re-run when the obstacles layer or the river network changes, or when the waterbodies change. A failed run leaves the old file in place. |
| Barrier points drawn on the map and PDF | Live query to the River Obstacles layer, same rules as the build script | No | Automatic. The map can differ from `barriers.json` by a point or two if the polygons differ slightly. |
| **Waterbody list and boundaries used for placing readings** | `scripts/build-clip-area.mjs` | `data/clip-area.json`, `data/waterbodies.json` | Run `npm run build:clip` after changing the partnership list in `data/catalog.json` |
| **Environment Agency readings** | `scripts/build-ea-data.mjs`, refreshed weekly by `.github/workflows/refresh-ea-data.yml` | `data/ea/<year>.json` | Automatic (GitHub Action). **EA data is not currently a scorecard source**; it feeds the Determinand explorer. |

The map of selected-waterbody geometry, the river network, flow direction,
storm overflows and the other map layers are drawn live from their services.

### Things that are not rated

* Storm overflow outfalls are shown on the map for context only.
* The theme placeholders (Chemicals, Drought, Flooding, and E. coli,
  metals, PFAS, pharma, flow, abstraction) have no data behind them.

## 5. The outputs

* **Scorecard panel** (right of the map): each measure's rating with the
  figures behind it and where the data came from. Wording is shared with the
  PDF in `js/scorecards/scorecard-text.js`.
* **Data sources panel**: tick boxes to leave a dataset out of a measure. This
  applies to every waterbody, the map and the PDF until the page is reloaded.
  Barriers and the other built-in single-source measures have no toggle.
* **PDF**: always two A4 pages with fixed slots, built in the browser with
  jsPDF when the button is pressed (`js/scorecards/pdf-catchment-health.js`).
  Page 1: title, overall rating, wheel, map, data sources, six nutrient
  charts. Page 2: measure cards, habitat and barriers, and reserved cards for
  the themes not yet assessed. A slot with no data says so in grey; a
  warning goes to the console if anything overflows.
* **Data and thresholds guide**: the guide button on the map. It is built from
  `data/scorecard.json` and `data/catalog.json` (`js/scorecards/guide.js`), so
  the thresholds it shows can't drift from the ratings.

## 6. Common changes

| I want to… | Do this |
|---|---|
| Change a threshold (not nutrients) | Edit the measure's `rating` in `data/scorecard.json`. The guide, ratings and PDF all follow. Keep the figures in order from High to Poor; a mistake is reported in the browser console. |
| Change a nutrient threshold | Edit `scale.breaks` for that determinand in `data/catalog.json`. This also changes the Determinand explorer. |
| Change the minimum data | `coverage` (`minSites`, `minReadings`) or the measure's own `minSites`, `minSamples`, `minSubreaches`, `minRiverKm` in `data/scorecard.json` |
| Add a source to a measure | Add it to the measure's `sources` in `data/scorecard.json` (see `howToAddASource` in that file). Built-in sources (NRS, Riverfly, NBS, MoRPh, River Obstacles) are read by the scorecard's own code. |
| Refresh the barriers | `npm run build:barriers`, then commit `data/barriers.json` |
| Roll the scorecard to a new year | Change `periodYear` in `js/scorecards/config.js`; change `samplesFrom` for Riverfly if wanted |
| Add a new measure | Add it to a theme in `CATCHMENT_HEALTH_SPOKES`; add its rating to `data/scorecard.json`; add a rank function in `ratings.js` and a direction in `rules.js`; add it to `catchmentHealthRanks`; compute it in `waterbody-data.js`; add its wording in `scorecard-text.js` and its guide text in `guide.js`. |

## 7. Status of the thresholds

The nutrient bands are the agreed National River Survey bands. The others are
a provisional first pass: some copied from the National River Survey
dashboard, some set from the southern data (Visible Pollution, Wildlife,
Habitat), and the Barriers bands from a published national average. None is a
reviewed standard, and they are expected to change.
