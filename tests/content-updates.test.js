const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../js/content-updates.js");
const CSWA = require("../js/cswa-portfolio.js");

const item = { id: "x", projectId: "p", status: "published", publishedAt: "2026-10-24T14:00:00-04:00" };
const list = [item, { id: "y", projectId: "q", status: "upcoming", publishedAt: "2026-10-24T14:00:00-04:00" }];

test("not new before publication", () => assert.equal(C.isNew(item, new Date("2026-10-24T17:59:59Z")), false));
test("new at publication instant", () => assert.equal(C.isNew(item, new Date("2026-10-24T18:00:00Z")), true));
test("new just before 7 days", () => assert.equal(C.isNew(item, new Date("2026-10-31T17:59:59Z")), true));
test("expired at exactly 7 days", () => assert.equal(C.isNew(item, new Date("2026-10-31T18:00:00Z")), false));
test("upcoming items are never new", () => assert.equal(C.isItemNew("y", new Date("2026-10-25T00:00:00Z"), list), false));
test("invalid date is not new", () => assert.equal(C.isNew({ ...item, publishedAt: "bad" }, new Date()), false));
test("project badge follows its items", () => {
  assert.equal(C.isProjectNew("p", new Date("2026-10-25T00:00:00Z"), list), true);
  assert.equal(C.isProjectNew("p", new Date("2026-11-01T00:00:00Z"), list), false);
  assert.equal(C.isProjectNew("other", new Date("2026-10-25T00:00:00Z"), list), false);
});
test("registry activates the visual work NEW badge for seven days", () => {
  assert.deepEqual(C.items.map((i) => i.id), ["cswa-practice-model-pp427", "recycling-build-video", "digital-art-gallery", "popsicle-stick-truss-bridge", "vehicle-suspension-modeling"]);
  const gallery = C.items.find((i) => i.id === "digital-art-gallery");
  assert.equal(gallery.title, "Blender Animation Studies");
  assert.equal(gallery.url, "blender.html#animation");
  assert.equal(gallery.subtitle, "Orbital Core added · City Pulse updated");
  assert.equal(gallery.publishedAt, "2026-12-19T13:12:44-05:00");
  const publishedAt = new Date("2026-12-19T18:12:44Z");
  assert.equal(C.isItemNew(gallery.id, publishedAt), true);
  assert.ok(C.selectFeed(publishedAt).some((item) => item.id === gallery.id));
  assert.equal(C.isNew(gallery, new Date(Date.parse(gallery.publishedAt) + C.NEW_WINDOW_MS)), false);
});

test("CSWA practice model is current on the Home feed and expires automatically", () => {
  const item = C.items.find((entry) => entry.id === "cswa-practice-model-pp427");
  assert.equal(item.title, "SOLIDWORKS | CSWA Practice Problems");
  assert.equal(item.subtitle, "Added Dec 20–22 · PP4.27, PP5.6, PP6.12, PP8.2");
  assert.equal(item.coverImage, "assets/images/cswa/models/PP8.2/isometric and the mass properties.png");
  assert.equal(item.url, "cswa.html");
  const published = new Date(item.publishedAt);
  assert.equal(C.isNew(item, published), true);
  assert.equal(C.isNew(item, new Date(published.getTime() + C.NEW_WINDOW_MS)), false);
});

test("engineering reports are published on November 4 with seven-day NEW badges", () => {
  const reports = C.items.filter((i) => i.updateType === "report");
  assert.deepEqual(reports.map((i) => i.title), ["Popsicle-Stick Truss Bridge", "Suspension System Modeling"]);
  assert.ok(reports.every((i) => i.publishedAt === "2026-11-04T15:37:14Z"));
  const now = new Date("2026-11-04T16:00:00Z");
  for (const report of reports) {
    assert.equal(C.isNew(report, now), true);
    assert.equal(C.isNew(report, new Date(Date.parse(report.publishedAt) + C.NEW_WINDOW_MS)), false);
  }
  assert.deepEqual(C.selectFeed(now).map((i) => i.id), [
    "popsicle-stick-truss-bridge",
    "vehicle-suspension-modeling",
    "recycling-build-video"
  ]);
});

