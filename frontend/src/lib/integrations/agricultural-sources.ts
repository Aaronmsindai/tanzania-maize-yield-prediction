export type AgriculturalSourceStatus = "UNCONFIGURED" | "ACTIVE" | "DISABLED";

export type AgriculturalObservationResult = {
  sourceId: string;
  status: AgriculturalSourceStatus;
  recorded: false;
  message: string;
};

export function recordAgriculturalObservation(
  sourceId: string,
  status: AgriculturalSourceStatus = "UNCONFIGURED",
): AgriculturalObservationResult {
  if (status !== "ACTIVE") {
    return {
      sourceId,
      status,
      recorded: false,
      message: "This agricultural source is not active. No observation was recorded.",
    };
  }

  return {
    sourceId,
    status,
    recorded: false,
    message: "No verified observation feed is connected. No observation was recorded.",
  };
}
