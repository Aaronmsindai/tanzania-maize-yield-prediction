import AsyncStorage from "@react-native-async-storage/async-storage";

export type OfflineCapture = {
  id: string;
  kind: "farmer_note" | "field_visit";
  payload: Record<string, string>;
  createdAt: string;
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
  memoryQueue.push(...parsed);
  return listOfflineCaptures();
}

export async function enqueueOfflineCapture(item: OfflineCapture) {
  const queue = [...memoryQueue, item];
  await persist(queue);
  return queue.length;
}

export function listOfflineCaptures() {
  return [...memoryQueue];
}

export async function clearOfflineCaptures() {
  await persist([]);
}

export async function syncOfflineCaptures() {
  const pending = listOfflineCaptures();
  await clearOfflineCaptures();
  return pending;
}
