import { test } from "node:test";
import assert from "node:assert/strict";
import { releaseNoteImages, releaseNoteSchema } from "./release-note.routes";

test("a release note needs a date and at least one item", () => {
  assert.equal(releaseNoteSchema.safeParse({ date: "2026-12-02", items: [] }).success, false);
  assert.equal(releaseNoteSchema.safeParse({ date: "2 Dec", items: [{ kind: "new", title: "A", text: "B" }] }).success, false);
});

test("a release note trims its items and is published by default", () => {
  const note = releaseNoteSchema.parse({ date: "2026-12-02", items: [{ kind: "fixed", title: " Sheets ", text: " No flicker. " }] });
  assert.deepEqual(note, { date: "2026-12-02", version: null, items: [{ kind: "fixed", title: "Sheets", text: "No flicker." }], isPublished: true });
});

test("only new, improved and fixed are allowed", () => {
  assert.equal(releaseNoteSchema.safeParse({ date: "2026-12-02", items: [{ kind: "other", title: "A", text: "B" }] }).success, false);
});

test("the version and an item's text are optional", () => {
  const note = releaseNoteSchema.parse({ date: "2026-12-02", version: " 1.10.0 ", items: [{ kind: "new", title: "Scan a bill" }] });
  assert.equal(note.version, "1.10.0");
  assert.equal(note.items[0].text, "");
  assert.equal(releaseNoteSchema.parse({ date: "2026-12-02", version: "", items: [{ kind: "new", title: "A" }] }).version, null);
});

test("an item's picture must be one uploaded here", () => {
  const withImage = (imageUrl: string) =>
    releaseNoteSchema.safeParse({ date: "2026-12-02", items: [{ kind: "new", title: "A", imageUrl }] });
  assert.equal(withImage("/api/files/12").data?.items[0].imageUrl, "/api/files/12");
  assert.equal(withImage("https://example.com/a.png").success, false);
  assert.equal(withImage("blob:https://pocket.example/1").success, false);
});

test("a note's pictures are found among its items", () => {
  assert.deepEqual(releaseNoteImages([{ title: "A", imageUrl: "/api/files/1" }, { title: "B" }]), ["/api/files/1"]);
  assert.deepEqual(releaseNoteImages(undefined), []);
});
