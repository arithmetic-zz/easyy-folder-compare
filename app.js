const $ = (selector) => document.querySelector(selector);
const icons = {
  chart: "M3 3v18h18M8 16v-5m5 5V5m5 11V8",
  storage: "M5 4h14l3 10v5H2v-5zM2 14h20M6 17h1m3 0h1",
  layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.6 2.5Q12 12.5 12 14m0 3v.2",
  reset: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  unchecked: "M12 3 2 21h20L12 3ZM12 9v5m0 3v.2",
  ignore:
    "M3 3l18 18M10 5q7-1 12 7l-3 4M6 6l-4 6q6 10 16 6M10 10a3 3 0 0 0 4 4",
  copy: "M5 15H3V3h12v2M8 8h13v13H8zM11 14h7m-3-3 3 3-3 3",
  tree: "M4 3v15h8M4 7h8M12 4h8v6h-8zM12 15h8v6h-8z",
  arrow: "M9 5l7 7-7 7",
  shield: "M12 2l9 4v6q-1 7-9 10Q4 19 3 12V6z M8 12l3 3 5-6",
  moon: "M21 13A9 9 0 0 1 11 3a9.3 9.3 0 1 0 10 10Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  open: "M3 19V5q0-1 1-1h6l3 3h6v4M3 19l3-8h16l-3 9H4z",
  swap: "M3 8h17l-4-4m5 12H4l4 4",
  file: "M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4",
  hash: "M10 3L6 21M18 3l-4 18M4 9h17M3 15h17",
  filter: "M3 7h3m5 0h10M7 5h4v4H7zM3 17h10m5 0h3m-8-2h4v4h-4z",
  play: "M6 4l13 8-13 8Z",
  stop: "M5 5h14v14H5Z",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  same: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 12l3 3 5-6",
  missing: "M5 3h9l5 5v13H5zM14 3v6h5M9 15h6",
  different: "M5 9h14M5 15h14M16 4 8 20",
  extra: "M5 3h9l5 5v13H5zM14 3v6h5M9 15h6m-3-3v6",
};
function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="${["play", "stop"].includes(name) ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}
document
  .querySelectorAll("[data-icon]")
  .forEach((i) => (i.innerHTML = icon(i.dataset.icon)));
function theme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  $("#theme i").innerHTML = icon(dark ? "sun" : "moon");
}
theme(
  localStorage.theme
    ? localStorage.theme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches,
);
$("#theme").onclick = () => {
  const dark = !document.documentElement.classList.contains("dark");
  localStorage.theme = dark ? "dark" : "light";
  theme(dark);
};

function translateLabels() {
  Object.assign(labels, {
    same: t("Identisch"),
    missing: t("Fehlend"),
    different: t("Abweichend"),
    extra: t("Zusätzlich"),
    unchecked: t("Nicht geprüft"),
  });
  Object.assign(tips, {
    same: t("Gleicher relativer Pfad und gleiche Größe"),
    missing: t("Nur in der Quelle"),
    different: t("Größe oder Prüfsumme weicht ab"),
    extra: t("Nur im Ziel"),
    unchecked: t(
      "SHA-256 konnte nicht zuverlässig ermittelt werden. Betroffene Dateien anzeigen.",
    ),
  });
}
const labels = {},
  tips = {};
translateLabels();
const fmt = (n) => n.toLocaleString(locale());
let rows = [],
  filtered = [],
  status = "",
  page = 0,
  finished = false,
  hash = false,
  controller;
const limit = 100;
for (const key of Object.keys(labels)) {
  const button = document.createElement("button");
  button.className = key;
  button.title = tips[key];
  button.innerHTML = `<i>${icon(key)}</i><strong>–</strong><span>${labels[key]}</span>`;
  button.onclick = () => {
    status = status === key ? "" : key;
    filter();
  };
  $("#stats").append(button);
}
function size(bytes) {
  if (bytes === null) return "—";
  const unit = Math.min(
    5,
    Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1024)),
  );
  return (
    (bytes / 1024 ** unit).toLocaleString(locale(), {
      maximumFractionDigits: 2,
    }) +
    " " +
    ["B", "KiB", "MiB", "GiB", "TiB", "PiB"][unit]
  );
}
let treeMode = localStorage.view === "tree";
let root,
  snapshot,
  hashedPairs = 0;

