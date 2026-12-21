import AsyncStorage from "@react-native-async-storage/async-storage";
import { withLocalApply } from "./offline-conflict";
import { offlineStorageKey } from "./offline-owner";

export type OfflineKind =
  | "farmer_note"
  | "field_visit"
  | "farm"
  | "crop_cycle"
  | "observation"
  | "farmer_registration"
  | "loan_application";

export type OfflineCapture = {
  id: string;
  kind: OfflineKind;
  payload: Record<string, string>;
  createdAt: string;
  status: "queued" | "failed" | "conflict";
  lastError?: string;
  attempts: number;
};

const LEGACY_STORAGE_KEY = "agricredit.offline.captures";
const memoryQueue: OfflineCapture[] = [];
let activeOwnerId: string | null = null;

function storageKey(ownerId: string | null) {
  return offlineStorageKey(ownerId);
}

async function persist(queue: OfflineCapture[]) {
  memoryQueue.length = 0;
  memoryQueue.push(...queue);
  await AsyncStorage.setItem(storageKey(activeOwnerId), JSON.stringify(queue));
}

function normalise(item: OfflineCapture): OfflineCapture {
  return {
    ...item,
    status: item.status ?? "queued",
    attempts: item.attempts ?? 0,
  };
}

export async function bindOfflineQueueOwner(ownerId: string | null) {
  activeOwnerId = ownerId;
  memoryQueue.length = 0;

  if (!ownerId) {
    return listOfflineCaptures();
  }

  const owned = await AsyncStorage.getItem(storageKey(ownerId));
  if (owned) {
    memoryQueue.push(...(JSON.parse(owned) as OfflineCapture[]).map(normalise));
    return listOfflineCaptures();
  }

  const legacy = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
  if (legacy) {
    const migrated = (JSON.parse(legacy) as OfflineCapture[]).map(normalise);
    await persist(migrated);
    await AsyncStorage.removeItem(LEGACY_STORAGE_KEY);
  }

  return listOfflineCaptures();
}

export async function loadOfflineCaptures() {
  if (!activeOwnerId) {
    memoryQueue.length = 0;
    return listOfflineCaptures();
  }

  const stored = await AsyncStorage.getItem(storageKey(activeOwnerId));
  const parsed = stored ? (JSON.parse(stored) as OfflineCapture[]) : [];
  memoryQueue.length = 0;
  memoryQueue.push(...parsed.map(normalise));
  return listOfflineCaptures();
}

export async function enqueueOfflineCapture(
  item: Omit<OfflineCapture, "status" | "attempts">,
) {
  if (!activeOwnerId) {
    throw new Error("Sign in before saving an offline record.");
  }
  await loadOfflineCaptures();
  if (memoryQueue.some((existing) => existing.id === item.id)) {
    return memoryQueue.length;
  }
  const queue = [
    ...memoryQueue,
    { ...item, status: "queued" as const, attempts: 0 },
  ];
  await persist(queue);
  return queue.length;
}

export function listOfflineCaptures() {
  return [...memoryQueue];
}

export async function markOfflineCaptureFailed(id: string, lastError: string) {
  const queue = memoryQueue.map((item) =>
    item.id === id
      ? { ...item, status: "failed" as const, lastError, attempts: item.attempts + 1 }
      : item,
  );
  await persist(queue);
}

export async function markOfflineCaptureConflict(id: string, lastError: string) {
  const queue = memoryQueue.map((item) =>
    item.id === id
      ? { ...item, status: "conflict" as const, lastError, attempts: item.attempts + 1 }
      : item,
  );
  await persist(queue);
}

export async function removeAcceptedCapture(id: string) {
  await persist(memoryQueue.filter((item) => item.id !== id));
}

export async function retryFailedCaptures() {
  const queue = memoryQueue.map((item) =>
    item.status === "failed" ? { ...item, status: "queued" as const } : item,
  );
  await persist(queue);
}

export async function keepServerConflict(id: string) {
  await persist(memoryQueue.filter((item) => item.id !== id));
}

export async function applyLocalConflict(id: string) {
  const queue = memoryQueue.map((item) =>
    item.id === id
      ? {
          ...item,
          status: "queued" as const,
          payload: withLocalApply(item.payload),
          lastError: undefined,
        }
      : item,
  );
  await persist(queue);
}

export async function syncOfflineCaptures(
  upload: (item: OfflineCapture) => Promise<"accepted" | "conflict">,
) {
  await loadOfflineCaptures();
  const pending = listOfflineCaptures().filter((item) => item.status !== "conflict");
  let accepted = 0;
  let conflicts = 0;

  for (const item of pending) {
    try {
      const result = await upload(item);
      if (result === "conflict") {
        await markOfflineCaptureConflict(
          item.id,
          "The server record is newer. The local copy was not applied.",
        );
        conflicts += 1;
        continue;
      }
      await removeAcceptedCapture(item.id);
      accepted += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed";
      await markOfflineCaptureFailed(item.id, message);
    }
  }

  return {
    accepted,
    conflicts,
    remaining: listOfflineCaptures().length,
    failed: listOfflineCaptures().filter((item) => item.status === "failed").length,
  };
}
