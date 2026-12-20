export function offlineStorageKey(ownerId: string | null) {
  return ownerId
    ? `agricredit.offline.captures.${ownerId}`
    : "agricredit.offline.captures.signed-out";
}
