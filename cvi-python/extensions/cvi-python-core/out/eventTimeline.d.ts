import { type AppEvent, EventBus } from "@cvi-python/shared";
/**
 * Timeline event entry for debugging
 * Tracks a single event with timing and context
 */
export interface TimelineEntry {
    id: string;
    timestamp: number;
    event: AppEvent;
    latencyFromPrevious: number | null;
}
/**
 * Request timeline group
 * Groups all events related to a single requestId
 */
export interface RequestTimeline {
    requestId: string;
    startTime: number;
    endTime: number | null;
    duration: number | null;
    events: TimelineEntry[];
    status: "pending" | "completed" | "failed";
}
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
export declare class EventTimelineCollector {
    private entries;
    private requestTimelines;
    private nextEventId;
    private readonly maxEntries;
    private eventBusSubscriptions;
    constructor(maxEntries?: number);
    /**
     * Start collecting events from an event bus
     * @param eventBus The event bus to subscribe to
     */
    startCollecting(eventBus: EventBus): void;
    /**
     * Stop collecting events
     */
    stopCollecting(): void;
    /**
     * Record a single event
     */
    recordEvent(event: AppEvent): void;
    /**
     * Update or create request timeline for an event
     */
    private updateRequestTimeline;
    /**
     * Get all timeline entries
     */
    getAllEntries(): TimelineEntry[];
    /**
     * Get timeline for a specific requestId
     */
    getRequestTimeline(requestId: string): RequestTimeline | undefined;
    /**
     * Get all request timelines
     */
    getAllRequestTimelines(): RequestTimeline[];
    /**
     * Filter entries by requestId
     */
    filterByRequestId(requestId: string): TimelineEntry[];
    /**
     * Filter entries by event type
     */
    filterByEventType(eventType: string): TimelineEntry[];
    /**
     * Filter entries by sessionId
     */
    filterBySessionId(sessionId: string): TimelineEntry[];
    /**
     * Filter by multiple criteria
     */
    filter(criteria: {
        requestId?: string;
        eventType?: string;
        sessionId?: string;
        source?: string;
    }): TimelineEntry[];
    /**
     * Get statistics about collected events
     */
    getStatistics(): {
        totalEvents: number;
        totalRequests: number;
        averageDuration: number;
        failedRequests: number;
        pendingRequests: number;
    };
    /**
     * Clear all collected data
     */
    clear(): void;
    /**
     * Export timeline as JSON for external analysis
     */
    export(): {
        entries: TimelineEntry[];
        timelines: RequestTimeline[];
        statistics: {
            totalEvents: number;
            totalRequests: number;
            averageDuration: number;
            failedRequests: number;
            pendingRequests: number;
        };
    };
}
export declare function getDefaultTimelineCollector(): EventTimelineCollector;
export declare function createTimelineCollector(maxEntries?: number): EventTimelineCollector;
