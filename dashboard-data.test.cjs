const test = require("node:test");
const assert = require("node:assert/strict");
const { analyzeFiles } = require("./dashboard-data.js");

const rows = [
  ["docs/sub/A.PDF", "same", 7, 7],
  ["docs/B.pdf", "different", 3, 5],
  [".gitignore", "missing", 0, null],
  ["pictures/sub/C.tar.GZ", "extra", null, 30],
  ["name.", "unchecked", 1, 2],
];

test("both counts every copy but shares folder paths and extensions", () => {
  const result = analyzeFiles(rows, "both");
  assert.equal(result.count, 8);
  assert.equal(result.bytes, 55);
  assert.equal(result.folders, 4);
  assert.equal(result.treeDepth, 2);
  assert.equal(result.extensions, 2);
  assert.deepEqual(result.types, [
    { name: ".gz", count: 1, bytes: 30 },
    { name: ".pdf", count: 4, bytes: 22 },
    { name: "", count: 3, bytes: 3 },
  ]);
  assert.deepEqual(result.topFolders, [
    { name: "pictures", count: 1, bytes: 30 },
    { name: "docs", count: 4, bytes: 22 },
    { name: "", count: 3, bytes: 3 },
  ]);
  assert.deepEqual(result.largest[0], {
    path: "pictures/sub/C.tar.GZ",
    bytes: 30,
    side: "destination",
    kind: "extra",
  });
});

test("one side omits absent paths but keeps zero-byte files", () => {
  const source = analyzeFiles(rows, "source");
  const destination = analyzeFiles(rows, "destination");
  assert.equal(source.folders, 2);
  assert.equal(source.bytes, 11);
  assert.equal(destination.bytes, 44);
  assert.equal(source.sizes[0].count, 1);
  assert.equal(destination.sizes[0].count, 0);
  for (const [data, side] of [
    [source, "source"],
    [destination, "destination"],
  ]) {
    assert.equal(data.count, 4);
    assert.ok(data.largest.every((file) => file.side === side));
  }
});

test("size bands include their lower bound and stay present without hits", () => {
  const values = [0, 1, 1024, 2 ** 20, 10 * 2 ** 20, 100 * 2 ** 20, 2 ** 30];
  const files = values.map((value) => [String(value), "missing", value, null]);
  const data = analyzeFiles(files, "source");
  assert.deepEqual(
    data.sizes.map((s) => s.bytes),
    values,
  );
  assert.ok(data.sizes.every((s) => s.count === 1));
  const empty = analyzeFiles(files, "destination");
  assert.equal(empty.treeDepth, 0);
  assert.equal(empty.extensions, 0);
  assert.deepEqual(empty.types, []);
  assert.deepEqual(
    empty.sizes.map((s) => s.name),
    data.sizes.map((s) => s.name),
  );
  assert.ok(empty.sizes.every((s) => s.count === 0 && s.bytes === 0));
});

test("largest keeps ten copies with stable ties", () => {
  const files = Array.from({ length: 20 }, (_, i) => [String(i), "same", i, i]);
  const { largest } = analyzeFiles(files, "both");
  assert.deepEqual(
    largest.map((f) => f.bytes),
    [19, 19, 18, 18, 17, 17, 16, 16, 15, 15],
  );
  assert.equal(largest[0].side, "source");
  assert.equal(largest[1].side, "destination");
});

test("depths count copies from the root and group depths five and above", () => {
  const files = [
    ["root", "missing", 0, null],
    ["a/b/c/d/file", "same", 7, 7],
    ["a/b/c/d/e/file", "different", 1, 2],
    ["a/b/c/d/e/f/file", "extra", null, 4],
  ];
  const data = analyzeFiles(files, "both");
  assert.equal(data.treeDepth, 6);
  assert.deepEqual(data.depths, [
    { name: 0, count: 1, bytes: 0 },
    { name: 1, count: 0, bytes: 0 },
    { name: 2, count: 0, bytes: 0 },
    { name: 3, count: 0, bytes: 0 },
    { name: 4, count: 2, bytes: 14 },
    { name: 5, count: 3, bytes: 7 },
  ]);
});

test("concentration accumulates the largest copies, rounding counts up", () => {
  const files = Array.from({ length: 11 }, (_, i) => [
    String(i),
    "missing",
    i,
    null,
  ]);
  assert.deepEqual(analyzeFiles(files, "source").concentration, [
    { name: 1, count: 1, bytes: 10 },
    { name: 10, count: 2, bytes: 19 },
    { name: 20, count: 3, bytes: 27 },
    { name: 50, count: 6, bytes: 45 },
    { name: 100, count: 11, bytes: 55 },
  ]);
  assert.deepEqual(analyzeFiles(rows, "both").concentration[3], {
    name: 50,
    count: 4,
    bytes: 49,
  });
});

test("empty data retains all depth and concentration groups", () => {
  const empty = analyzeFiles([], "both");
  const zero = (name) => ({ name, count: 0, bytes: 0 });
  assert.deepEqual(empty.depths, [0, 1, 2, 3, 4, 5].map(zero));
  assert.deepEqual(empty.concentration, [1, 10, 20, 50, 100].map(zero));
});
