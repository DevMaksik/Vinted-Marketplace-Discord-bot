import type {
  AdminAlertInput,
  ListingNotificationInput,
  NotificationProvider,
  TestNotificationInput
} from "../../domain/types/notifications.js";

export class NullNotificationProvider implements NotificationProvider {
  public readonly sentListings: ListingNotificationInput[] = [];
  public readonly adminAlerts: AdminAlertInput[] = [];
  public readonly testNotifications: TestNotificationInput[] = [];

  public async sendListingNotification(input: ListingNotificationInput): Promise<void> {
    this.sentListings.push(input);
  }

  public async sendAdminAlert(input: AdminAlertInput): Promise<void> {
    this.adminAlerts.push(input);
  }

  public async sendTestNotification(input: TestNotificationInput): Promise<void> {
    this.testNotifications.push(input);
  }
}
