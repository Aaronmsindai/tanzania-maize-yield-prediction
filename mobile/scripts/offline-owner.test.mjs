import assert from "node:assert/strict";
import test from "node:test";
import { offlineStorageKey } from "../src/lib/offline-owner.ts";
import {
  seenUpdatedAtForSync,
  withLocalApply,
} from "../src/lib/offline-conflict.ts";

test("offline queues are stored under the signed-in user", () => {
  assert.equal(
    offlineStorageKey("user-a"),
    "agricredit.offline.captures.user-a",
  );
  assert.notEqual(offlineStorageKey("user-a"), offlineStorageKey("user-b"));
  assert.equal(
    offlineStorageKey(null),
    "agricredit.offline.captures.signed-out",
  );
});

test("a conflicted local crop can be applied only after an explicit choice", () => {
  const payload = { seenUpdatedAt: "2026-12-20T10:00:00.000Z", crop: "Maize" };
  assert.equal(seenUpdatedAtForSync(payload), payload.seenUpdatedAt);
  assert.equal(seenUpdatedAtForSync(withLocalApply(payload)), null);
});
