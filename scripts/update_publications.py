#!/usr/bin/env python3
"""
Build publications.bib (rendered on the site by BibBase) and
data/publications.json from open scholarly metadata.

Sources, merged and de-duplicated:
  1. OpenAlex works linked to the ORCID / OpenAlex author IDs in
     data/publications-config.json
  2. Crossref works carrying the same ORCID
  3. Any DOIs listed under "extra_dois" (papers not yet linked to the ORCID)
  4. data/publications-manual.json - under-review / unindexed manuscripts.
     A manual entry is dropped automatically once a published work with a
     matching title appears in 1-3, so accepted papers replace themselves.

Run weekly by .github/workflows/publications-sync.yml. Standard library only.
Files are rewritten only when their content changes.
"""

import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "data" / "publications-config.json"
MANUAL = ROOT / "data" / "publications-manual.json"
OUT_BIB = ROOT / "publications.bib"
OUT_JSON = ROOT / "data" / "publications.json"

UA = "publication-sync/1.0 (static personal site; +https://github.com)"
OPENALEX = "https://api.openalex.org"
CROSSREF = "https://api.crossref.org"


# ── HTTP ─────────────────────────────────────────────────────────────────────
def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=40) as res:
        return json.loads(res.read().decode("utf-8"))


# ── Helpers ──────────────────────────────────────────────────────────────────
def norm_doi(doi):
    if not doi:
        return ""
    doi = doi.strip().lower()
    doi = re.sub(r"^https?://(dx\.)?doi\.org/", "", doi)
    return doi


def norm_title(title):
    t = unicodedata.normalize("NFKD", title or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9 ]+", " ", t.lower()).split()


def title_similarity(a, b):
    sa, sb = set(norm_title(a)), set(norm_title(b))
    if not sa or not sb:
        return 0.0
    return len(sa & sb) / len(sa | sb)


SUBSCRIPT_FIXES = [  # OpenAlex abstracts lose sub/superscripts: "CO 2" -> "CO₂"
    (r"\bCO 2\b", "CO₂"), (r"\bH 2\b", "H₂"), (r"\bN 2\b", "N₂"),
    (r"\bCH 4\b", "CH₄"), (r"\bR 2\b", "R²"),
]


def clean_text(s):
    s = re.sub(r"<[^>]+>", "", s or "")          # strip JATS/HTML tags
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\s+([,.;:])", r"\1", s)
    for pat, rep in SUBSCRIPT_FIXES:
        s = re.sub(pat, rep, s)
    s = re.sub(r"(CO₂|H₂|N₂|CH₄) /", r"\1/", s)
    return s


def abstract_from_inverted(inv):
    if not inv:
        return ""
    positions = sorted((p, w) for w, ps in inv.items() for p in ps)
    return clean_text(" ".join(w for _, w in positions))


def canonical_author(name, aliases, self_name):
    n = clean_text(name)
    key = re.sub(r"[^a-z]", "", n.lower())
    for a in aliases:
        if key == re.sub(r"[^a-z]", "", a.lower()):
            return self_name
    return n


# ── Source: OpenAlex ─────────────────────────────────────────────────────────
OA_FIELDS = ("id,doi,title,publication_year,publication_date,type,cited_by_count,"
             "primary_location,biblio,authorships,abstract_inverted_index,open_access")


