// The dashboard reads comparison rows or a separate, read-only inventory.
// Keep its data independent of the comparison snapshot used for copying.
(() => {
  const panel = $("#analytics");
  const sideButtons = [...panel.querySelectorAll("[data-side]")];
  const metrics = [...panel.querySelectorAll("[data-metric]")];
  let selectedRows, side, standalone, inventory, stats, opener, oldScroll;
  let metric = "count",
    order = "count",
    direction = -1,
    pageIndex = 0;
  const pageSize = 15;
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const percent = (part, total) => {
    const value = total ? part / total : 0;
    const prefix =
      value > 0 && value < 0.001 ? "<" : value > 0.999 && value < 1 ? ">" : "";
    const rounded = prefix === "<" ? 0.001 : prefix === ">" ? 0.999 : value;
    return (
      prefix +
      rounded.toLocaleString(locale(), {
        style: "percent",
        maximumFractionDigits: 1,
      })
    );
  };
  const typeName = (name) => name || t("Ohne Endung");
  const sideName = (value) => (value === "source" ? t("Quelle") : t("Ziel"));
  const color = (i) => "var(--series-" + i + ")";
  function bar(fraction, tone) {
    const track = make("span", "dash-track");
    const fill = make("span");
    fill.style.width = fraction * 100 + "%";
    fill.style.backgroundColor = tone;
    track.append(fill);
    return track;
  }

  function showMetrics() {
    const box = $("#dashMetrics");
    box.replaceChildren();
    for (const [key, title, value] of [
      ["file", t("Dateien"), fmt(stats.count)],
      ["storage", t("Datenvolumen"), size(stats.bytes)],
      ["open", t("Ordnerpfade"), fmt(stats.folders)],
      ["layers", t("Endungen"), fmt(stats.extensions)],
    ]) {
      const item = make("div");
      const symbol = make("i");
      symbol.innerHTML = icon(key);
      item.append(
        symbol,
        make("span", null, title),
        make("strong", null, value),
      );
      box.append(item);
    }
  }

  function showTypes() {
    for (const button of metrics)
      button.setAttribute("aria-pressed", button.dataset.metric === metric);
    const total = stats[metric];
    const sorted = [...stats.types].sort(
      (a, b) => b[metric] - a[metric] || b.count - a.count,
    );
    const groups = sorted.length <= 6 ? sorted : sorted.slice(0, 5);
    if (sorted.length > 6) {
      const rest = sorted.slice(5);
      groups.push({
        name: t("Weitere") + " (" + fmt(rest.length) + ")",
        [metric]: rest.reduce((n, entry) => n + entry[metric], 0),
      });
    }
    const ring = $("#ring"),
      legend = $("#legend");
    ring.replaceChildren();
    legend.replaceChildren();
    const center = make("div");
    center.append(
      make("strong", null, metric === "count" ? fmt(total) : size(total)),
      make("span", null, metric === "count" ? t("Dateien") : t("Datenvolumen")),
    );
    ring.append(center);
    let offset = 0;
    const stops = [];
    for (const [index, entry] of groups.entries()) {
      const amount = entry[metric],
        angle = total ? (360 * amount) / total : 0;
      const gap = amount === total ? 0 : Math.min(1.2, angle / 8);
      if (angle) {
        stops.push(
          color(index) + " " + offset + "deg " + (offset + angle - gap) + "deg",
          "var(--card) " +
            (offset + angle - gap) +
            "deg " +
            (offset + angle) +
            "deg",
        );
        offset += angle;
      }
      const line = make("div", "legend-row");
      const dot = make("span", "color-key");
      dot.style.backgroundColor = color(index);
      const label = make("span", "type-name", typeName(entry.name));
      label.title = label.textContent;
      line.append(
        dot,
        label,
        make("strong", null, metric === "count" ? fmt(amount) : size(amount)),
        make("span", null, percent(amount, total)),
      );
      legend.append(line);
    }
    ring.style.background = stops.length
      ? "conic-gradient(" + stops.join(",") + ")"
      : "var(--border)";
    $("#allTypes").textContent =
      t("Alle Dateitypen anzeigen") + " (" + fmt(stats.types.length) + ")";
  }

  function showSizes() {
    const box = $("#sizeBars");
    box.replaceChildren();
    const max = Math.max(1, ...stats.sizes.map((group) => group.count));
    for (const group of stats.sizes) {
      const column = make("div", "size-column");
      const plot = make("div", "size-scale");
      const fill = make("div", "size-fill");
      fill.style.height = (100 * group.count) / max + "%";
      fill.style.setProperty("--amount", fill.style.height);
      fill.append(make("strong", null, fmt(group.count)));
      plot.append(fill);
      const name = make("span", null, group.name.replace("–<", "–\n<"));
      column.title =
        group.name +
        " · " +
        percent(group.count, stats.count) +
        " · " +
        size(group.bytes);
      column.append(plot, name);
      box.append(column);
    }
  }

  function fileCount(n) {
    return fmt(n) + " " + t(n === 1 ? "Datei" : "Dateien");
  }

  function showDepths() {
    const box = $("#depthBars");
    box.replaceChildren();
    for (const { name, count, bytes } of stats.depths) {
      const line = make("div", "depth-line");
      const label = name
        ? t("Ebene ") + name + (name === 5 ? "+" : "")
        : t("Hauptordner");
      line.append(
        make("span", null, label),
        bar(count / stats.count, "var(--series-2)"),
        make("strong", null, fmt(count)),
        make("small", null, percent(count, stats.count)),
      );
      line.title = label + " · " + fileCount(count) + " · " + size(bytes);
      box.append(line);
    }
  }

  function showConcentration() {
    const box = $("#concentrationBars");
    box.replaceChildren();
    if (!stats.bytes) {
      box.append(make("p", null, t("Kein Datenvolumen")));
      return;
    }
    for (const { name, count, bytes } of stats.concentration) {
      const line = make("div", "concentration-line");
      const label =
        name === 100 ? t("Alle Dateien") : "Top " + percent(name, 100);
      line.append(
        make("strong", null, label),
        make("small", null, fileCount(count)),
        make("span", null, size(bytes)),
        make("b", null, percent(bytes, stats.bytes)),
        bar(bytes / stats.bytes, "var(--series-3)"),
      );
      box.append(line);
    }
  }

  function showFolders() {
    const box = $("#folderBars");
    box.replaceChildren();
    const groups = stats.topFolders.slice(0, 7);
    if (stats.topFolders.length > 7) {
      const rest = stats.topFolders.slice(7);
      groups.push({
        name: t("Weitere") + " (" + fmt(rest.length) + ")",
        count: rest.reduce((n, item) => n + item.count, 0),
        bytes: rest.reduce((n, item) => n + item.bytes, 0),
      });
    }
    for (const item of groups) {
      const line = make("div", "folder-line");
      const name = make(
        "strong",
        null,
        item.name || t("Direkt im Hauptordner"),
      );
      name.title = name.textContent;
      const heading = make("div");
      heading.append(
        name,
        make("span", null, fileCount(item.count)),
        make("b", null, size(item.bytes)),
      );
      const plot = make("div");
      plot.append(
        bar(item.bytes / (stats.bytes || 1), "var(--series-1)"),
        make("span", null, percent(item.bytes, stats.bytes)),
      );
      line.append(heading, plot);
      box.append(line);
    }
  }

  function showLargest() {
    const list = $("#bigFiles");
    list.replaceChildren();
    for (const [index, file] of stats.largest.entries()) {
      const item = make("div", "big-item");
      const cut = file.path.lastIndexOf("/");
      const text = make("div");
      const name = make("strong", null, file.path.slice(cut + 1));
      const info = make(
        "small",
        null,
        (side === "both" ? sideName(file.side) + " · " : "") +
          (cut === -1 ? t("Direkt im Hauptordner") : file.path.slice(0, cut)),
      );
      item.title = file.path + " · " + fmt(file.bytes) + t(" Bytes");
      text.append(name, info);
      item.append(
        make("span", "rank", fmt(index + 1)),
        text,
        make("b", null, size(file.bytes)),
      );
      list.append(item);
    }
  }

  function frequency() {
    const term = $("#findType").value.normalize("NFC").toLowerCase();
    const visible = stats.types.filter((item) =>
      typeName(item.name).toLowerCase().includes(term),
    );
    visible.sort(
      (a, b) =>
        direction *
          (order === "name"
            ? typeName(a.name).localeCompare(typeName(b.name), locale())
            : a[order] - b[order]) || a.name.localeCompare(b.name, locale()),
    );
    for (const button of panel.querySelectorAll("[data-sort]")) {
      button.dataset.arrow =
        order !== button.dataset.sort ? "" : direction === 1 ? "↑" : "↓";
      button.setAttribute("aria-pressed", order === button.dataset.sort);
    }
    const box = $("#frequency");
    box.replaceChildren();
    const start = pageIndex * pageSize;
    for (const item of visible.slice(start, start + pageSize)) {
      const line = make("div", "frequency-line");
      const label = make("strong", null, typeName(item.name));
      label.title = label.textContent;
      const share = make("div", "type-share");
      share.append(
        bar(item.count / stats.count, "var(--series-0)"),
        make("span", null, percent(item.count, stats.count)),
      );
      line.append(
        label,
        make("span", null, fmt(item.count)),
        share,
        make("span", null, size(item.bytes)),
      );
      box.append(line);
    }
    $("#typeCount").textContent = visible.length
      ? fmt(start + 1) +
        "–" +
        fmt(Math.min(start + pageSize, visible.length)) +
        t(" von ") +
        fmt(visible.length)
      : t("Keine Treffer");
    $("#prevTypes").disabled = !pageIndex;
    $("#nextTypes").disabled = start + pageSize >= visible.length;
  }

  function heading() {
    for (const button of sideButtons) {
      button.hidden = standalone && button.dataset.side === "both";
      button.setAttribute("aria-pressed", side === button.dataset.side);
    }
    $("#refreshDash").hidden = !standalone;
    $("#scopeLabel").hidden = standalone || selectedRows.length === rows.length;
    const path = $("#dashPath");
    path.replaceChildren();
    if (side === "both")
      path.append(
        make(
          "span",
          null,
          t("Beide Dateikopien zählen, gemeinsame Ordnerpfade nur einmal."),
        ),
      );
    else
      path.append(
        make("span", null, side === "source" ? src.value : dst.value),
      );
    if (!standalone && $("#dashScope").checked)
      path.append(make("span", null, t("Nur Filtertreffer")));
  }

  function render() {
    heading();
    stats = analyzeFiles(
      standalone ? inventory : $("#dashScope").checked ? selectedRows : rows,
      side,
    );
    $("#dashContent").hidden = false;
    $("#dashEmpty").hidden = !!stats.count;
    $(".dash-grid").hidden = !stats.count;
    showMetrics();
    if (!stats.count) return;
    pageIndex = 0;
    showTypes();
    showSizes();
    showFolders();
    showLargest();
    showDepths();
    showConcentration();
    frequency();
  }

  async function scan() {
    const input = side === "source" ? src : dst;
    heading();
    $("#dashContent").hidden = true;
    $("#dashError").hidden = true;
    inventory = null;
    stats = null;
    const loading = $(".dash-loading");
    loading.hidden = false;
    const progress = loading.querySelector("progress");
    const phase = loading.querySelector("p");
    phase.textContent = "";
    progress.removeAttribute("value");
    const abort = new AbortController();
    controller = abort;
    sideButtons.forEach((b) => (b.disabled = true));
    $("#refreshDash").disabled = true;
    $("#language").disabled = true;
    try {
      const data = {
        side,
        [input.id]: input.value,
        exclude: rules(),
        ignored: ignored(),
      };
      const result = await readStream("analyze", data, progress, phase);
      if (abort.signal.aborted) return;
      inventory = result;
      render();
    } catch (error) {
      if (!abort.signal.aborted) {
        $("#dashError").hidden = false;
        $("#dashError").textContent = error.message;
      }
    } finally {
      if (controller === abort) controller = null;
      loading.hidden = true;
      sideButtons.forEach((b) => (b.disabled = false));
      $("#refreshDash").disabled = false;
      $("#language").disabled = false;
    }
  }

  function openDashboard(button, which) {
    if (controller || copying) return;
    if (which && !(which === "source" ? src : dst).reportValidity()) return;
    opener = button;
    selectedRows = filtered;
    oldScroll = window.scrollY;
    standalone = !!which;
    side = which || "both";
    metric = "count";
    order = "count";
    direction = -1;
    $("#findType").value = "";
    $("#dashScope").checked = false;
    $("#dashError").hidden = true;
    $("#compare").classList.add("analyzing");
    panel.hidden = false;
    $("#analyticsTitle").focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (standalone) scan();
    else render();
  }

  $("#exitDash").onclick = () => {
    if (standalone && controller) controller.abort();
    panel.hidden = true;
    inventory = null;
    stats = null;
    selectedRows = null;
    $("#compare").classList.remove("analyzing");
    opener.focus({ preventScroll: true });
    window.scrollTo(0, oldScroll);
  };
  $("#openDash").onclick = (e) => openDashboard(e.currentTarget);
  document
    .querySelectorAll("[data-analyze]")
    .forEach((b) => (b.onclick = () => openDashboard(b, b.dataset.analyze)));
  $("#refreshDash").onclick = scan;
  for (const button of sideButtons)
    button.onclick = () => {
      const next = button.dataset.side;
      if (side === next) return;
      side = next;
      $("#findType").value = "";
      if (standalone) scan();
      else render();
    };
  for (const button of metrics)
    button.onclick = () => {
      metric = button.dataset.metric;
      showTypes();
    };
  $("#allTypes").onclick = () => $("#typeDetails").focus();
  $("#dashScope").onchange = render;
  $("#findType").oninput = () => {
    pageIndex = 0;
    frequency();
  };
  $("#prevTypes").onclick = () => {
    pageIndex--;
    frequency();
  };
  $("#nextTypes").onclick = () => {
    pageIndex++;
    frequency();
  };
  for (const button of panel.querySelectorAll("[data-sort]"))
    button.onclick = () => {
      const next = button.dataset.sort;
      direction = order === next ? -direction : next === "name" ? 1 : -1;
      order = next;
      pageIndex = 0;
      frequency();
    };
  $("#language").addEventListener("change", () => {
    if (!panel.hidden && stats) render();
  });
})();
