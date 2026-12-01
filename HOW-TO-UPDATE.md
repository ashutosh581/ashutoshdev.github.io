# How to update this website

Content lives in small data files — you never touch HTML to add work.
Edit a file on GitHub (open it → pencil icon → **Commit changes**) and the
live site updates within a couple of minutes.

| What | Updates | Where |
|---|---|---|
| Publication list (BibBase) | **Automatic**, weekly | from your ORCID via OpenAlex + Crossref |
| Research-gallery "Under review" → "Published" badges | **Automatic** | matched by title against the list above |
| Creative work band (Substack) | **Automatic**, daily | `ashutoshdev.substack.com` RSS |
| Op-eds & articles | Manual | `data/articles.json` |
| Consulting gallery | Manual | `data/consulting.json` |
| Live projects | Manual | `data/projects.json` |
| Photo, CV | Manual | `assets/` |

---

## 1. Publications — nothing to do

`.github/workflows/publications-sync.yml` runs every Monday. It collects every
work linked to ORCID **0009-0002-7684-128X** from OpenAlex and Crossref,
writes `publications.bib` (which BibBase renders on the site) and
`data/publications.json`. Real author lists and journal names come from the
publishers, so nothing is typed by hand.

To refresh immediately: GitHub → **Actions** → *Sync Publications* →
**Run workflow**.

**Keep your ORCID record complete** — that is the single source. In ORCID,
connect Crossref ("Search & link") so new DOIs attach themselves.

**A paper that isn't linked to your ORCID?** Add its DOI to
`extra_dois` in `data/publications-config.json`.

**Under-review manuscripts** go in `data/publications-manual.json`
(title, authors, year, status, optional venue and links). When the paper is
published and appears under your ORCID, the script drops the manual entry by
itself, and the matching case study on the homepage switches its badge to
"Published", adds the DOI link and rewrites its citation.

**Hide something** (e.g. a pre-registration): add its DOI to `exclude_dois`,
or its type to `exclude_types`, in `data/publications-config.json`.

## 2. Add an op-ed or article

Edit **`data/articles.json`** and add an entry:

```json
{
  "title": "Article headline",
  "category": "energy",
  "outlet": "Nepali Times",
  "date": "2025-04-24",
  "language": "English",
  "url": "https://link-to-the-article",
  "image": "my-clipping.jpg",
  "excerpt": "Optional one-line summary shown on the card."
}
```

- `category` is one of **`climate`**, **`energy`**, **`politics`**, **`creative`**.
  Climate/energy/politics appear under *Op-eds & commentary* with topic
  filters; `creative` appears in the *Creative work* band alongside
  your Substack posts. Every piece also appears on its archive page
  (`writing/climate/`, `writing/energy/`, …).
- Upload the image to **`assets/`** (GitHub → `assets` → *Add file → Upload
  files*) and give just the file name, e.g. `"image": "nt1.jpg"`.
- Give one op-ed `"featured": true` and a `"quote": "…"` to show it as the
  large feature card. Use a sentence that actually appears in that piece.

## 3. Add a consulting report

Edit **`data/consulting.json`**:

```json
{
  "title": "Report title",
  "client": "Client or programme",
  "date": "2025-06-01",
  "description": "One or two sentences.",
  "image": "assets/consulting/cover.png",
  "link": "assets/consulting/report.pdf",
  "tags": ["Carbon Finance", "Nepal"]
}
```

`link` can be a PDF in `assets/consulting/` (visitors download it), an
external `https://…` URL, `""` to show "Report available on request", or
`"#art-hkh"`-style anchors to open one of the research-gallery panels.

## 4. Add or update a live project

Edit **`data/projects.json`**:

```json
{
  "title": "Project name",
  "status": "live",
  "updated": "2025-06-01",
  "description": "What it is and what visitors can do with it.",
  "link": "my-tool.html",
  "linkLabel": "Open the tool →",
  "tags": ["Geospatial"]
}
```

`status` is `live` (pulsing green), `ongoing` (amber "In progress") or
`completed`. A `link` such as `"#art-hkh"` opens that research panel full screen.

## 5. Photo and CV

- Portrait: replace `assets/headshot.jpg` (same file name; a portrait-shaped
  photo works best in the arched frame).
- CV: replace `assets/resume.pdf` (same file name).

## 6. The research gallery

The *Research* section is a gallery of eight cards — one per paper. Tapping a
card opens that paper's interactive panel full screen; visitors move between
panels with the arrows, the keyboard (← → Esc) or a swipe on phones. Each
panel has its own link, e.g. `ashutoshdev.com.np/#art-hkh`, which you can
paste into emails or applications.

| Panel | Link |
|---|---|
| Energy access under climate shocks (HKH map) | `#art-hkh` |
| Geothermal ORC under CO₂ disturbance | `#art-geo` |
| Electrolyser fleets and power prices | `#art-h2` |
| Nepal's e-mobility transition | `#art-mobility` |
| Second-life EV batteries | `#art-batteries` |
| Solar cooking with aluminium storage | `#art-solar` |
| Photovoltaic-thermal collector | `#art-pvt` |
| SNG in LPG burners | `#art-sng` |

The panels are hand-built in `index.html` and `research.js` from the papers'
own tables and abstracts; numbers are never invented, and illustrative
animations are labelled as such. Status badges, DOI buttons and citations
update automatically on publication (section 1). To feature a new paper the
same way, ask for a new panel to be built from the manuscript.

**The HKH map** (`assets/img/hkh-map.svg`) is generated from Natural Earth
data by `scripts/build_hkh_map.mjs`. You only need to re-run it to change the
map's extent or styling:

```bash
npm install d3-geo topojson-client world-atlas sane-topojson
node scripts/build_hkh_map.mjs
```

## 7. Fonts and colours

Text is set in **Palatino Linotype** (built into Windows, macOS and iOS).
Devices without it get **Loggia**, a free look-alike with the same letter
widths, served from `assets/fonts/` (SIL Open Font License). No text is
italic. Colours are defined once at the top of `style.css` (`:root`).