def openalex_record(w, cfg):
    loc = w.get("primary_location") or {}
    src = loc.get("source") or {}
    bib = w.get("biblio") or {}
    first, last = bib.get("first_page"), bib.get("last_page")
    pages = first if (first and (not last or last == first)) else (f"{first}--{last}" if first else "")
    authors = [canonical_author((a.get("author") or {}).get("display_name", ""),
                                cfg["self_aliases"], cfg["self_name"])
               for a in w.get("authorships") or []]
    return {
        "title": clean_text(w.get("title")),
        "authors": [a for a in authors if a],
        "year": w.get("publication_year"),
        "date": w.get("publication_date") or "",
        "venue": clean_text(src.get("display_name") or ""),
        "venue_type": src.get("type") or "",
        "volume": bib.get("volume") or "",
        "issue": bib.get("issue") or "",
        "pages": pages or "",
        "doi": norm_doi(w.get("doi")),
        "type": w.get("type") or "",
        "citations": w.get("cited_by_count") or 0,
        "abstract": abstract_from_inverted(w.get("abstract_inverted_index")),
        "oa_url": (w.get("open_access") or {}).get("oa_url") or "",
        "status": "Published",
        "source": "openalex",
    }


def fetch_openalex(cfg):
    filters = []
    if cfg.get("orcid"):
        filters.append(f"author.orcid:{cfg['orcid']}")
    ids = "|".join(cfg.get("openalex_author_ids") or [])
    if ids:
        filters.append(f"author.id:{ids}")
    out = {}
    for flt in filters:
        url = f"{OPENALEX}/works?filter={urllib.parse.quote(flt, safe=':|')}&per-page=200&select={OA_FIELDS}"
        for w in get_json(url).get("results", []):
            out[w["id"]] = w
    return [openalex_record(w, cfg) for w in out.values()]


def fetch_openalex_doi(doi, cfg):
    url = f"{OPENALEX}/works/doi:{urllib.parse.quote(doi, safe='/:.')}?select={OA_FIELDS}"
    return openalex_record(get_json(url), cfg)


# ── Source: Crossref ─────────────────────────────────────────────────────────
def crossref_record(m, cfg):
    authors = []
    for a in m.get("author") or []:
        full = " ".join(x for x in (a.get("given", ""), a.get("family", "")) if x) or a.get("name", "")
        authors.append(canonical_author(full, cfg["self_aliases"], cfg["self_name"]))
    parts = (m.get("issued") or {}).get("date-parts") or [[None]]
    y = parts[0][0] if parts and parts[0] else None
    date_str = "-".join(f"{p:02d}" if i else str(p) for i, p in enumerate(parts[0])) if y else ""
    return {
        "title": clean_text((m.get("title") or [""])[0]),
        "authors": authors,
        "year": y,
        "date": date_str,
        "venue": clean_text((m.get("container-title") or [""])[0]),
        "venue_type": "journal" if m.get("type") == "journal-article" else "",
        "volume": m.get("volume") or "",
        "issue": m.get("issue") or "",
        "pages": (m.get("page") or "").replace("-", "--"),
        "doi": norm_doi(m.get("DOI")),
        "type": "article" if m.get("type") == "journal-article" else (m.get("type") or ""),
        "citations": m.get("is-referenced-by-count") or 0,
        "abstract": clean_text(m.get("abstract") or ""),
        "oa_url": "",
        "status": "Published",
        "source": "crossref",
    }


def fetch_crossref_orcid(cfg):
    if not cfg.get("orcid"):
        return []
    url = f"{CROSSREF}/works?filter=orcid:{cfg['orcid']}&rows=200"
    return [crossref_record(m, cfg) for m in get_json(url)["message"]["items"]]


def fetch_crossref_doi(doi, cfg):
    return crossref_record(get_json(f"{CROSSREF}/works/{urllib.parse.quote(doi, safe='/')}")["message"], cfg)


# ── Merge ────────────────────────────────────────────────────────────────────
TYPE_RANK = {"article": 0, "review": 0, "book-chapter": 1, "book": 1,
             "dissertation": 2, "preprint": 3, "posted-content": 3}


