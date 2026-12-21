import { describe, expect, it } from "vitest";
import { deliverNotice, deliveryChannelStatus } from "./delivery";

describe("notification delivery adapters", () => {
  it("keeps email, SMS, and push unconfigured", () => {
    expect(deliveryChannelStatus("EMAIL")).toBe("UNCONFIGURED");
    expect(deliveryChannelStatus("SMS")).toBe("UNCONFIGURED");
    expect(deliveryChannelStatus("PUSH")).toBe("UNCONFIGURED");
    expect(deliverNotice("EMAIL").accepted).toBe(false);
    expect(deliverNotice("SMS").message).toContain("No message was sent");
    expect(deliverNotice("PUSH").status).toBe("UNCONFIGURED");
  });

  it("does not treat the in-app channel as an external send", () => {
    const result = deliverNotice("IN_APP");
    expect(result.status).toBe("ACTIVE");
    expect(result.accepted).toBe(false);
  });
});