const folders = new Map();
const folderStats = new Map();
function buildTree() {
  folders.clear();
  root = { path: "", dirs: new Map(), files: [], depth: -1 };
  for (const file of filtered) {
    const parts = file[0].split("/");
    parts.pop();
    let node = root;
    for (const name of parts) {
      if (!node.dirs.has(name)) {
        const path = (node.path || "") + name + "/";
        const child = {
          name,
          path,
          parent: node,
          depth: node.depth + 1,
          dirs: new Map(),
          files: [],
          count: 0,
          open: false,
        };
        node.dirs.set(name, child);
        folders.set(path, child);
      }
      node = node.dirs.get(name);
      node.count++;
    }
    node.files.push(file);
  }
}

// Page by visible files and collapsed folders. Repeat their parents on each page.
function visibleEntries() {
  const entries = [];
  function visit(node) {
    for (const child of node.dirs.values()) {
      child.first = entries.length;
      if (child.open) visit(child);
      else entries.push({ parent: child });
    }
    for (const file of node.files) entries.push({ parent: node, file });
  }
  visit(root);
  return entries;
}
function markDepth(row, depth) {
  if (!depth) return;
  row.style.setProperty("--indent", Math.min(depth, 5) * 10 + "px");
  row.style.setProperty("--rail", "2px solid var(--border)");
}
function folderRow(body, node) {
  const row = body.insertRow();
  row.className = "folder-row";
  markDepth(row, node.depth);
  const cell = row.insertCell();
  cell.className = "branch";
  const button = document.createElement("button");
  button.setAttribute("aria-expanded", node.open);
  const { differences, unchecked, left, right, canCopy } = folderStats.get(
    node.path,
  );
  const state = unchecked ? "unchecked" : differences ? "different" : "same";
  const description = unchecked
    ? fmt(unchecked) +
      t(" nicht geprüft · ") +
      fmt(differences) +
      t(" bestätigte Unterschiede")
    : differences
      ? fmt(differences) +
        (differences === 1 ? t(" Unterschied") : t(" Unterschiede")) +
        t(" im gesamten Ordner")
      : t("Alle Dateien identisch nach ") +
        (hash ? "SHA-256" : t("Dateigröße"));
  button.title = (node.path || node.name) + " · " + description;
  button.style.paddingLeft = 22 * node.depth + "px";
  button.innerHTML =
    "<i>" +
    icon("arrow") +
    '</i><i class="folder"></i><span></span><small></small>';
  const indicator = document.createElement("span");
  indicator.className = "folder-status " + state;
  indicator.title = description;
  indicator.innerHTML = icon(state);
  indicator.append(
    unchecked
      ? fmt(unchecked) +
          t(" nicht geprüft") +
          (differences ? " · ≠ " + fmt(differences) : "")
      : differences
        ? fmt(differences) +
          (differences === 1 ? t(" Unterschied") : t(" Unterschiede"))
        : t("Identisch"),
  );
  row.insertCell().append(indicator);
  for (const bytes of [left, right]) {
    const cell = row.insertCell();
    cell.textContent =
      left !== right && bytes !== null && size(left) === size(right)
        ? fmt(bytes) + " B"
        : size(bytes);
    if (bytes !== null)
      cell.title = fmt(bytes) + t(" Bytes einschließlich Unterordnern");
  }
  addActions(row, node.path, canCopy);
  button.querySelector("span").textContent = node.name;
  button.querySelector("small").textContent = fmt(node.count);
  button.onclick = () => {
    node.open = !node.open;
    page = Math.floor(node.first / limit);
    draw(node);
  };
  cell.append(button);
  return button;
}
$("#tree").onclick = () => {
  treeMode = !treeMode;
  localStorage.view = treeMode ? "tree" : "list";
  filter();
};
function setExpanded(open) {
  for (const folder of folders.values()) folder.open = open;
  page = 0;
  draw();
}
$("#expand").onclick = () => setExpanded(true);
$("#collapse").onclick = () => setExpanded(false);
$("#differences").onclick = () => {
  status = status === "differences" ? "" : "differences";
  filter();
};
const selection = new Map();
function syncSelection() {
  const visible = [...document.querySelectorAll(".pick-file")];
  let checked = 0;
  for (const box of visible) {
    box.checked = selection.has(box.value);
    box.closest("tr").classList.toggle("marked", box.checked);
    if (box.checked) checked++;
  }
  const master = $("#selectPage");
  master.disabled = !visible.length;
  master.checked = checked > 0 && checked === visible.length;
  master.indeterminate = checked > 0 && checked < visible.length;
  $("#selection").hidden = !selection.size;
  $("#selectionCount").textContent =
    fmt(selection.size) +
    t(" ausgewählt · ") +
    size([...selection.values()].reduce((a, b) => a + b, 0));
}
function chooseFile(box, checked) {
  if (checked) selection.set(box.value, Number(box.dataset.bytes));
  else selection.delete(box.value);
}
$("#selectPage").onchange = (e) => {
  closePreview();
  for (const box of document.querySelectorAll(".pick-file"))
    chooseFile(box, e.target.checked);
  syncSelection();
};
$("#clearSelection").onclick = () => {
  closePreview();
  selection.clear();
  syncSelection();
};
$("#copySelection").onclick = () => showPreview([...selection.keys()]);
function draw(focusNode) {
  closePreview();
  const body = $("tbody");
  body.replaceChildren();
  $("#tree").setAttribute("aria-pressed", treeMode);
  $("thead th:nth-child(2)").textContent =
    treeMode && filtered.length < rows.length ? t("Status (gesamt)") : "Status";
  $("#branches").hidden = !treeMode || !folders.size;
  const entries = treeMode ? visibleEntries() : filtered;
  page = Math.min(page, Math.max(0, Math.ceil(entries.length / limit) - 1));
  const drawn = new Set();
  function showParent(node) {
    if (node === root || drawn.has(node)) return;
    showParent(node.parent);
    const button = folderRow(body, node);
    drawn.add(node);
    if (node === focusNode) button.focus({ preventScroll: true });
  }
  for (const entry of entries.slice(page * limit, (page + 1) * limit)) {
    if (treeMode) {
      showParent(entry.parent);
      if (!entry.file) continue;
    }
    const [path, key, a, b, ha, hb, reason] = treeMode ? entry.file : entry;
    const row = body.insertRow(),
      name = row.insertCell(),
      slash = path.lastIndexOf("/");
    name.textContent = path.slice(slash + 1);
    if (treeMode) {
      markDepth(row, entry.parent.depth + 1);
      name.title = path;
      const line = document.createElement("div");
      line.className = "leaf";
      line.style.marginLeft = 22 * (entry.parent.depth + 1) + "px";
      line.innerHTML = "<i>" + icon("file") + "</i>";
      line.append(name.textContent);
      name.replaceChildren(line);
    } else if (slash >= 0) {
      const dir = document.createElement("small");
      dir.textContent = path.slice(0, slash + 1);
      name.append(dir);
    }
    const badge = document.createElement("span");
    badge.className = "badge " + key;
    badge.textContent = labels[key];
    badge.title =
      ha && hb
        ? ha !== hb
          ? t("Abweichende Prüfsummen")
          : t("SHA-256 stimmt überein")
        : tips[key];
    if (reason) {
      badge.title = reason;
      const explanation = document.createElement("small");
      explanation.textContent = reason;
      name.append(explanation);
    }
    row.insertCell().append(badge);
    for (const [n, h] of [
      [a, ha],
      [b, hb],
    ]) {
      const cell = row.insertCell();
      cell.textContent =
        a !== b && n !== null && size(a) === size(b) ? fmt(n) + " B" : size(n);
      if (h) {
        const short = document.createElement("small");
        short.className = "digest";
        short.textContent = h.slice(0, 12) + "…";
        cell.append(short);
      }
      if (n !== null)
        cell.title = fmt(n) + t(" Bytes") + (h ? " · SHA-256 " + h : "");
    }
    const canCopy = key === "missing" || key === "different";
    if (canCopy) {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = "pick-file";
      box.value = path;
      box.dataset.bytes = a;
      box.setAttribute("aria-label", path + t(" auswählen"));
      box.onchange = () => {
        closePreview();
        chooseFile(box, box.checked);
        syncSelection();
      };
      const label = document.createElement("label");
      label.className = "select-file";
      const content = document.createElement("span");
      content.append(...name.childNodes);
      label.append(box, content);
      name.append(label);
    }
    row.classList.toggle("selectable", canCopy);
    addActions(row, path, canCopy);
  }
  syncSelection();
  $("#empty").hidden = !!filtered.length;
  $("#total").textContent =
    filtered.length === rows.length
      ? fmt(rows.length)
      : fmt(filtered.length) + t(" von ") + fmt(rows.length);
  $("footer").hidden = !finished;
  $("#summary").textContent =
    fmt(filtered.length) +
    t(" von ") +
    fmt(rows.length) +
    t(" Dateien · ") +
    (hash
      ? "SHA-256 · " + fmt(hashedPairs) + t(" geprüfte Dateipaare")
      : t("Identisch nach Dateigröße"));
  const pages = Math.max(1, Math.ceil(entries.length / limit));
  $("#page").textContent = page + 1 + " / " + pages;
  $("#prev").disabled = !page;
  $("#next").disabled = page + 1 >= pages;
  $("#export").disabled = !filtered.length;
  $("#openDash").hidden = !finished;
  $("#singleDash").hidden = finished || !!controller;
  $("#clearFilters").disabled =
    !status &&
    !$("#search").value &&
    $("#extension").value === "all" &&
    $("#mode").value === "text";
  $("#prev").hidden = $("#next").hidden = $("#page").hidden = pages === 1;
  $("#empty h3").textContent = controller
    ? t("Vergleich läuft …")
    : finished
      ? t("Keine Dateien gefunden")
      : t("Bereit zum Vergleich");
  $("#message").textContent = controller
    ? t("Beide Ordner werden geprüft.")
    : finished
      ? rows.length
        ? t(
            "Ändere die Suche oder hebe den Statusfilter durch erneutes Anklicken auf.",
          )
        : t("Die Ordner enthalten keine passenden Dateien.")
      : t("Starte den Vergleich, um alle Dateien und Unterordner zu prüfen.");
}
function filter() {
  page = 0;
  const term = $("#search").value.normalize("NFC").toLowerCase();
  const ext = $("#extension").value;
  filtered = rows.filter(
    ([path, key], index) =>
      (status === "differences"
        ? key !== "same" && key !== "unchecked"
        : !status || status === key) &&
      (ext === "all" || extension(path) === ext) &&
      (matched
        ? matched.has(index)
        : path.normalize("NFC").toLowerCase().includes(term)),
  );
  if (treeMode) buildTree();
  else {
    root = null;
    folders.clear();
  }
  $("#differences").disabled = !finished;
  $("#differences").setAttribute("aria-pressed", status === "differences");
  for (const button of $("#stats").children)
    button.setAttribute("aria-pressed", status === button.className);
  draw();
}
function update() {
  loadExtensions();
  const counts = { same: 0, missing: 0, different: 0, extra: 0, unchecked: 0 };
  // Keep the full folder status independent of search and display filters.
  folderStats.clear();

  hashedPairs = 0;
  for (const [path, key, a, b, digest] of rows) {
    if (digest) hashedPairs++;
    counts[key]++;

    for (let i = path.indexOf("/"); i >= 0; i = path.indexOf("/", i + 1)) {
      const prefix = path.slice(0, i + 1);
      const stats = folderStats.get(prefix) || {
        differences: 0,
        unchecked: 0,
        left: null,
        right: null,
        canCopy: false,
      };
      if (a !== null) stats.left = (stats.left ?? 0) + a;
      if (b !== null) stats.right = (stats.right ?? 0) + b;
      if (key === "unchecked") stats.unchecked++;
      else if (key !== "same") stats.differences++;
      if (key === "different" || key === "missing") stats.canCopy = true;
      folderStats.set(prefix, stats);
    }
  }
  for (const b of $("#stats").children) {
    b.querySelector("strong").textContent = finished
      ? fmt(counts[b.className])
      : "–";
    b.hidden = b.className === "unchecked" && !counts.unchecked;
    b.disabled = !finished;
  }
  $("#stats .unchecked span").textContent =
    counts.unchecked === 1
      ? t("Datei nicht geprüft · anzeigen")
      : t("Dateien nicht geprüft · anzeigen");
  $("#search").disabled = $("#mode").disabled = !finished;
  filter();
}
$("#prev").onclick = () => {
  page--;
  draw();
};
$("#next").onclick = () => {
  page++;
  draw();
};
function extension(path) {
  const filename = path.slice(path.lastIndexOf("/") + 1);
  const dot = filename.lastIndexOf(".");
  return dot <= 0 || dot === filename.length - 1
    ? ""
    : filename.slice(dot).normalize("NFC").toLowerCase();
}
function loadExtensions() {
  const select = $("#extension"),
    previous = select.value;
  const counts = new Map();
  for (const [path] of rows) {
    const ext = extension(path);
    counts.set(ext, (counts.get(ext) || 0) + 1);
  }
  select.replaceChildren(
    new Option(t("Alle Dateitypen") + " (" + fmt(rows.length) + ")", "all"),
  );
  for (const ext of [...counts.keys()].sort((a, b) =>
    a.localeCompare(b, locale()),
  )) {
    select.add(
      new Option(
        (ext || t("Ohne Endung")) + " (" + fmt(counts.get(ext)) + ")",
        ext,
      ),
    );
  }
  select.value = counts.has(previous) ? previous : "all";
  select.disabled = !rows.length;
}
let pendingWorker,
  searchTimeout,
  matched = null;