test("every content-update page loads the versioned registry", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  for (const page of ["index.html", "portfolio.html", "project-recycling.html", "project-truss.html", "project-dynamics.html"]) {
    assert.match(read(page), /src="js\/content-updates\.js\?v=\d+" defer>/, page);
  }
});

test("pages: links, embed, and badge hooks", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const index = read("index.html");
  assert.match(index, /id="latest-feed"/);
  assert.match(index, /<a class="explore-link" href="portfolio\.html">Explore All Work/);
  assert.equal((index.match(/data-new-project=|data-new-item=/g) || []).length, 0);
  assert.match(read("portfolio.html"), /<a class="work-card is-wide is-recycling" href="project-recycling\.html" data-tone="sustainability" data-new-project="plastic-filament-recycling"/);
  const page = read("project-recycling.html");
  assert.match(page, /youtube-nocookie\.com\/embed\/VwZgvXHe2K4/);
  assert.doesNotMatch(page, /autoplay/);
  assert.match(page, /allowfullscreen/);
  assert.equal((page.match(/data-new-item=/g) || []).length, 1);
  assert.match(page, /<h2 id="build-video-title" data-new-item="recycling-build-video">Full Build Video<\/h2>/);
  assert.equal((page.match(/youtu\.be\/VwZgvXHe2K4/g) || []).length, 1);
  assert.equal((page.match(/Coming Soon/g) || []).length, 2);
  assert.doesNotMatch(page, /case-section|Follow the complete|Ender-3|Case study/);
});

test("Blender animation gallery uses current videos and credits the tutorial creator", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "blender.html"), "utf8");
  const animation = html.match(/<section class="creative-detail-section" id="animation"[\s\S]*?<\/section>/)[0];
  const firstItem = animation.match(/<article class="creative-video-item">[\s\S]*?<\/article>/)[0];
  assert.match(firstItem, /Orbital%20Core\.mp4/);
  assert.match(animation, /City%20Pulse%20\(2\)\.mp4/);
  assert.doesNotMatch(animation, /City%20Pulse\.mp4/);
  assert.match(animation, /inspired by tutorials from <a href="https:\/\/www\.youtube\.com\/@TheDucky3D"[^>]*>Ducky 3D<\/a>/);
  assert.match(animation, /modeling, animation, customization, and rendering were completed by me/);
  assert.match(animation, /understanding how the techniques work and learning to apply them creatively on my own/);
  assert.match(animation, /<video[^>]+autoplay muted loop playsinline/);
  for (const asset of ["Orbital Core.mp4", "City Pulse (2).mp4"]) {
    assert.ok(fs.existsSync(path.join(root, "assets", "videos", "creative", "blender", "animations", asset)), asset);
  }
});

test("Creative collection covers stay separate from gallery images", () => {
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
  const collections = [
    ["blender.html", "blender-modeling", "assets/images/creative/blender/17909941443034331.webp", "assets/images/covers/blender/cover.webp"],
    ["art-school.html", "art-school", "assets/images/creative/art-school/17874420897003034.jpg", "assets/images/covers/art-school/cover.jpg"],
    ["independent-art.html", "independent-art", "assets/images/creative/independent/2022-2023/17981327582602010.jpg", "assets/images/covers/independent-art/cover.jpg"]
  ];
  for (const [page, group, galleryImage, coverImage] of collections) {
    const html = read(page);
    assert.ok(html.includes(`data-lightbox-group="${group}"`), page);
    assert.ok(html.includes(`href="${galleryImage}"`), page);
    assert.ok(!html.includes(`href="${coverImage}"`), page);
    assert.ok(fs.existsSync(path.join(root, galleryImage)), galleryImage);
    assert.ok(fs.existsSync(path.join(root, coverImage)), coverImage);
  }
  assert.match(read("portfolio.html"), /href="blender\.html"[\s\S]*?assets\/images\/covers\/blender\/cover\.webp/);
  assert.match(read("portfolio.html"), /src="assets\/images\/covers\/blender\/cover\.webp"/);
});

