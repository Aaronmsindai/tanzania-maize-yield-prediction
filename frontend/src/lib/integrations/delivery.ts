export type DeliveryChannel = "IN_APP" | "EMAIL" | "SMS" | "PUSH";

export type DeliveryResult = {
  channel: DeliveryChannel;
  status: "ACTIVE" | "UNCONFIGURED";
  accepted: false;
  message: string;
};

const CHANNEL_STATUS: Record<DeliveryChannel, "ACTIVE" | "UNCONFIGURED"> = {
  IN_APP: "ACTIVE",
  EMAIL: "UNCONFIGURED",
  SMS: "UNCONFIGURED",
  PUSH: "UNCONFIGURED",
};

export function deliveryChannelStatus(channel: DeliveryChannel) {
  return CHANNEL_STATUS[channel];
}

export function deliverNotice(channel: DeliveryChannel): DeliveryResult {
  const status = deliveryChannelStatus(channel);

  if (channel === "IN_APP") {
    return {
      channel,
      status,
      accepted: false,
      message: "In-app notices are stored by the database. This adapter does not send an external message.",
    };
  }

  return {
    channel,
    status: "UNCONFIGURED",
    accepted: false,
    message: `${channel} delivery is unconfigured. No message was sent.`,
  };
}