function cancelSearch() {
  clearTimeout(searchTimeout);
  pendingWorker?.terminate();
  pendingWorker = null;
  $("#openDash").disabled = false;
  matched = null;
}
function searchHint(text, problem = false) {
  const hint = $("#searchHint");
  hint.hidden = !text;
  hint.textContent = text;
  hint.classList.toggle("problem", problem);
  $("#search").setAttribute("aria-invalid", problem);
}
function runSearch() {
  cancelSearch();
  const mode = $("#mode").value;
  const term = $("#search").value.normalize("NFC");
  const hint =
    mode === "glob"
      ? t(
          "* steht für beliebig viele Zeichen, ? für ein Zeichen. Mit / suchst du im relativen Pfad.",
        )
      : mode === "regex"
        ? t(
            "Regex durchsucht den relativen Pfad ohne Beachtung der Großschreibung. Ohne umschließende Schrägstriche eingeben.",
          )
        : "";
  $("#search").placeholder =
    mode === "glob"
      ? "*.pdf"
      : mode === "regex"
        ? String.raw`\.(pdf|docx)$`
        : t("Dateiname oder Pfad …");
  searchHint(hint);
  if (!term || mode === "text") return filter();
  matched = new Set();
  filter();
  searchHint(t("Suche läuft …"));
  const worker = new Worker("search.js");
  pendingWorker = worker;
  $("#openDash").disabled = true;
  function complete(indices, problem) {
    if (worker !== pendingWorker) return;
    cancelSearch();
    matched = new Set(indices);
    searchHint(problem || hint, !!problem);
    filter();
  }
  worker.onmessage = ({ data }) =>
    complete(
      data.matches,
      data.error ? t("Ungültiger regulärer Ausdruck.") : "",
    );
  worker.onerror = () => complete([], t("Suche nicht verfügbar."));
  searchTimeout = setTimeout(
    () =>
      complete(
        [],
        t("Die Suche dauert zu lange. Bitte vereinfache das Muster."),
      ),
    2500,
  );
  worker.postMessage({ mode, term, paths: rows.map((row) => row[0]) });
}
$("#search").oninput = runSearch;
$("#mode").onchange = runSearch;
$("#extension").onchange = filter;
$("#clearFilters").onclick = () => {
  status = "";
  $("#search").value = "";
  $("#extension").value = "all";
  $("#mode").value = "text";
  runSearch();
};
$("#language").onchange = () => {
  language = $("#language").value;
  localStorage.language = language;
  translateStatic();
  translateLabels();
  if (hash)
    tips.same = t(
      "Gleicher relativer Pfad, gleiche Größe und gleiche SHA-256-Prüfsumme",
    );
  for (const button of $("#stats").children) {
    button.title = tips[button.className];
    button.querySelector("span").textContent = labels[button.className];
  }
  $("#start").innerHTML =
    "<i>" + icon("play") + "</i>" + t("Vergleich starten");
  refreshRules();
  update();
  runSearch();
};

