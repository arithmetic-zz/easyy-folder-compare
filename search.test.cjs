const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const worker = fs.readFileSync(__dirname + "/search.js", "utf8");

function run(mode, term) {
  const paths = ["A/1.PDF", "B/22.pdf", "B/22Xpdf", "notes", "A/Ma\u0308rz[1].jpg"];
  let result;
  const self = { postMessage: (data) => { result = JSON.parse(JSON.stringify(data)); } };
  vm.runInNewContext(worker, { self });
  self.onmessage({data:{mode, term, paths}});
  return result;
}

test("wildcards match names case-insensitively and escape literal punctuation", () => {
  assert.deepEqual(run("glob", "*.pdf").matches, [0, 1]);
  assert.deepEqual(run("glob", "?.pdf").matches, [0]);
  assert.deepEqual(run("glob", "B/*.pdf").matches, [1]);
  assert.deepEqual(run("glob", "März[1].*").matches, [4]);
});

test("regex uses the whole relative path", () => {
  assert.deepEqual(run("regex", "^A/.*\\.(pdf|jpg)$").matches, [0, 4]);
  assert.deepEqual(run("regex", "^notes$").matches, [3]);
});

test("invalid regex returns a validation error", () => {
  assert.deepEqual(run("regex", "["), {error:"invalid"});
});
