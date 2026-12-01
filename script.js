/* Ashutosh Dev — site behaviour and data loaders.
   Everything below enhances content that is already readable without JS.
   Data (edit these, never the HTML):
     data/publications.json  ← weekly GitHub Action (ORCID → OpenAlex/Crossref)
     publications.bib        ← same Action; rendered by BibBase
     data/consulting.json    ← consulting gallery
     data/projects.json      ← live projects
     data/articles.json      ← op-eds & creative pieces (category: climate|energy|politics|creative)
     data/substack.json      ← daily GitHub Action (Substack RSS)
   Paths resolve against <body data-root> so topic pages ("../../") share this file. */

(() => {
  const ROOT = document.body.dataset.root || "";
  const REPO_RAW = "https://raw.githubusercontent.com/ashutosh581/ashutoshdev.github.io/main/";
  const SUBSTACK = "https://ashutoshdev.substack.com";
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CATS = { climate: "Climate", energy: "Energy", politics: "Politics", creative: "Creative" };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));

  function fmtDate(d) {
    if (!d) return "";
    const t = new Date(d);
    return Number.isNaN(t.getTime()) ? "" :
      t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  function asset(p) {
    if (!p) return "";
    if (/^(https?:)?\/\//.test(p)) return p;
    if (!p.includes("/")) p = "assets/" + p;
    return ROOT + p;
  }

  function safeUrl(u) {
    const s = String(u || "").trim();
    return /^(https?:|mailto:)/i.test(s) || /^[\w./#-]+$/.test(s) ? s : "#";
  }

  async function getJson(path) {
    const res = await fetch(ROOT + path, { cache: "no-cache" });
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return res.json();
  }

  function normTitle(t) {
    return String(t || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  }

  // ── Toast ──────────────────────────────────────────────────────────────
  let toastTimer;
  function toast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (_) {
      const ta = Object.assign(document.createElement("textarea"), { value: text });
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy"); ta.remove(); return ok;
    }
  }

  // ── Chrome: nav, active section, to-top, year ─────────────────────────
  function initChrome() {
    const y = $("#year"); if (y) y.textContent = new Date().getFullYear();

    const toggle = $("#navToggle"), drawer = $("#navDrawer");
    if (toggle && drawer) {
      const set = (open) => { drawer.classList.toggle("open", open); toggle.setAttribute("aria-expanded", String(open)); };
      toggle.addEventListener("click", () => set(!drawer.classList.contains("open")));
      $$("a", drawer).forEach((a) => a.addEventListener("click", () => set(false)));
    }

    const top = $("#toTop");
    const onScroll = () => { if (top) top.classList.toggle("show", window.scrollY > 900); };
    window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
    if (top) top.addEventListener("click", () => window.scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" }));

    const links = $$("[data-nav]");
    const targets = links.map((a) => document.getElementById(a.getAttribute("href").slice(1))).filter(Boolean);
    if (links.length && "IntersectionObserver" in window) {
      const spy = new IntersectionObserver((es) => es.forEach((e) => {
        if (e.isIntersecting) links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id));
      }), { rootMargin: "-45% 0px -50% 0px" });
      targets.forEach((t) => spy.observe(t));
    }
  }

  // ── Reveal on scroll (content is visible without JS; safety net too) ──
  function initReveal() {
    const els = $$(".reveal");
    if (REDUCED || !("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }), { threshold: 0.06, rootMargin: "0px 0px -40px 0px" });
    els.forEach((e) => io.observe(e));
    setTimeout(() => els.forEach((e) => { if (e.getBoundingClientRect().top < innerHeight) e.classList.add("in"); }), 2500);
  }
  window.__reveal = (root) => $$(".reveal", root).forEach((e) => e.classList.add("in"));

  // ── Horizontal scrollers ──────────────────────────────────────────────
  function initScrollers() {
    document.addEventListener("click", (e) => {
      const b = e.target.closest(".scroll-btn");
      if (!b) return;
      const track = document.getElementById(b.dataset.target);
      if (!track) return;
      const card = track.querySelector(".card");
      const step = card ? card.getBoundingClientRect().width + 20 : 340;
      track.scrollBy({ left: step * Number(b.dataset.dir || 1), behavior: REDUCED ? "auto" : "smooth" });
    });
  }

  // ── Research gallery → full-screen viewer ─────────────────────────────
  // Without JS every panel is listed inline; with JS the list becomes a
  // full-screen viewer opened from the gallery cards (and deep links).
  function initViewer() {
    const viewer = $("#viewer");
    if (!viewer) return;
    const arts = $$(".artifact", viewer);
    const title = $("#viewerTitle"), count = $("#viewerCount");
    let idx = -1, lastFocus = null;

    // Re-use each gallery thumbnail as the panel's header illustration.
    $$("[data-illo]").forEach((slot) => {
      const svg = $(`.art-card[data-open="${slot.dataset.illo}"] .art-thumb svg`);
      if (svg) slot.appendChild(svg.cloneNode(true));
    });

    const isOpen = () => viewer.classList.contains("open");
    const show = (i) => {
      idx = (i + arts.length) % arts.length;
      arts.forEach((a, j) => a.classList.toggle("active", j === idx));
      title.textContent = arts[idx].dataset.title || "";
      count.textContent = `${idx + 1} / ${arts.length}`;
      if (!isOpen()) {
        lastFocus = document.activeElement;
        viewer.classList.add("open");
        document.documentElement.classList.add("viewer-open");
      }
      viewer.scrollTop = 0;
      history.replaceState(null, "", "#" + arts[idx].id);
      window.dispatchEvent(new CustomEvent("artifact:shown", { detail: arts[idx].id }));
      $("#viewerClose").focus({ preventScroll: true });
    };
    const close = () => {
      if (!isOpen()) return;
      viewer.classList.remove("open");
      document.documentElement.classList.remove("viewer-open");
      history.replaceState(null, "", "#research");
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };

    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-open]");
      if (!t) return;
      const i = arts.findIndex((a) => a.id === t.dataset.open);
      if (i < 0) return;
      e.preventDefault();
      show(i);
    });
    $("#viewerPrev").addEventListener("click", () => show(idx - 1));
    $("#viewerNext").addEventListener("click", () => show(idx + 1));
    $("#viewerClose").addEventListener("click", close);

    const typing = (el) => el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
    document.addEventListener("keydown", (e) => {
      if (!isOpen()) return;
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "ArrowRight" && !typing(e.target)) show(idx + 1);
      else if (e.key === "ArrowLeft" && !typing(e.target)) show(idx - 1);
      else if (e.key === "Tab") {
        // keep keyboard focus inside the viewer while it is open
        const f = $$('a[href], button, input, summary, [tabindex="0"]', viewer).filter((el) => el.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
      }
    });

    // Swipe between panels on touch screens (not while dragging a control).
    let x0 = null, y0 = null;
    viewer.addEventListener("touchstart", (e) => {
      if (e.target.closest("input, .scroller, .chart, .map-wrap, .seg")) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    viewer.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 1.6) show(idx + (dx < 0 ? 1 : -1));
      x0 = null;
    }, { passive: true });

    const fromHash = () => {
      const i = arts.findIndex((a) => a.id === location.hash.slice(1));
      if (i >= 0) show(i);
    };
    window.addEventListener("hashchange", fromHash);
    fromHash();
  }

  // ── Publications: BibTeX copy, status upgrades, BibBase fallback ──────
  let bibCache;
  async function bibEntries() {
    if (!bibCache) {
      bibCache = fetch(ROOT + "publications.bib", { cache: "no-cache" })
        .then((r) => (r.ok ? r.text() : ""))
        .then((t) => t.split(/\n(?=@)/).filter((s) => s.startsWith("@")));
    }
    return bibCache;
  }

  function initBibCopy() {
    document.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-copy-bib]");
      if (!b) return;
      const want = normTitle(b.dataset.copyBib);
      const entry = (await bibEntries()).find((s) => {
        const m = s.match(/title\s*=\s*\{([^}]*)\}/i);
        return m && normTitle(m[1]).includes(want);
      });
      if (entry && (await copyText(entry.trim()))) toast("BibTeX copied to clipboard");
      else toast("Couldn't copy — download publications.bib instead");
    });
  }

  function apa(w) {
    const names = (w.authors || []).map((n) => {
      const p = n.trim().split(/\s+/);
      const last = p.pop();
      return `${last}, ${p.map((x) => x[0] + ".").join(" ")}`.replace(/, $/, "");
    });
    const au = names.length > 1 ? names.slice(0, -1).join(", ") + ", & " + names.at(-1) : names[0] || "";
    const vol = [w.volume && `<i>${esc(w.volume)}</i>`, w.pages && esc(w.pages.replace("--", "–"))].filter(Boolean).join(", ");
    return `<b>Cite:</b> ${esc(au)} (${esc(w.year)}). ${esc(w.title)}. <i>${esc(w.venue)}</i>${vol ? ", " + vol : ""}.` +
      (w.doi ? ` <a href="https://doi.org/${esc(w.doi)}" target="_blank" rel="noopener">doi.org/${esc(w.doi)}</a>` : "");
  }

  async function initPublications() {
    let data;
    try { data = await getJson("data/publications.json"); } catch (_) { return; }
    const synced = $("#pubSynced");
    if (synced && data.updated) synced.textContent = fmtDate(data.updated);

    // Case studies upgrade themselves when their paper is published.
    $$("[data-pub-match]").forEach((caseEl) => {
      const want = normTitle(caseEl.dataset.pubMatch);
      const w = (data.works || []).find((x) => normTitle(x.title).includes(want));
      if (!w || w.status !== "Published") return;
      const st = $(".js-status", caseEl);
      if (st) { st.textContent = "Published"; st.className = "badge badge-published js-status"; }
      const ven = $(".js-venue", caseEl);
      if (ven && w.venue) ven.textContent = `${w.venue} · ${w.year}`;
      $$(".js-doi", caseEl).forEach((a) => { if (w.doi) { a.href = "https://doi.org/" + w.doi; a.hidden = false; } });
      const cite = $(".js-cite-text", caseEl);
      if (cite && w.doi) cite.innerHTML = apa(w);
    });

    // If BibBase hasn't rendered after a while, show our own list instead.
    const panel = $("#bibbasePanel");
    if (!panel) return;
    setTimeout(() => {
      if ($("#bibbase", panel)?.querySelector(".bibbase_paper")) { $("#bibbaseNote")?.remove(); return; }
      renderPubList(panel, data.works || []);
    }, 9000);
    const watch = setInterval(() => {
      if ($("#bibbase", panel)?.querySelector(".bibbase_paper")) { $("#bibbaseNote")?.remove(); clearInterval(watch); }
    }, 400);
    setTimeout(() => clearInterval(watch), 9500);
  }

  function renderPubList(panel, works) {
    const byYear = {};
    const pending = (w) => w.status && w.status !== "Published"; // accepted / under review
    works.forEach((w) => { const k = pending(w) ? "Forthcoming" : String(w.year || "—"); (byYear[k] ||= []).push(w); });
    const order = Object.keys(byYear).sort((a, b) => (a === "Forthcoming" ? -1 : b === "Forthcoming" ? 1 : b.localeCompare(a)));
    panel.innerHTML = `<ul class="pub-list">` + order.map((yr) => `<li class="yr">${esc(yr)}</li>` + byYear[yr].map((w) => {
      const au = (w.authors || []).map((a) => (a === "Ashutosh Dev" ? `<b>${esc(a)}</b>` : esc(a))).join(", ");
      const links = [
        w.doi && `<a href="https://doi.org/${esc(w.doi)}" target="_blank" rel="noopener">DOI</a>`,
        w.oa_url && w.oa_url !== `https://doi.org/${w.doi}` && `<a href="${esc(safeUrl(w.oa_url))}" target="_blank" rel="noopener">Open access</a>`,
        ...Object.entries(w.links || {}).map(([k, v]) => `<a href="${esc(safeUrl(v))}" target="_blank" rel="noopener">${esc(k)}</a>`),
      ].filter(Boolean).join("");
      const meta = [w.venue, w.volume && `vol. ${w.volume}`, w.pages && w.pages.replace("--", "–")].filter(Boolean).join(", ");
      return `<li class="pub-item"><div class="t">${esc(w.title)}${pending(w) ? `<span class="badge ${w.status === "Accepted" ? "badge-accepted" : "badge-review"}">${esc(w.status)}</span>` : ""}</div>
        <div class="a">${au}</div>${meta ? `<div class="v">${esc(meta)}</div>` : ""}${links ? `<div class="pub-links">${links}</div>` : ""}</li>`;
    }).join("")).join("") + `</ul>`;
  }

  // ── Cards ─────────────────────────────────────────────────────────────
  function imgOrFallback(src, alt, icon) {
    const fb = `<div class="card-img-fallback"><svg class="icon"><use href="#${icon}"/></svg></div>`;
    if (!src) return fb;
    return `<img class="card-img" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" onerror="this.outerHTML=this.dataset.fb" data-fb='${fb.replace(/'/g, "&#39;")}'>`;
  }

  function consultCard(c) {
    const link = c.link || "";
    const inPage = link.startsWith("#");
    const isFile = link && !inPage && !/^https?:/.test(link);
    const href = isFile ? asset(link) : link;
    const tag = href ? "a" : "article";
    const attrs = href ? ` href="${esc(safeUrl(href))}" ${inPage ? `data-open="${esc(link.slice(1))}"` : isFile ? "download" : 'target="_blank" rel="noopener"'}` : "";
    return `<${tag} class="card"${attrs}>
      ${imgOrFallback(asset(c.image), c.title, "i-briefcase")}
      <div class="card-body">
        <div class="card-meta"><span>${esc(c.client || "")}</span>${c.date ? `<span>${esc(fmtDate(c.date))}</span>` : ""}</div>
        <h4 class="card-title">${esc(c.title)}</h4>
        ${c.description ? `<p class="card-desc">${esc(c.description)}</p>` : ""}
        ${(c.tags || []).length ? `<div class="card-tags">${c.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>` : ""}
        <span class="card-foot${href ? "" : " muted"}">${href ? (isFile ? "Download report" : inPage ? "Open interactive" : "View project") + ' <svg class="icon"><use href="#i-arrow"/></svg>' : "Report available on request"}</span>
      </div></${tag}>`;
  }

  async function initConsulting() {
    const t = $("#consultingTrack");
    if (!t) return;
    try {
      const items = await getJson("data/consulting.json");
      t.innerHTML = items.map(consultCard).join("");
    } catch (_) { t.innerHTML = `<p class="loading-note">Add entries to <code>data/consulting.json</code>.</p>`; }
  }

  async function initProjects() {
    const g = $("#projectsGrid");
    if (!g) return;
    const LABEL = { live: "Live", ongoing: "In progress", completed: "Completed" };
    try {
      const items = await getJson("data/projects.json");
      g.innerHTML = items.map((p) => {
        const st = (p.status || "ongoing").toLowerCase();
        const href = p.link ? (/^(https?:|#)/.test(p.link) ? p.link : ROOT + p.link) : "";
        return `<article class="project"><div class="contours" aria-hidden="true"></div>
          <div class="project-top"><span class="badge badge-${esc(st)}">${esc(LABEL[st] || p.status)}</span>${p.updated ? `<span>Updated ${esc(fmtDate(p.updated))}</span>` : ""}</div>
          <h4>${esc(p.title)}</h4>${p.description ? `<p>${esc(p.description)}</p>` : ""}
          ${(p.tags || []).length ? `<div class="card-tags">${p.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>` : ""}
          ${href ? `<a class="go" href="${esc(safeUrl(href))}" ${p.link.startsWith("#") ? `data-open="${esc(p.link.slice(1))}"` : 'target="_blank" rel="noopener"'}>${esc(p.linkLabel || "Open project")} <svg class="icon"><use href="#i-arrow"/></svg></a>` : ""}
        </article>`;
      }).join("");
    } catch (_) { g.innerHTML = `<p class="loading-note">Add entries to <code>data/projects.json</code>.</p>`; }
  }

  // ── Writing ───────────────────────────────────────────────────────────
  function articleCard(a) {
    const cat = (a.category || "").toLowerCase();
    return `<a class="card" href="${esc(safeUrl(a.url))}" target="_blank" rel="noopener">
      ${imgOrFallback(asset(a.image), a.title, cat === "creative" ? "i-pen" : "i-news")}
      <div class="card-body">
        <div class="card-meta">${cat ? `<span class="cat-chip cat-${esc(cat)}">${esc(CATS[cat] || cat)}</span>` : ""}${a.outlet && !/substack/i.test(a.outlet) ? `<span>${esc(a.outlet)}</span>` : ""}${a.date ? `<span>${esc(fmtDate(a.date))}</span>` : ""}</div>
        <h4 class="card-title">${esc(a.title)}</h4>
        ${a.excerpt ? `<p class="card-desc clamp">${esc(a.excerpt)}</p>` : ""}
        <span class="card-foot">Read${a.language && a.language !== "English" ? ` (${esc(a.language)})` : ""} <svg class="icon"><use href="#i-out"/></svg></span>
      </div></a>`;
  }

  function featureCard(a) {
    const img = asset(a.image);
    return `<a class="feature" href="${esc(safeUrl(a.url))}" target="_blank" rel="noopener">
      ${img ? `<img class="feature-img" src="${esc(img)}" alt="${esc(a.title)}" loading="lazy" onerror="this.remove()">` : ""}
      <div class="feature-body">
        <span class="label">Featured · ${esc(a.outlet || "")}</span>
        ${a.quote ? `<p class="feature-quote">“${esc(a.quote)}”</p>` : ""}
        <p class="feature-title">${esc(a.title)}</p>
        <span class="card-meta">${esc(fmtDate(a.date))}${a.language ? " · " + esc(a.language) : ""}</span>
        <span class="card-foot">Read the piece <svg class="icon"><use href="#i-out"/></svg></span>
      </div></a>`;
  }

  async function loadSubstack() {
    const sources = ["data/substack.json", REPO_RAW + "data/substack.json"];
    for (const src of sources) {
      try {
        const res = await fetch(src.startsWith("http") ? src : ROOT + src, { cache: "no-cache" });
        if (!res.ok) continue;
        const posts = await res.json();
        if (Array.isArray(posts) && posts.length) return posts;
      } catch (_) {}
    }
    return [];
  }

  function substackCard(p) {
    return `<a class="card" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">
      ${imgOrFallback(p.cover, p.title, "i-pen")}
      <div class="card-body">
        <div class="card-meta"><span>${esc(fmtDate(p.date))}</span></div>
        <h4 class="card-title">${esc(p.title)}</h4>
        ${p.subtitle ? `<p class="card-desc clamp">${esc(p.subtitle)}</p>` : ""}
        <span class="card-foot">Read <svg class="icon"><use href="#i-out"/></svg></span>
      </div></a>`;
  }

  async function initWriting() {
    let articles = [];
    try { articles = await getJson("data/articles.json"); } catch (_) {}
    articles = articles.filter((a) => a && a.title).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    // Op-eds on the homepage
    const grid = $("#articleGrid"), feat = $("#opedFeature"), tabs = $("#topicTabs");
    const opeds = articles.filter((a) => (a.category || "").toLowerCase() !== "creative");
    const featured = opeds.find((a) => a.featured);
    if (feat && featured) feat.innerHTML = featureCard(featured);
    const show = (cat) => {
      if (!grid) return;
      const list = opeds.filter((a) => a !== featured || cat !== "all")
        .filter((a) => cat === "all" || (a.category || "").toLowerCase() === cat);
      grid.innerHTML = list.length ? list.map(articleCard).join("") :
        `<p class="loading-note">Nothing here yet — add pieces to <code>data/articles.json</code>.</p>`;
      if (feat) feat.hidden = cat !== "all";
    };
    show("all");
    if (tabs) tabs.addEventListener("click", (e) => {
      const b = e.target.closest(".tab");
      if (!b) return;
      $$(".tab", tabs).forEach((t) => t.setAttribute("aria-pressed", String(t === b)));
      show(b.dataset.cat);
    });

    // Creative band: creative articles + Substack, de-duplicated by title
    const track = $("#creativeTrack");
    const posts = track || $("[data-topic-list='creative']") ? await loadSubstack() : [];
    if (track) {
      const creative = articles.filter((a) => (a.category || "").toLowerCase() === "creative");
      const seen = new Set(creative.map((a) => normTitle(a.title)));
      const cards = creative.map(articleCard).concat(posts.filter((p) => !seen.has(normTitle(p.title))).slice(0, 12).map(substackCard));
      track.innerHTML = cards.length ? cards.join("") :
        `<a class="card" href="${SUBSTACK}" target="_blank" rel="noopener"><div class="card-body"><h4 class="card-title">Read my creative work →</h4></div></a>`;
    }

    // Topic archive pages
    const topic = $("[data-topic-list]");
    if (topic) {
      const cat = topic.dataset.topicList;
      const list = articles.filter((a) => (a.category || "").toLowerCase() === cat);
      let html = list.map(articleCard).join("");
      if (cat === "creative") {
        const seen = new Set(list.map((a) => normTitle(a.title)));
        html += posts.filter((p) => !seen.has(normTitle(p.title))).map(substackCard).join("");
      }
      topic.innerHTML = html || `<p class="loading-note">No ${esc(cat)} pieces yet.</p>`;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initChrome();
    initReveal();
    initScrollers();
    initViewer();
    initBibCopy();
    initPublications();
    initConsulting();
    initProjects();
    initWriting();
  });
})();