function reset() {
  cancelSearch();
  selection.clear();
  $("#notice").hidden = true;
  snapshot = null;
  refreshRules();
  finished = false;
  rows = [];
  status = "";
  $("#search").value = "";
  $("#mode").value = "text";
  $("#search").placeholder = t("Dateiname oder Pfad …");
  searchHint("");
  $("#error").hidden = true;
  for (const input of document.querySelectorAll(".field input")) {
    input.title = input.value;
    showPathEnd(input);
  }
  update();
}
function fail(err) {
  $("#error").hidden = false;
  $("#error").textContent = err.message;
}
async function request(path, data = {}) {
  const res = await fetch("/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Language": language },
    body: JSON.stringify(data),
    signal: controller?.signal,
  });
  if (!res.ok) throw Error((await res.json()).error);
  return path === "compare" || path === "copy" || path === "analyze"
    ? res.body.getReader()
    : res.json();
}
const src = $("#SRC"),
  dst = $("#DST");
src.oninput = dst.oninput = reset;
function showPathEnd(field) {
  if (document.activeElement === field) return;
  field.scrollLeft = field.scrollWidth;
  field.classList.toggle("clipped", field.scrollWidth > field.clientWidth);
}
const pathObserver = new ResizeObserver((entries) =>
  entries.forEach((entry) => showPathEnd(entry.target)),
);
pathObserver.observe(src);
pathObserver.observe(dst);
src.onblur = dst.onblur = (e) => {
  const field = e.currentTarget;
  requestAnimationFrame(() => showPathEnd(field));
};
$("#swap").onclick = () => {
  [src.value, dst.value] = [dst.value, src.value];
  reset();
};
for (const b of document.querySelectorAll("[data-pick]")) {
  b.onclick = async () => {
    lock(true);
    $("#start").disabled = true;
    try {
      const { path } = await request("choose");
      if (path) {
        $("#" + b.dataset.pick).value = path;
        reset();
      }
    } catch (e) {
      fail(e);
    } finally {
      lock(false);
      $("#start").disabled = false;
    }
  };
}
$("#size").onclick = $("#hash").onclick = (e) => {
  if (hash === (e.currentTarget.id === "hash")) return;
  hash = e.currentTarget.id === "hash";
  $("#size").setAttribute("aria-pressed", !hash);
  $("#hash").setAttribute("aria-pressed", hash);
  $("#warning").hidden = !hash;
  tips.same = hash
    ? t("Gleicher relativer Pfad, gleiche Größe und gleiche SHA-256-Prüfsumme")
    : t("Gleicher relativer Pfad und gleiche Größe");
  $("#stats .same").title = tips.same;
  reset();
};
const rules = () =>
  Array.from(
    document.querySelectorAll("#settings input[value]:checked"),
    (box) => box.value,
  );
