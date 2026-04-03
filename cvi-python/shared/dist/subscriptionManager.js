"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SubscriptionManager = void 0;
const index_1 = require("./index");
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
class SubscriptionManager {
    constructor() {
        this.subscriptions = new Map();
    }
    /**
     * Register/update a webview's subscription.
     *
     * @param webviewId Unique identifier for the webview
     * @param eventTypes Set of event types to subscribe to
     * @param controlIds Optional set of control IDs to filter by (empty = all controls)
     */
    subscribe(webviewId, eventTypes, controlIds) {
        if (!webviewId || webviewId.trim().length === 0) {
            throw new Error("Invalid webviewId: must be a non-empty string");
        }
        // Convert arrays to Sets if needed
        const eventTypesSet = eventTypes instanceof Set ? eventTypes : new Set(eventTypes);
        const controlIdsSet = controlIds
            ? controlIds instanceof Set
                ? controlIds
                : new Set(controlIds)
            : new Set();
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
    unsubscribe(webviewId) {
        if (this.subscriptions.has(webviewId)) {
            this.subscriptions.delete(webviewId);
            this.log("subscription unregistered", webviewId, new Set(), new Set());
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
    getSubscribedWebviews(event) {
        const matchedWebviews = [];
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
    shouldForwardEvent(webviewId, event) {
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
    getSubscriptions() {
        return Array.from(this.subscriptions.values());
    }
    /**
     * Clear all subscriptions.
     */
    clear() {
        const count = this.subscriptions.size;
        this.subscriptions.clear();
        console.debug(`${index_1.LOG_PREFIX} subscriptionManager: cleared all subscriptions`, {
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
    extractControlId(event) {
        const payload = event.payload;
        if (event.type === "ui:click" && typeof payload.action === "string") {
            return payload.action;
        }
        // Other events might carry controlId directly
        if (typeof payload.controlId === "string") {
            return payload.controlId;
        }
        return null;
    }
    log(message, webviewId, eventTypes, controlIds) {
        console.debug(`${index_1.LOG_PREFIX} subscriptionManager: ${message}`, {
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
exports.SubscriptionManager = SubscriptionManager;
