"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EventTimelineCollector = void 0;
exports.getDefaultTimelineCollector = getDefaultTimelineCollector;
exports.createTimelineCollector = createTimelineCollector;
/**
 * Event Timeline Collector
 *
 * Subscribes to all events on the event bus and collects them
 * for debugging and visualization purposes.
 *
 * Responsibilities:
 * - Subscribe to all event types
 * - Track events with timestamps
 * - Group events by requestId
 * - Calculate latencies between events
 * - Maintain history with configurable limit
 * - Provide query interface for timeline data
 */
class EventTimelineCollector {
    constructor(maxEntries = 1000) {
        this.entries = [];
        this.requestTimelines = new Map();
        this.nextEventId = 0;
        this.eventBusSubscriptions = [];
        this.maxEntries = maxEntries;
    }
    /**
     * Start collecting events from an event bus
     * @param eventBus The event bus to subscribe to
     */
    startCollecting(eventBus) {
        // Subscribe to all events using subscribeAll
        const unsubscribe = eventBus.subscribeAll((event) => {
            this.recordEvent(event);
        });
        this.eventBusSubscriptions.push(unsubscribe);
    }
    /**
     * Stop collecting events
     */
    stopCollecting() {
        for (const unsubscribe of this.eventBusSubscriptions) {
            unsubscribe();
        }
        this.eventBusSubscriptions = [];
    }
    /**
     * Record a single event
     */
    recordEvent(event) {
        // Calculate latency from previous event with same requestId
        let latencyFromPrevious = null;
        if (event.requestId) {
            const timeline = this.requestTimelines.get(event.requestId);
            if (timeline && timeline.events.length > 0) {
                const lastEvent = timeline.events[timeline.events.length - 1];
                latencyFromPrevious = Date.now() - lastEvent.timestamp;
            }
        }
        const entry = {
            id: `${this.nextEventId++}`,
            timestamp: Date.now(),
            event,
            latencyFromPrevious
        };
        // Add to global entries
        this.entries.push(entry);
        // Maintain size limit
        if (this.entries.length > this.maxEntries) {
            const removed = this.entries.shift();
            if (removed?.event.requestId) {
                // Clean up empty timelines
                const timeline = this.requestTimelines.get(removed.event.requestId);
                if (timeline && timeline.events.length === 0) {
                    this.requestTimelines.delete(removed.event.requestId);
                }
            }
        }
        // Update request timeline
        if (event.requestId) {
            this.updateRequestTimeline(event.requestId, event, entry);
        }
    }
    /**
     * Update or create request timeline for an event
     */
    updateRequestTimeline(requestId, event, entry) {
        let timeline = this.requestTimelines.get(requestId);
        if (!timeline) {
            timeline = {
                requestId,
                startTime: entry.timestamp,
                endTime: null,
                duration: null,
                events: [],
                status: "pending"
            };
            this.requestTimelines.set(requestId, timeline);
        }
        timeline.events.push(entry);
        timeline.endTime = entry.timestamp;
        timeline.duration = timeline.endTime - timeline.startTime;
        // Update status based on event type
        if (event.type === "system:ack" && event.payload?.acknowledgedType === "session:start") {
            // Acknowledge received
        }
        else if (event.error || event.payload?.error) {
            timeline.status = "failed";
        }
        else if (event.type === "data:update") {
            timeline.status = "completed";
        }
    }
    /**
     * Get all timeline entries
     */
    getAllEntries() {
        return [...this.entries];
    }
    /**
     * Get timeline for a specific requestId
     */
    getRequestTimeline(requestId) {
        return this.requestTimelines.get(requestId);
    }
    /**
     * Get all request timelines
     */
    getAllRequestTimelines() {
        return Array.from(this.requestTimelines.values());
    }
    /**
     * Filter entries by requestId
     */
    filterByRequestId(requestId) {
        return this.entries.filter((e) => e.event.requestId === requestId);
    }
    /**
     * Filter entries by event type
     */
    filterByEventType(eventType) {
        return this.entries.filter((e) => e.event.type === eventType);
    }
    /**
     * Filter entries by sessionId
     */
    filterBySessionId(sessionId) {
        return this.entries.filter((e) => e.event.sessionId === sessionId);
    }
    /**
     * Filter by multiple criteria
     */
    filter(criteria) {
        return this.entries.filter((e) => {
            if (criteria.requestId && e.event.requestId !== criteria.requestId) {
                return false;
            }
            if (criteria.eventType && e.event.type !== criteria.eventType) {
                return false;
            }
            if (criteria.sessionId && e.event.sessionId !== criteria.sessionId) {
                return false;
            }
            if (criteria.source && e.event.source !== criteria.source) {
                return false;
            }
            return true;
        });
    }
    /**
     * Get statistics about collected events
     */
    getStatistics() {
        const timelines = Array.from(this.requestTimelines.values());
        const durations = timelines
            .filter((t) => t.duration !== null)
            .map((t) => t.duration);
        return {
            totalEvents: this.entries.length,
            totalRequests: timelines.length,
            averageDuration: durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0,
            failedRequests: timelines.filter((t) => t.status === "failed").length,
            pendingRequests: timelines.filter((t) => t.status === "pending").length
        };
    }
    /**
     * Clear all collected data
     */
    clear() {
        this.entries = [];
        this.requestTimelines.clear();
        this.nextEventId = 0;
    }
    /**
     * Export timeline as JSON for external analysis
     */
    export() {
        return {
            entries: this.getAllEntries(),
            timelines: this.getAllRequestTimelines(),
            statistics: this.getStatistics()
        };
    }
}
exports.EventTimelineCollector = EventTimelineCollector;
// Singleton instance
let defaultCollector = null;
function getDefaultTimelineCollector() {
    if (!defaultCollector) {
        defaultCollector = new EventTimelineCollector();
    }
    return defaultCollector;
}
function createTimelineCollector(maxEntries = 1000) {
    return new EventTimelineCollector(maxEntries);
}