def merge_records(records, cfg):
    exclude_types = set(cfg.get("exclude_types") or [])
    exclude_dois = {norm_doi(d) for d in cfg.get("exclude_dois") or []}
    by_doi = {}
    for r in records:
        if not r["title"] or r["type"] in exclude_types or r["doi"] in exclude_dois:
            continue
        key = r["doi"] or "title:" + " ".join(norm_title(r["title"]))
        cur = by_doi.get(key)
        if cur is None:
            by_doi[key] = r
        else:
            # Prefer OpenAlex metadata, but fill gaps from the other source.
            primary, other = (cur, r) if cur["source"] == "openalex" else (r, cur)
            for f, v in other.items():
                if not primary.get(f) and v:
                    primary[f] = v
            primary["citations"] = max(cur["citations"], r["citations"])
            by_doi[key] = primary

    # Collapse preprint/journal duplicates of the same paper.
    works = sorted(by_doi.values(), key=lambda r: TYPE_RANK.get(r["type"], 1))
    kept = []
    for r in works:
        if any(title_similarity(r["title"], k["title"]) >= 0.8 for k in kept):
            continue
        kept.append(r)
    return kept


def apply_manual(works, manual):
    out = list(works)
    for m in manual:
        if any(title_similarity(m["title"], w["title"]) >= 0.6 for w in works):
            print(f"  manual entry now published, dropping: {m['title'][:70]}")
            continue
        out.append({
            "title": m["title"], "authors": m["authors"], "year": m.get("year"),
            "date": str(m.get("year") or ""), "venue": m.get("venue", ""), "venue_type": "",
            "volume": "", "issue": "", "pages": "", "doi": norm_doi(m.get("doi", "")),
            "type": "unpublished", "citations": 0, "abstract": m.get("abstract", ""),
            "oa_url": m.get("url", ""), "status": m.get("status", "Under review"),
            "links": m.get("links") or {}, "manual_id": m.get("id", ""), "source": "manual",
        })
    return out


# ── Output: BibTeX ───────────────────────────────────────────────────────────
def bib_escape(s):
    s = (s or "").replace("\\", " ")
    s = s.replace("{", "(").replace("}", ")")
    for ch in "&%$#_":
        s = s.replace(ch, "\\" + ch)
    return s


def bib_name(full):
    parts = full.split()
    if len(parts) < 2:
        return full
    return f"{parts[-1]}, {' '.join(parts[:-1])}"


def make_key(w, used):
    first = (w["authors"][0] if w["authors"] else "anon").split()[-1]
    first = unicodedata.normalize("NFKD", first).encode("ascii", "ignore").decode().lower()
    word = next((t for t in norm_title(w["title"]) if len(t) > 3), "work")
    base = re.sub(r"[^a-z0-9]", "", f"{first}{w.get('year') or ''}{word}")
    key, n = base, 2
    while key in used:
        key, n = f"{base}{chr(96 + n)}", n + 1
    used.add(key)
    return key


def to_bibtex(w):
    if w["type"] == "unpublished":
        kind = "unpublished"
    elif w["type"] == "book-chapter":
        kind = "incollection"
    elif w["type"] in ("preprint", "posted-content"):
        kind = "misc"
    elif w.get("venue_type") == "conference":
        kind = "inproceedings"
    else:
        kind = "article"

    fields = [("author", " and ".join(bib_name(a) for a in w["authors"])),
              ("title", w["title"])]
    venue_field = {"article": "journal", "inproceedings": "booktitle",
                   "incollection": "booktitle"}.get(kind)
    if venue_field and w["venue"]:
        fields.append((venue_field, w["venue"]))
    fields += [("year", str(w["year"] or "")), ("volume", w["volume"]),
               ("number", w["issue"]), ("pages", w["pages"]), ("doi", w["doi"])]
    if w["doi"]:
        fields.append(("url", f"https://doi.org/{w['doi']}"))
    elif w.get("oa_url"):
        fields.append(("url", w["oa_url"]))
    if w["type"] == "unpublished":
        note = w["status"] + (f" ({w['venue']})" if w["venue"] else "")
        fields.append(("note", note))
    if w.get("oa_url") and w["oa_url"] != f"https://doi.org/{w['doi']}":
        fields.append(("url_Open_Access", w["oa_url"]))
    for label, href in (w.get("links") or {}).items():
        fields.append((f"url_{re.sub(r'[^A-Za-z0-9]+', '_', label)}", href))
    if w.get("abstract"):
        fields.append(("abstract", w["abstract"]))

    body = ",\n".join(f"  {k:<8} = {{{bib_escape(v) if not k.startswith('url') and k != 'doi' else v}}}"
                      for k, v in fields if v)
    return f"@{kind}{{{w['key']},\n{body}\n}}"


