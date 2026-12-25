// Each row holds [relative path, comparison status, source bytes, destination bytes, ...].
// A null size means absent. Unchecked files still contribute their recorded sizes.
function analyzeFiles(rows, side) {
  const types = new Map();
  const topFolders = new Map();
  const folders = new Set();
  const largest = [];
  const copySizes = [];
  const depths = [0, 1, 2, 3, 4, 5].map((name) => ({
    name,
    count: 0,
    bytes: 0,
  }));
  const limits = [
    1,
    1024,
    1024 ** 2,
    10 * 1024 ** 2,
    100 * 1024 ** 2,
    1024 ** 3,
    Infinity,
  ];
  const sizes = [
    "0 B",
    "1–1023 B",
    "1 KiB–<1 MiB",
    "1–<10 MiB",
    "10–<100 MiB",
    "100 MiB–<1 GiB",
    "≥1 GiB",
  ].map((name) => ({ name, count: 0, bytes: 0 }));
  let count = 0;
  let bytes = 0;
  let treeDepth = 0;

  function group(groups, name) {
    if (!groups.has(name)) groups.set(name, { name, count: 0, bytes: 0 });
    return groups.get(name);
  }

  function addCopy(path, kind, copySide, size, type, folder, depth) {
    count++;
    bytes += size;
    copySizes.push(size);
    const bucket = sizes[limits.findIndex((limit) => size < limit)];
    for (const entry of [type, folder, bucket, depths[Math.min(depth, 5)]]) {
      entry.count++;
      entry.bytes += size;
    }

    // Keep only ten candidates, retaining input order for equal sizes.
    if (largest.length === 10 && size <= largest[9].bytes) return;
    let index = largest.length;
    while (index && largest[index - 1].bytes < size) index--;
    largest.splice(index, 0, { path, bytes: size, side: copySide, kind });
    if (largest.length > 10) largest.pop();
  }

  for (const [path, kind, source, destination] of rows) {
    const left = side !== "destination" && source != null;
    const right = side !== "source" && destination != null;
    if (!left && !right) continue;

    // Folder identity is the relative path, shared across both sides.
    let depth = 0;
    for (let i = path.indexOf("/"); i >= 0; i = path.indexOf("/", i + 1)) {
      folders.add(path.slice(0, i));
      depth++;
    }
    treeDepth = Math.max(treeDepth, depth);
    const folder = group(
      topFolders,
      depth ? path.slice(0, path.indexOf("/")) : "",
    );
    const filename = path.slice(path.lastIndexOf("/") + 1);
    const dot = filename.lastIndexOf(".");
    const extension =
      dot <= 0 || dot === filename.length - 1
        ? ""
        : filename.slice(dot).normalize("NFC").toLowerCase();
    const type = group(types, extension);
    if (left) addCopy(path, kind, "source", source, type, folder, depth);
    if (right)
      addCopy(path, kind, "destination", destination, type, folder, depth);
  }

  copySizes.sort((a, b) => b - a);
  let included = 0;
  let cumulativeBytes = 0;
  const concentration = [1, 10, 20, 50, 100].map((name) => {
    const limit = Math.ceil((count * name) / 100);
    while (included < limit) cumulativeBytes += copySizes[included++];
    return { name, count: included, bytes: cumulativeBytes };
  });

  const byBytes = (a, b) => b.bytes - a.bytes;
  return {
    count,
    bytes,
    folders: folders.size,
    types: [...types.values()].sort(byBytes),
    topFolders: [...topFolders.values()].sort(byBytes),
    largest,
    sizes,
    depths,
    concentration,
    treeDepth,
    extensions: types.size - Number(types.has("")),
  };
}

if (typeof module !== "undefined") module.exports = { analyzeFiles };
