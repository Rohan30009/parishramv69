"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const root = path.resolve(__dirname, "..");
const manifest = require("../migration/ACADEMIC_FILE_HASHES.json");
test("baseline academic file bytes remain unchanged", () => {
  assert.equal(manifest.hash_algorithm, "SHA-256");
  for (const [relative, expected] of Object.entries(manifest.files)) {
    const absolute = path.resolve(root, relative);
    assert.ok(absolute.startsWith(root + path.sep), "unsafe manifest path");
    assert.ok(fs.existsSync(absolute), `missing academic file: ${relative}`);
    const actual = crypto.createHash("sha256").update(fs.readFileSync(absolute)).digest("hex");
    assert.equal(actual, expected, `academic file changed: ${relative}`);
  }
});
