import assert from "node:assert/strict";
import test from "node:test";
import { offlineStorageKey } from "../src/lib/offline-owner.ts";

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
