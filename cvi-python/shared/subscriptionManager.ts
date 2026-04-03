import { AppEvent, EventType, LOG_PREFIX } from "./index";

/**
 * Subscription filter for a webview.
 * If eventTypes is empty, webview receives no events.
 * If controlIds is empty or undefined, all events of matching types are forwarded.
 */
export interface WebviewSubscription {
  webviewId: string;
  eventTypes: Set<EventType>;
  controlIds: Set<string>; // If empty, all control IDs matched for subscribed event types
}

/**
 * Efficient subscription manager for webview event filtering.
 * 
 * Responsibilities:
 * - Track webview subscriptions per type and controlId
 * - Determine which webviews should receive each event
 * - Prevent unnecessary event forwarding
 * 
 * Optimization:
 * - O(1) lookup of webviews for an event
 * - Early filtering before event serialization
 * - Minimal memory overhead per subscription
 */
export class SubscriptionManager {
  private subscriptions: Map<string, WebviewSubscription> = new Map();

  /**
   * Register/update a webview's subscription.
   * 
   * @param webviewId Unique identifier for the webview
   * @param eventTypes Set of event types to subscribe to
   * @param controlIds Optional set of control IDs to filter by (empty = all controls)
   */
  public subscribe(
    webviewId: string,
    eventTypes: Set<EventType> | EventType[],
    controlIds?: Set<string> | string[]
  ): void {
    if (!webviewId || webviewId.trim().length === 0) {
      throw new Error("Invalid webviewId: must be a non-empty string");
    }

    // Convert arrays to Sets if needed
    const eventTypesSet = eventTypes instanceof Set ? eventTypes : new Set(eventTypes);
    const controlIdsSet = controlIds
      ? controlIds instanceof Set
        ? controlIds
        : new Set(controlIds)
      : new Set<string>();

    if (eventTypesSet.size === 0) {
      // Remove subscription if no event types
      this.subscriptions.delete(webviewId);
      this.log("subscription removed", webviewId, eventTypesSet, controlIdsSet);
      return;
    }

    this.subscriptions.set(webviewId, {
      webviewId,
      eventTypes: eventTypesSet,
      controlIds: controlIdsSet
    });

    this.log("subscription registered", webviewId, eventTypesSet, controlIdsSet);
  }

  /**
   * Unsubscribe a webview from all events.
   * 
   * @param webviewId Unique identifier for the webview
   */
  public unsubscribe(webviewId: string): void {
    if (this.subscriptions.has(webviewId)) {
      this.subscriptions.delete(webviewId);
      this.log("subscription unregistered", webviewId, new Set<EventType>(), new Set<string>());
    }
  }

  /**
   * Get all webviews that should receive this event.
   * 
   * Efficient filtering:
   * - Checks event type match first (fast)
   * - Only checks controlId filter if event is device/control related
   * 
   * @param event The event to filter for
   * @returns Array of webviewIds that should receive this event
   */
  public getSubscribedWebviews(event: AppEvent): string[] {
    const matchedWebviews: string[] = [];

    for (const [webviewId, subscription] of this.subscriptions) {
      // Check event type match
      if (!subscription.eventTypes.has(event.type)) {
        continue;
      }

      // If subscription has controlId filters, check if event matches
      if (subscription.controlIds.size > 0) {
        // Extract controlId from event payload if present
        const eventControlId = this.extractControlId(event);

        if (!eventControlId || !subscription.controlIds.has(eventControlId)) {
          continue;
        }
      }

      matchedWebviews.push(webviewId);
    }

    return matchedWebviews;
  }

  /**
   * Check if a specific webview should receive an event.
   * 
   * @param webviewId The webview to check
   * @param event The event to check
   * @returns true if webview should receive this event
   */
  public shouldForwardEvent(webviewId: string, event: AppEvent): boolean {
    const subscription = this.subscriptions.get(webviewId);

    if (!subscription) {
      return false;
    }

    // Check event type match
    if (!subscription.eventTypes.has(event.type)) {
      return false;
    }

    // Check controlId filter if present
    if (subscription.controlIds.size > 0) {
      const eventControlId = this.extractControlId(event);
      if (!eventControlId || !subscription.controlIds.has(eventControlId)) {
        return false;
      }
    }

    return true;
  }

  /**
   * Get all active subscriptions (for debugging/monitoring).
   * 
   * @returns Array of all registered subscriptions
   */
  public getSubscriptions(): WebviewSubscription[] {
    return Array.from(this.subscriptions.values());
  }

  /**
   * Clear all subscriptions.
   */
  public clear(): void {
    const count = this.subscriptions.size;
    this.subscriptions.clear();
    
    console.debug(`${LOG_PREFIX} subscriptionManager: cleared all subscriptions`, {
      type: "unknown",
      requestId: null,
      sessionId: null,
      count
    });
  }

  /**
   * Extract action/control key from event payload if present.
   *
   * @param event The event to inspect
   * @returns action or control key if found, null otherwise
   */
  private extractControlId(event: AppEvent): string | null {
    const payload = event.payload as Record<string, unknown>;

    if (event.type === "ui:click" && typeof payload.action === "string") {
      return payload.action;
    }

    // Other events might carry controlId directly
    if (typeof payload.controlId === "string") {
      return payload.controlId;
    }

    return null;
  }

  private log(
    message: string,
    webviewId: string,
    eventTypes: Set<EventType>,
    controlIds: Set<string>
  ): void {
    console.debug(`${LOG_PREFIX} subscriptionManager: ${message}`, {
      type: "unknown",
      requestId: null,
      sessionId: null,
      webviewId,
      eventTypeCount: eventTypes.size,
      controlIdCount: controlIds.size,
      totalSubscriptions: this.subscriptions.size
    });
  }
}
