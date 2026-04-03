import { AppEvent, EventType } from "./index";
/**
 * Subscription filter for a webview.
 * If eventTypes is empty, webview receives no events.
 * If controlIds is empty or undefined, all events of matching types are forwarded.
 */
export interface WebviewSubscription {
    webviewId: string;
    eventTypes: Set<EventType>;
    controlIds: Set<string>;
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
export declare class SubscriptionManager {
    private subscriptions;
    /**
     * Register/update a webview's subscription.
     *
     * @param webviewId Unique identifier for the webview
     * @param eventTypes Set of event types to subscribe to
     * @param controlIds Optional set of control IDs to filter by (empty = all controls)
     */
    subscribe(webviewId: string, eventTypes: Set<EventType> | EventType[], controlIds?: Set<string> | string[]): void;
    /**
     * Unsubscribe a webview from all events.
     *
     * @param webviewId Unique identifier for the webview
     */
    unsubscribe(webviewId: string): void;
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
    getSubscribedWebviews(event: AppEvent): string[];
    /**
     * Check if a specific webview should receive an event.
     *
     * @param webviewId The webview to check
     * @param event The event to check
     * @returns true if webview should receive this event
     */
    shouldForwardEvent(webviewId: string, event: AppEvent): boolean;
    /**
     * Get all active subscriptions (for debugging/monitoring).
     *
     * @returns Array of all registered subscriptions
     */
    getSubscriptions(): WebviewSubscription[];
    /**
     * Clear all subscriptions.
     */
    clear(): void;
    /**
     * Extract action/control key from event payload if present.
     *
     * @param event The event to inspect
     * @returns action or control key if found, null otherwise
     */
    private extractControlId;
    private log;
}
