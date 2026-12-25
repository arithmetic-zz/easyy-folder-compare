// Run user patterns off the UI thread so slow expressions can be cancelled.
self.onmessage = ({ data: { mode, term, paths } }) => {
  let pattern;
  try {
    if (mode === "glob") {
      const escaped = term.replace(/[.+^$(){}|[\]\\]/g, "\\$&");
      pattern = new RegExp(
        "^" + escaped.replace(/\*+/g, ".*").replace(/\?/g, ".") + "$",
        "isu",
      );
    } else {
      pattern = new RegExp(term, "iu");
    }
  } catch {
    self.postMessage({ error: "invalid" });
    return;
  }
  const matches = [];
  paths.forEach((path, i) => {
    const candidate =
      mode === "glob" && !term.includes("/")
        ? path.slice(path.lastIndexOf("/") + 1)
        : path;
    if (pattern.test(candidate.normalize("NFC"))) matches.push(i);
  });
  self.postMessage({ matches });
};