# ── Main ─────────────────────────────────────────────────────────────────────
def main():
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    manual = json.loads(MANUAL.read_text(encoding="utf-8")) if MANUAL.exists() else []

    records, failures = [], 0
    try:
        oa = fetch_openalex(cfg)
        print(f"OpenAlex: {len(oa)} works")
        records += oa
    except Exception as exc:
        failures += 1
        print(f"WARNING: OpenAlex fetch failed: {exc}")
    try:
        cr = fetch_crossref_orcid(cfg)
        print(f"Crossref (ORCID): {len(cr)} works")
        records += cr
    except Exception as exc:
        failures += 1
        print(f"WARNING: Crossref fetch failed: {exc}")

    have = {r["doi"] for r in records}
    for doi in cfg.get("extra_dois") or []:
        doi = norm_doi(doi)
        if doi in have:
            continue
        try:
            records.append(fetch_openalex_doi(doi, cfg))
        except Exception:
            try:
                records.append(fetch_crossref_doi(doi, cfg))
            except Exception as exc:
                print(f"WARNING: could not resolve extra DOI {doi}: {exc}")

    if failures == 2 and OUT_JSON.exists():
        print("Both sources failed; keeping existing files.")
        return 0

    merged = merge_records(records, cfg)
    # Crossref holds the publisher-deposited journal name; OpenAlex's can be garbled.
    for w in merged:
        if w["doi"] and w["source"] == "openalex":
            try:
                cr = fetch_crossref_doi(w["doi"], cfg)
                if cr["venue"]:
                    w["venue"] = cr["venue"]
                if not w["pages"] and cr["pages"]:
                    w["pages"] = cr["pages"]
            except Exception as exc:
                print(f"  (Crossref enrichment skipped for {w['doi']}: {exc})")

    works = apply_manual(merged, manual)
    works.sort(key=lambda w: w.get("date") or str(w.get("year") or ""), reverse=True)
    works.sort(key=lambda w: 0 if w["status"] != "Published" else 1)  # forthcoming first

    used = set()
    for w in works:
        w["key"] = w.get("manual_id") or make_key(w, used)
        used.add(w["key"])

    header = ("% Auto-generated by scripts/update_publications.py from OpenAlex + Crossref\n"
              f"% (ORCID {cfg.get('orcid')}) and data/publications-manual.json.\n"
              "% Do not edit by hand - edit data/publications-manual.json or\n"
              "% data/publications-config.json instead.\n\n")
    bib = header + "\n\n".join(to_bibtex(w) for w in works) + "\n"

    public = [{k: w.get(k) for k in ("key", "title", "authors", "year", "date", "venue", "volume",
                                      "issue", "pages", "doi", "type", "status", "citations",
                                      "oa_url", "links")} for w in works]
    old = json.loads(OUT_JSON.read_text(encoding="utf-8")) if OUT_JSON.exists() else {}
    changed = old.get("works") != public or not OUT_BIB.exists() or OUT_BIB.read_text(encoding="utf-8") != bib
    if not changed:
        print("No changes.")
        return 0

    OUT_BIB.write_text(bib, encoding="utf-8")
    OUT_JSON.write_text(json.dumps({
        "updated": date.today().isoformat(),
        "orcid": cfg.get("orcid"),
        "works": public,
    }, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(works)} works -> {OUT_BIB.name}, {OUT_JSON.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
