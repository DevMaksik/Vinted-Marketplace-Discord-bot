import type { ListingFilter, StoredListing } from "@prisma/client";

export type ListingNotificationInput = {
  listing: StoredListing;
  filter: ListingFilter;
  priceDropped: boolean;
  cheapDeal?:
    | {
        medianPriceCents: number;
        ratio: number;
      }
    | undefined;
};

export type AdminAlertInput = {
  title: string;
  message: string;
  severity: "info" | "warning" | "error";
};

export type TestNotificationInput = {
  channelId?: string;
  message: string;
};

export interface NotificationProvider {
  sendListingNotification(input: ListingNotificationInput): Promise<void>;
  sendAdminAlert(input: AdminAlertInput): Promise<void>;
  sendTestNotification(input: TestNotificationInput): Promise<void>;
}
