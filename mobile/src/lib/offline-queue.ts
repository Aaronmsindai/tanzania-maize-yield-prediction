import AsyncStorage from "@react-native-async-storage/async-storage";

export type OfflineCapture = {
  id: string;
  kind: "farmer_note" | "field_visit";
  payload: Record<string, string>;
  createdAt: string;
  status: "queued" | "failed";
  lastError?: string;
};

const STORAGE_KEY = "agricredit.offline.captures";
const memoryQueue: OfflineCapture[] = [];

async function persist(queue: OfflineCapture[]) {
  memoryQueue.length = 0;
  memoryQueue.push(...queue);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
}

export async function loadOfflineCaptures() {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  const parsed = stored ? (JSON.parse(stored) as OfflineCapture[]) : [];
  memoryQueue.length = 0;
  memoryQueue.push(
    ...parsed.map((item) => ({
      ...item,
      status: item.status ?? "queued",
    })),
  );
  return listOfflineCaptures();
}

export async function enqueueOfflineCapture(
  item: Omit<OfflineCapture, "status">,
) {
  await loadOfflineCaptures();
  const queue = [...memoryQueue, { ...item, status: "queued" as const }];
  await persist(queue);
  return queue.length;
}

export function listOfflineCaptures() {
  return [...memoryQueue];
}

export async function markOfflineCaptureFailed(id: string, lastError: string) {
  const queue = memoryQueue.map((item) =>
    item.id === id ? { ...item, status: "failed" as const, lastError } : item,
  );
  await persist(queue);
}

export async function removeAcceptedCapture(id: string) {
  await persist(memoryQueue.filter((item) => item.id !== id));
}

export async function syncOfflineCaptures(
  upload: (item: OfflineCapture) => Promise<void>,
) {
  await loadOfflineCaptures();
  const pending = listOfflineCaptures();
  let accepted = 0;

  for (const item of pending) {
    try {
      await upload(item);
      await removeAcceptedCapture(item.id);
      accepted += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed";
      await markOfflineCaptureFailed(item.id, message);
    }
  }

  return {
    accepted,
    remaining: listOfflineCaptures().length,
  };
}