test("Portfolio catalog sections and Home highlights", () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const work = read("portfolio.html");
  for (const id of ["engineering-projects", "research", "design-creative"]) assert.ok(work.includes(`<section class="portfolio-section" id="${id}"`), id);
  for (const name of ["Plastic-to-Filament Recycling System", "Wind Turbine Research",   "Popsicle-Stick Truss Bridge", "Suspension System Modeling", "CAD &amp; Prototyping"]) {
      assert.ok(work.includes(`<h3>${name}</h3>`), name);
  }
  assert.match(work, /href="research\.html"/);
  const home = read("index.html");
  assert.match(home, /Latest Updates/);
  assert.doesNotMatch(home, /Popsicle|Blender|Wind Turbine|Suspension|class="work-card/);
  assert.doesNotMatch(work, /index-code|Academic|Coursework/);
});

const root = path.join(__dirname, "..");
const pages = fs.readdirSync(root).filter((f) => f.endsWith(".html") && f !== "projects.html");

test("same main navigation on every page", () => {
  const navOf = (h) => h.match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0].replace(/ aria-current="page"/g, "").replace(/>\s+</g, "><");
  const base = navOf(fs.readFileSync(path.join(root, "index.html"), "utf8"));
  for (const p of pages) assert.equal(navOf(fs.readFileSync(path.join(root, p), "utf8")), base, p);
});

