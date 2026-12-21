export function shouldForceLocalApply(payload: Record<string, string>) {
  return payload.forceApply === "1";
}

export function withLocalApply(payload: Record<string, string>) {
  return { ...payload, forceApply: "1" };
}

export function seenUpdatedAtForSync(payload: Record<string, string>) {
  if (shouldForceLocalApply(payload)) {
    return null;
  }
  return payload.seenUpdatedAt || null;
}