$("#rules").onclick = () => $("#settings").showModal();
$("#close").onclick = () => $("#settings").close();
$("#settings").onchange = () => {
  $("#count").textContent = rules().length;
  reset();
};
function lock(value) {
  $("#language").disabled = value;
  document
    .querySelectorAll("form button:not(#start),form input")
    .forEach((el) => (el.disabled = value));
}
// The macOS picker appends a slash. Preserve exclusions saved with either spelling.
function exclusionKeys() {
  const variants = (path) => {
    const base = path.replace(/\/+$/, "") || (path ? "/" : "");
    return base && base !== "/" ? [base, base + "/"] : [base];
  };
  return variants(src.value).flatMap((a) =>
    variants(dst.value).map((b) => "ignored:" + JSON.stringify([a, b].sort())),
  );
}
function ignored() {
  const paths = exclusionKeys().flatMap((key) =>
    JSON.parse(localStorage.getItem(key) || "[]"),
  );
  return [...new Set(paths)];
}
function saveIgnored(paths) {
  const [key, ...oldKeys] = exclusionKeys();
  localStorage.setItem(key, JSON.stringify([...new Set(paths)]));
  for (const oldKey of oldKeys) localStorage.removeItem(oldKey);
}
function refreshRules() {
  const paths = ignored();
  $("#count").textContent = rules().length + paths.length;
  $("#custom").hidden = !paths.length;
  $("#ignored").replaceChildren();
  for (const path of paths) {
    const row = document.createElement("div");
    const undo = document.createElement("button");
    undo.textContent = t("Einbeziehen");
    undo.onclick = () => {
      saveIgnored(paths.filter((p) => p !== path));
      reset();
    };
    row.append(path, undo);
    $("#ignored").append(row);
  }
}
let copyTarget,
  preview,
  copying = false;
