import assert from "node:assert/strict";
import { test } from "node:test";
import {
  encodeDownloadFilename,
  normalizeFilename,
} from "../src/shared/contracts/download-filename";
test("truncation preserves whole non-BMP characters and the intended extension", () => {
  const normalized = normalizeFilename("😀".repeat(200) + ".md");
  assert.equal(normalized, "😀".repeat(177) + ".md");
  assert.equal(decodeURIComponent(encodeDownloadFilename(normalized)), normalized);
  assert.equal(normalizeFilename("a".repeat(176) + "😀😀.md"), "a".repeat(176) + "😀.md");
});
test("download filenames escape the RFC 5987 reserved set and invalid UTF-16", () => {
  assert.equal(encodeDownloadFilename("a'()*!😀\ud800.md"), "a%27%28%29%2A%21%F0%9F%98%80_.md");
  assert.equal(normalizeFilename("../notes\r\n.md"), ".._notes__.md");
});
