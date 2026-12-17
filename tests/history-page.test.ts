import assert from "node:assert/strict";
import test from "node:test";
import { historyOffset, historyPageHref, parseHistoryPage } from "../src/lib/generations";

test("history pages ignore missing and invalid values", () => {
  assert.equal(parseHistoryPage(undefined), 1);
  assert.equal(parseHistoryPage("0"), 1);
  assert.equal(parseHistoryPage("-3"), 1);
  assert.equal(parseHistoryPage("two"), 1);
  assert.equal(parseHistoryPage(["4", "9"]), 4);
  assert.equal(parseHistoryPage("12"), 12);
});

test("history offsets stay inside the requested page", () => {
  assert.deepEqual(historyOffset(1, 8), { from: 0, to: 7 });
  assert.deepEqual(historyOffset(3, 8), { from: 16, to: 23 });
});

test("history links keep the other list on its page", () => {
  const current = { lyricsPage: "2", musicPage: "4", user_id: "someone-else" };
  assert.equal(historyPageHref(current, "lyrics", 3), "/history?lyricsPage=3&musicPage=4");
  assert.equal(historyPageHref(current, "music_prompt", 1), "/history?lyricsPage=2");
});