test("every local link and anchor resolves", () => {
  for (const p of [...pages, "projects.html"]) {
    const html = fs.readFileSync(path.join(root, p), "utf8");
    for (const m of html.matchAll(/href="([^"#?:]*)(\?[^"#]*)?(#[^"]*)?"/g)) {
      const [, file, , hash] = m;
      const target = decodeURIComponent(file) || p;
      assert.ok(fs.existsSync(path.join(root, target)), `${p} -> ${target}`);
      if (hash && target.endsWith(".html")) {
        assert.ok(fs.readFileSync(path.join(root, target), "utf8").includes(`id="${hash.slice(1)}"`), `${p} -> ${target}${hash}`);
      }
    }
  }
});

test("project pages have breadcrumb and standardized back link", () => {
  const destinations = {
    "project-recycling.html": ["portfolio.html#engineering-projects", "Back to Engineering Projects"],
    "project-truss.html": ["portfolio.html#engineering-projects", "Back to Engineering Projects"],
    "project-dynamics.html": ["portfolio.html#engineering-projects", "Back to Engineering Projects"],
    "research.html": ["portfolio.html#research", "Back to Research"]
  };
  for (const [p, [href, label]] of Object.entries(destinations)) {
    const html = fs.readFileSync(path.join(root, p), "utf8");
    assert.match(html, /class="breadcrumb"/, p);
    assert.ok(html.includes(`class="text-link back-navigation" href="${href}">${label}</a>`), p);
  }
});

test("statics project uses the added image asset on Portfolio and Home", () => {
  const report = C.items.find((item) => item.id === "popsicle-stick-truss-bridge");
  assert.equal(report.coverImage, "assets/images/covers/truss-bridge/cover.png");
  assert.match(report.coverAlt, /popsicle-stick truss bridge/i);
  const html = fs.readFileSync(path.join(root, "portfolio.html"), "utf8");
  assert.match(html, /href="project-truss\.html" data-new-project="popsicle-stick-truss-bridge">[\s\S]*?<img src="assets\/images\/covers\/truss-bridge\/cover\.png" alt="[^"]+" loading="lazy" decoding="async" width="1670" height="942">/);
  assert.equal(report.coverImage, "assets/images/covers/truss-bridge/cover.png");
  assert.ok(fs.existsSync(path.join(root, report.coverImage)));
});

test("dynamics project uses the added image asset on Portfolio and Home", () => {
  const report = C.items.find((item) => item.id === "vehicle-suspension-modeling");
  assert.equal(report.coverImage, "assets/images/covers/suspension-system/cover.png");
  assert.match(report.coverAlt, /MATLAB suspension model/i);
  const html = fs.readFileSync(path.join(root, "portfolio.html"), "utf8");
  assert.match(html, /href="project-dynamics\.html" data-new-project="vehicle-suspension-modeling">[\s\S]*?<img src="assets\/images\/covers\/suspension-system\/cover\.png" alt="[^"]+" loading="lazy" decoding="async" width="1448" height="1086">/);
  assert.ok(fs.existsSync(path.join(root, report.coverImage)));
});

test("engineering report pages embed and link to their matching original PDFs", () => {
  const projects = [
    ["project-truss.html", "Term%20Project%20Report_statics_2025_fall.pdf", "assets/documents/Term Project Report_statics_2025_fall.pdf"],
    ["project-dynamics.html", "Term%20Project%20Report_dynamics_2026_spring_public.pdf", "assets/documents/Term Project Report_dynamics_2026_spring_public.pdf"]
  ];
  for (const [page, encodedPdf, diskPdf] of projects) {
    const html = fs.readFileSync(path.join(root, page), "utf8");
    assert.equal((html.match(new RegExp(encodedPdf.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length, 4, page);
    if (page === "project-dynamics.html") {
      assert.equal((html.match(/Term%20Project%20Report_dynamics_2026_spring_public\.pdf\?v=signed-20261105/g) || []).length, 4);
    }
    assert.match(html, /<object data="assets\/documents\/Term%20Project%20Report_/);
    assert.match(html, /Open PDF in New Tab/);
    assert.match(html, /Download PDF/);
    assert.doesNotMatch(html, /Coming Soon|placeholder for|Summarize the project/);
    assert.ok(fs.readFileSync(path.join(root, diskPdf)).subarray(0, 5).toString() === "%PDF-", diskPdf);
  }
});

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.parse("2026-10-24T18:00:00Z");
const mk = (id, daysAgo, extra = {}) => ({ id, projectId: id, title: id, category: "c", subtitle: "s", coverImage: "x.jpg", url: "x.html", status: "published", publishedAt: new Date(T0 - daysAgo * DAY).toISOString(), updatedAt: null, ...extra });
const ids = (l, now = new Date(T0 + 1000)) => C.selectFeed(now, l).map((i) => i.id);

test("feed: only two items exist -> exactly two, no fillers", () => assert.deepEqual(ids([mk("a", 1), mk("b", 90)]), ["a", "b"]));
test("feed: four or more recent -> newest four, newest first", () => assert.deepEqual(ids([mk("a", 5), mk("b", 1), mk("c", 3), mk("d", 2), mk("e", 4)]), ["b", "d", "c", "e"]));
test("feed: recent plus older fill up to four", () => assert.deepEqual(ids([mk("a", 2), mk("b", 100), mk("c", 200), mk("d", 300), mk("e", 400)]), ["a", "b", "c", "d"]));
test("feed: nothing in 30 days -> three newest", () => assert.deepEqual(ids([mk("a", 40), mk("b", 50), mk("c", 60), mk("d", 70)]), ["a", "b", "c"]));
test("feed: never empty without recent work", () => assert.equal(ids([mk("a", 400)]).length, 1));
test("feed: new item < 7 days gets NEW, 7+ days does not", () => {
  const l = [mk("a", 6.9), mk("b", 7.1)];
  assert.equal(C.isItemNew("a", new Date(T0), l), true);
  assert.equal(C.isItemNew("b", new Date(T0), l), false);
});
test("feed: meaningful update moves the existing card to top without duplicating or re-badging", () => {
  const l = [mk("a", 60, { updatedAt: new Date(T0 - DAY).toISOString() }), mk("b", 10)];
  assert.deepEqual(ids(l), ["a", "b"]);
  assert.equal(C.isItemNew("a", new Date(T0), l), false);
});
test("feed: unchanged dates keep order regardless of other edits", () => {
  const a = mk("a", 10), b = mk("b", 5);
  assert.deepEqual(ids([a, b]), ids([{ ...a, subtitle: "typo fixed", url: "y.html" }, { ...b, coverImage: "z.jpg" }]));
});
test("feed: future and upcoming content is hidden", () => {
  const l = [mk("a", 1), mk("future", -3), mk("soon", 1, { status: "upcoming" }), mk("bad", 1, { publishedAt: "garbage" })];
  assert.deepEqual(ids(l), ["a"]);
});
test("feed: one card per project", () => {
  assert.deepEqual(ids([mk("a", 1, { projectId: "p" }), mk("b", 2, { projectId: "p" }), mk("c", 3)]), ["a", "c"]);
});
test("feed: undated legacy entry shows last and never NEW", () => {
  const l = [mk("old", 0, { publishedAt: null }), mk("a", 100)];
  assert.deepEqual(ids(l), ["a", "old"]);
  assert.equal(C.isItemNew("old", new Date(T0), l), false);
});
test("real feed: future Creative Work publication stays hidden", () => {
  const feed = C.selectFeed(new Date("2026-10-25T00:00:00Z"));
  assert.deepEqual(feed.map((i) => i.id), ["recycling-build-video"]);
  assert.equal(C.isItemNew("recycling-build-video", new Date("2026-10-25T00:00:00Z")), true);
  assert.equal(C.isItemNew("recycling-build-video", new Date("2026-11-01T00:00:00Z")), false);
  assert.equal(C.isItemNew("digital-art-gallery", new Date("2026-10-25T00:00:00Z")), false);
});
test("every registry entry has a real cover image and valid destination", () => {
  for (const i of C.items) {
    assert.ok(fs.existsSync(path.join(root, i.coverImage)), i.coverImage);
    const [file, hash] = i.url.split("#");
    assert.ok(fs.existsSync(path.join(root, file)), i.url);
    if (hash) assert.ok(fs.readFileSync(path.join(root, file), "utf8").includes(`id="${hash}"`), i.url);
  }
});

test("CSWA volume error uses full precision and rejects invalid inputs", () => {
  assert.equal(CSWA.calculateRelativeError(100, 105), 5);
  assert.equal(CSWA.formatRelativeError(CSWA.calculateRelativeError(3, 4)), "33.3333%");
  assert.equal(CSWA.formatRelativeError(CSWA.calculateRelativeError(185177, 185191.48)), "0.0078%");
  assert.equal(CSWA.formatVolume(185177, "mm³"), "185,177.00 mm³");
  assert.equal(CSWA.formatVolume(185191.48, "mm³"), "185,191.48 mm³");
  assert.equal(CSWA.formatRelativeError(CSWA.calculateRelativeError(100, 100)), "0.0000%");
  for (const invalid of [null, "", 0, -1, "bad", Infinity]) {
    assert.equal(CSWA.calculateRelativeError(100, invalid), null);
    assert.equal(CSWA.calculateRelativeError(invalid, 100), null);
  }
  assert.equal(CSWA.formatRelativeError(null), "—");
});

test("CSWA page is linked, attributed, data-driven, and not marked NEW", () => {
  const portfolio = fs.readFileSync(path.join(root, "portfolio.html"), "utf8");
  const page = fs.readFileSync(path.join(root, "cswa.html"), "utf8");
  const detail = fs.readFileSync(path.join(root, "cswa-pp4-27.html"), "utf8");
  const records = JSON.parse(fs.readFileSync(path.join(root, "data", "cswa-models.json"), "utf8"));
  const requiredFields = ["id", "problemNumber", "images", "referenceDrawingPath", "referenceVolume", "modeledVolume", "volumeUnit", "whatILearned"];

  assert.equal(records.length, 10);
  for (const record of records) {
    for (const field of requiredFields) assert.ok(Object.hasOwn(record, field), `${record.id}: ${field}`);
    assert.equal(record.volumeUnit, "mm³");
    assert.equal(Array.isArray(record.images), true);
  }
  const pp427 = records.find((record) => record.id === "PP4.27");
  assert.equal(CSWA.isModelReady(pp427), true);
  assert.equal(pp427.images.length, 3);
  assert.equal(pp427.referenceDrawingPath, null);
  assert.deepEqual(CSWA.modelImages(pp427).map((image) => image.caption), [
    "Isometric View — completed 3D model and Feature Tree",
    "Sketch 1 — Curved Handle — initial handle geometry and dimensional construction",
    "Sketch 2 — Mounting Bracket — connected bracket geometry"
  ]);
  const futureModel = {
    ...pp427,
    referenceDrawingPath: "assets/images/cswa/models/PP5.4/reference-drawing.webp"
  };
  assert.equal(CSWA.modelImages(futureModel).at(-1).src, futureModel.referenceDrawingPath);
  assert.equal(CSWA.modelImages(futureModel).at(-1).caption, "Reference Drawing — Practice Problem 4.27");
  assert.deepEqual(pp427.images.map((image) => image.src), [
    "assets/images/cswa/models/PP4.27/isometric.png",
    "assets/images/cswa/models/PP4.27/sketch-1.png",
    "assets/images/cswa/models/PP4.27/sketch-2.png"
  ]);
  for (const image of pp427.images) assert.ok(fs.existsSync(path.join(root, image.src)), image.src);
  assert.equal(pp427.referenceVolume, 185177);
  assert.equal(pp427.modeledVolume, 185191.48);
  assert.equal(pp427.skillsPracticed.length, 9);
  assert.equal(pp427.highlights.length, 4);
  const pp56 = records.find((record) => record.id === "PP5.6");
  assert.equal(pp56.problemNumber, "PP5.6");
  assert.equal(pp56.detailPageUrl, "cswa-pp5-6.html");
  assert.equal(pp56.images.length, 7);
  assert.equal(CSWA.isModelReady(pp56), true);
  assert.equal(pp56.title, "Reference Geometry");
  const pp612 = records.find((record) => record.id === "PP6.12");
  assert.equal(pp612.problemNumber, "PP6.12");
  assert.equal(pp612.detailPageUrl, "cswa-pp6-12.html");
  assert.equal(pp612.images.length, 6);
  assert.equal(pp612.referenceVolume, 4630);
  assert.equal(pp612.modeledVolume, 4630.2);
  assert.equal(CSWA.formatRelativeError(CSWA.calculateRelativeError(pp612.referenceVolume, pp612.modeledVolume)), "0.0043%");
  assert.equal(CSWA.isModelReady(pp612), true);
  for (const image of pp612.images) assert.ok(fs.existsSync(path.join(root, image.src)), image.src);
  const pp82 = records.find((record) => record.id === "PP8.2");
  assert.equal(pp82.problemNumber, "PP8.2");
  assert.equal(pp82.difficulty, "Medium — Level 8");
  assert.equal(pp82.detailPageUrl, "cswa-pp8-2.html");
  assert.equal(pp82.images.length, 3);
  assert.equal(pp82.referenceVolume, 288);
  assert.equal(pp82.modeledVolume, 288.43);
  assert.equal(CSWA.formatRelativeError(CSWA.calculateRelativeError(pp82.referenceVolume, pp82.modeledVolume)), "0.1493%");
  assert.equal(CSWA.isModelReady(pp82), true);
  for (const image of pp82.images) assert.ok(fs.existsSync(path.join(root, image.src)), image.src);
  assert.equal(pp56.referenceVolume, 2344);
  assert.equal(pp56.modeledVolume, 2343.46);
  assert.equal(CSWA.formatRelativeError(CSWA.calculateRelativeError(pp56.referenceVolume, pp56.modeledVolume)), "0.0230%");
  for (const image of pp56.images) assert.ok(fs.existsSync(path.join(root, image.src)), image.src);
  assert.equal(records.filter(CSWA.isModelReady).length, 4);
  assert.equal(pp427.detailPageUrl, "cswa-pp4-27.html");
  assert.match(pp427.galleryDescription, /parametric reconstruction/i);
  assert.match(portfolio, /id="cad-prototyping"[\s\S]*?href="cswa\.html"/);
  assert.match(portfolio, /work-card is-wide is-cswa-preview" href="cswa\.html"/);
  assert.match(portfolio, /Certification in Preparation/);
  assert.match(portfolio, /assets\/images\/covers\/cswa\/cover\.png/);
  assert.match(portfolio, /css\/style\.css\?v=\d+/);
  assert.match(page, /css\/style\.css\?v=\d+/);
  assert.match(page, /js\/cswa-portfolio\.js\?v=\d+" defer/);
  assert.match(page, /data-cswa-gallery/);
  assert.match(page, /Loading practice models/);
  assert.match(page, /<h1 class="page-hero__title">SOLIDWORKS \| CSWA Practice Problems<\/h1>/);
  assert.match(page, /With a background in art, I've enjoyed designing and creating things since childhood/);
  assert.match(page, /After completing the Engineering Graphics course at Shippensburg University and gaining practical SOLIDWORKS experience through my work in campus Media Services/);
  assert.match(page, /This page documents my ongoing preparation through selected practice models, highlighting the challenges I encountered, how I approached them, and what I learned along the way\./);
  assert.doesNotMatch(page, /Status:.*In Preparation|About This Collection/);
  assert.match(page, /class="text-link back-navigation" href="portfolio\.html#design-creative">Back to Design and Visual Work/);
  assert.doesNotMatch(page, /About This Collection/);
  assert.match(page, /id="cswa-gallery-title">Practice Models/);
  assert.match(detail, /data-cswa-model-detail="PP4\.27"/);
  assert.doesNotMatch(detail, /class="page-hero reveal"/);
  assert.match(detail, /breadcrumb/);
  assert.doesNotMatch(detail, /Why Volume Verification Matters/);
  assert.doesNotMatch(detail, /SOLIDWORKS Help — Mass Properties/);
  assert.match(detail, /class="text-link back-navigation" href="cswa\.html">Back to CSWA Practice Problems/);
  assert.match(page, /https:\/\/www\.solidworks\.com\/solution\/education\/practice-problems/);
  assert.match(page, /Why Volume Verification Matters/);
  assert.match(page, /SOLIDWORKS Documentation — Compare Geometry Report/);
  assert.doesNotMatch(page, /SOLIDWORKS Help — Mass Properties/);
  assert.doesNotMatch(page, /cswa-model-card/);
  assert.equal((detail.match(/https:\/\/www\.solidworks\.com\/solution\/education\/practice-problems\?level=4/g) || []).length, 1);
  assert.doesNotMatch(page, /data-new-item|data-new-project|new-badge/);
  assert.doesNotMatch(portfolio, /href="cswa\.html"[^>]*(?:data-new-item|data-new-project)/);
  assert.equal((page.match(/https:\/\/www\.solidworks\.com\/solution\/education\/practice-problems/g) || []).length, 1);
  assert.match(pp427.whatILearned, /^# Modeling Workflow/);
  assert.match(pp427.whatILearned, /# Engineering Notes & Reflections/);
  assert.equal((pp427.whatILearned.match(/^# /gm) || []).length, 2);
  assert.match(pp427.whatILearned, /### Discovering Underdefined Sketches/);
  assert.match(pp427.whatILearned, /\*\*both main sketches were still underdefined\*\*/);
  assert.ok(pp427.whatILearned.indexOf("### Discovering Underdefined Sketches") > pp427.whatILearned.indexOf("# Engineering Notes & Reflections"));
  assert.match(pp427.whatILearned, /\*\*Convert Entities\*\*/);
  assert.match(pp427.whatILearned, /an accurate-looking model is not necessarily a well-constructed parametric model\.$/);
});