function addActions(row, path, canCopy) {
  const folder = path.endsWith("/");
  row.cells[2].dataset.column = t("Quelle");
  row.cells[3].dataset.column = t("Ziel");
  const cell = row.insertCell();
  if (!folder && !canCopy) return;
  const actions = document.createElement("div");
  actions.className = "row-actions";
  function button(type, label, handler) {
    const button = document.createElement("button");
    button.className = "action " + type;
    button.title = label + " – " + path;
    button.setAttribute("aria-label", button.title);
    button.innerHTML = icon(type) + "<span>" + label + "</span>";
    button.onclick = handler;
    actions.append(button);
  }
  if (canCopy)
    button("copy", t("Ins Ziel kopieren"), () => showPreview(path, row));
  if (folder)
    button("ignore", t("Ausschließen"), () => {
      const relative = path.slice(0, -1);
      saveIgnored([...ignored(), relative]);
      $("form").requestSubmit();
      notify(
        t("Ordner ausgeschlossen · ") +
          path +
          t(" – Rückgängig unter „Ausschlüsse“."),
      );
    });
  row.oncontextmenu = (e) => {
    e.preventDefault();
    if (copying) return;
    const wasOpen = row.classList.contains("active-row");
    clearContext();
    if (wasOpen) return;
    row.classList.add("active-row");
    row.cells[0].append(actions);
    actions.firstChild.focus({ preventScroll: true });
  };
  cell.append(actions);
}
function clearContext() {
  const row = $(".active-row");
  if (row) {
    row.lastElementChild.append(row.querySelector(".row-actions"));
    row.classList.remove("active-row");
  }
}
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".active-row")) clearContext();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !copying) {
    clearContext();
    closePreview();
  }
});
function notify(text) {
  $("#notice").hidden = false;
  $("#notice").textContent = text;
}
function closePreview() {
  const panel = $("#copy");
  panel.hidden = true;
  document.body.append(panel);
  $(".preview-row")?.remove();
  copyTarget = null;
}
$("#cancelCopy").onclick = closePreview;
function displayPlan() {
  const replace = $("#replace").checked;
  const chosen = preview.files.filter(([, , exists]) => !exists || replace);
  $("#confirmCopy").disabled = !chosen.length;
  $("#confirmCopy").textContent = replace
    ? t("Kopieren und ersetzen")
    : t("Kopieren");
  $("#amount").textContent =
    fmt(chosen.length) +
    t(" ausgewählt · ") +
    size(chosen.reduce((sum, item) => sum + item[1], 0));
  const items = $("#items");
  items.replaceChildren();
  for (const [name, , exists] of preview.files) {
    const row = document.createElement("div");
    const state = document.createElement("strong");
    state.textContent = exists
      ? replace
        ? t("Ersetzen")
        : t("Auslassen")
      : t("Neu");
    row.append(name, state);
    items.append(row);
  }
}
$("#replace").onchange = displayPlan;
async function showPreview(target, row) {
  clearContext();
  closePreview();
  const multiple = Array.isArray(target);
  const path = multiple ? "" : target;
  copyTarget = multiple ? { paths: target } : { path };
  const panel = $("#copy");
  const section = document.createElement("tr");
  section.className = "preview-row";
  const cell = section.insertCell();
  cell.colSpan = 5;
  cell.append(panel);
  if (multiple) $("tbody").prepend(section);
  else row.after(section);
  panel.hidden = false;
  $("#location").textContent = multiple
    ? fmt(target.length) + t(" ausgewählte Dateien")
    : path;
  $("#copyInfo").textContent = t("Zugriff und Dateistand prüfen …");
  $("#confirmCopy").disabled = true;
  $("#confirmCopy").hidden = false;
  $("#cancelCopy").textContent = t("Abbrechen");
  $("#plan").hidden = true;
  $("#copyProgress").hidden = true;
  $("#replace").checked = false;
  panel.scrollIntoView({ block: "nearest" });
  try {
    const result = await request("preview", { ...copyTarget, snapshot });
    if (!section.isConnected) return;
    preview = result;
    $("#location").textContent =
      t("Quelle · ") +
      preview.src +
      "/" +
      path +
      t("\nZiel · ") +
      preview.dst +
      "/" +
      path;
    const existing = preview.files.filter((item) => item[2]).length;
    $("#overwrite").hidden = !existing;
    $("#plan").hidden = false;
    $("#copyInfo").textContent =
      (path.endsWith("/")
        ? t(
            "Gesamter Ordner einschließlich Unterordnern, unabhängig von Anzeigefiltern. ",
          )
        : "") +
      fmt(preview.files.length - existing) +
      t(" neu, ") +
      fmt(existing) +
      t(
        " abweichend. Identische, zusätzliche und ungeprüfte Dateien bleiben unberührt.",
      );
    displayPlan();
  } catch (e) {
    if (section.isConnected) $("#copyInfo").textContent = e.message;
  }
}
$("#confirmCopy").onclick = async () => {
  copying = true;
  $("#language").disabled = true;
  $("main").inert = true;
  $("#cancelCopy").disabled = true;
  $("#confirmCopy").hidden = true;
  $("#plan").hidden = true;
  $("#copyProgress").hidden = false;
  $("#copyProgress").removeAttribute("value");
  $("#copyInfo").textContent = t("Kopieren …");
  let success = false,
    message;
  try {
    const msg = await readStream(
      "copy",
      {
        snapshot,
        ...copyTarget,
        confirm: true,
        replace: $("#replace").checked,
      },
      $("#copyProgress"),
      $("#copyInfo"),
    );
    const verified = new Map(Object.entries(msg.verified));
    for (const file of rows) {
      const digest = verified.get(file[0]);
      if (!digest) continue;
      selection.delete(file[0]);
      file[1] = "same";
      file[3] = file[2];
      file[4] = file[5] = digest;
    }
    message =
      fmt(verified.size) +
      (verified.size === 1 ? t(" Datei") : t(" Dateien")) +
      t(" kopiert und mit SHA-256 bestätigt.");
    success = true;
  } catch (e) {
    message = e.message;
  } finally {
    copying = false;
    $("#language").disabled = false;
    $("main").inert = false;
    $("#copyProgress").hidden = true;
    $("#cancelCopy").textContent = t("Schließen");
    $("#cancelCopy").disabled = false;
    if (success) {
      const previousPage = page;
      const expanded = [...folders.values()]
        .filter((node) => node.open)
        .map((node) => node.path);
      update();
      for (const path of expanded) {
        const folder = folders.get(path);
        if (folder) folder.open = true;
      }
      page = previousPage;
      draw();
      notify(message);
    } else {
      reset();
      fail(new Error(message + t(" Bitte erneut vergleichen.")));
    }
  }
};

async function run() {
  return readStream(
    "compare",
    {
      SRC: src.value,
      DST: dst.value,
      hash,
      exclude: rules(),
      ignored: ignored(),
    },
    $("#progress progress"),
    $("#phase"),
  );
}
async function readStream(endpoint, data, progress, phase) {
  const reader = await request(endpoint, data);
  const result = [],
    decoder = new TextDecoder();
  let pending = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) throw Error(t("Verbindung zum lokalen Server unterbrochen."));
    const lines = (pending + decoder.decode(value, { stream: true })).split(
      "\n",
    );
    pending = lines.pop();
    for (const line of lines) {
      const msg = JSON.parse(line);
      if (msg.error) throw Error(msg.error);
      if (msg.rows) result.push(...msg.rows);
      if (msg.complete) {
        if (endpoint === "copy") return msg;
        if (endpoint === "compare") snapshot = msg.snapshot;
        return result;
      }
      if (msg.name) {
        if (msg.total) progress.value = msg.done / msg.total;
        phase.textContent =
          (msg.total
            ? Math.floor((msg.done / msg.total) * 100) + " % · "
            : t("Ordner erfassen · ")) + msg.name;
      }
    }
  }
}
const comparePage = $("#compare");
const folderArt = $("#empty svg");
$("#art").append(folderArt);
function step(value) {
  if (value) {
    comparePage.dataset.step = value;
    $("#guideTitle").focus({ preventScroll: true });
  } else {
    delete comparePage.dataset.step;
    $("#empty").prepend(folderArt);
  }
  window.scrollTo(0, 0);
}
function continueSetup() {
  if (!$("#setup").reportValidity()) return;
  for (const field of [src, dst]) {
    if (!/^([/]|~[/])/.test(field.value)) {
      field.focus();
      return fail(new Error(t("Bitte gib einen vollständigen Pfad ein.")));
    }
  }
  if (src.value.replace(/\/+$/, "") === dst.value.replace(/\/+$/, "")) {
    dst.focus();
    return fail(new Error(t("Bitte wähle zwei verschiedene Ordner.")));
  }
  $("#error").hidden = true;
  step("method");
}
$("#continue").onclick = continueSetup;
$("#back").onclick = () => step("folders");
$("#skip").onclick = () => {
  step(null);
  src.focus();
};
$("form").onsubmit = async (e) => {
  e.preventDefault();
  if (comparePage.dataset.step === "folders") return continueSetup();
  if (comparePage.dataset.step === "method") step(null);
  if (controller) {
    controller.abort();
    return;
  }
  controller = new AbortController();
  reset();
  lock(true);
  $("#progress").hidden = false;
  $("progress").removeAttribute("value");
  $("#phase").textContent = t("Ordner erfassen …");
  $("#start").innerHTML = "<i>" + icon("stop") + "</i>" + t("Abbrechen");
  try {
    rows = await run();
    finished = true;
  } catch (err) {
    if (err.name !== "AbortError") fail(err);
  } finally {
    controller = null;
    lock(false);
    $("#progress").hidden = true;
    $("#start").innerHTML =
      "<i>" + icon("play") + "</i>" + t("Vergleich starten");
    update();
  }
};
$("#export").onclick = () => {
  const quote = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const csv = [
    t(
      "Pfad;Status;Quelle (Bytes);Ziel (Bytes);SHA-256 Quelle;SHA-256 Ziel;Methode",
    ),
  ];
  for (const [path, key, a, b, ha, hb] of filtered)
    csv.push(
      [
        path,
        labels[key],
        a,
        b,
        ha,
        hb,
        key === "unchecked"
          ? t("SHA-256 fehlgeschlagen")
          : ha && hb
            ? "SHA-256"
            : t("Dateigröße"),
      ]
        .map(quote)
        .join(";"),
    );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + csv.join("\r\n")], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "Easyy Folder Compare.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
};
reset();
lock(true);
request("config")
  .then((data) => {
    src.value = data.SRC;
    dst.value = data.DST;
    reset();
  })
  .catch(fail)
  .finally(() => {
    lock(false);
    $("#start").disabled = false;
  });
