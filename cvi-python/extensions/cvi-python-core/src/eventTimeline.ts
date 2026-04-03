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
export class EventTimelineCollector {
  private entries: TimelineEntry[] = [];
  private requestTimelines = new Map<string, RequestTimeline>();
  private nextEventId = 0;
  private readonly maxEntries: number;
  private eventBusSubscriptions: Array<() => void> = [];

  constructor(maxEntries: number = 1000) {
    this.maxEntries = maxEntries;
  }

  /**
   * Start collecting events from an event bus
   * @param eventBus The event bus to subscribe to
   */
  startCollecting(eventBus: EventBus): void {
    // Subscribe to all events using subscribeAll
    const unsubscribe = eventBus.subscribeAll((event: AppEvent) => {
      this.recordEvent(event);
    });
    this.eventBusSubscriptions.push(unsubscribe);
  }

  /**
   * Stop collecting events
   */
  stopCollecting(): void {
    for (const unsubscribe of this.eventBusSubscriptions) {
      unsubscribe();
    }
    this.eventBusSubscriptions = [];
  }

  /**
   * Record a single event
   */
  recordEvent(event: AppEvent): void {
    // Calculate latency from previous event with same requestId
    let latencyFromPrevious: number | null = null;
    if (event.requestId) {
      const timeline = this.requestTimelines.get(event.requestId);
      if (timeline && timeline.events.length > 0) {
        const lastEvent = timeline.events[timeline.events.length - 1];
        latencyFromPrevious = Date.now() - lastEvent.timestamp;
      }
    }

    const entry: TimelineEntry = {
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
  private updateRequestTimeline(requestId: string, event: AppEvent, entry: TimelineEntry): void {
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
    if (event.type === "system:ack" && (event as any).payload?.acknowledgedType === "session:start") {
      // Acknowledge received
    } else if ((event as any).error || (event as any).payload?.error) {
      timeline.status = "failed";
    } else if (event.type === "data:update") {
      timeline.status = "completed";
    }
  }

  /**
   * Get all timeline entries
   */
  getAllEntries(): TimelineEntry[] {
    return [...this.entries];
  }

  /**
   * Get timeline for a specific requestId
   */
  getRequestTimeline(requestId: string): RequestTimeline | undefined {
    return this.requestTimelines.get(requestId);
  }

  /**
   * Get all request timelines
   */
  getAllRequestTimelines(): RequestTimeline[] {
    return Array.from(this.requestTimelines.values());
  }

  /**
   * Filter entries by requestId
   */
  filterByRequestId(requestId: string): TimelineEntry[] {
    return this.entries.filter((e) => e.event.requestId === requestId);
  }

  /**
   * Filter entries by event type
   */
  filterByEventType(eventType: string): TimelineEntry[] {
    return this.entries.filter((e) => e.event.type === eventType);
  }

  /**
   * Filter entries by sessionId
   */
  filterBySessionId(sessionId: string): TimelineEntry[] {
    return this.entries.filter((e) => e.event.sessionId === sessionId);
  }

  /**
   * Filter by multiple criteria
   */
  filter(criteria: {
    requestId?: string;
    eventType?: string;
    sessionId?: string;
    source?: string;
  }): TimelineEntry[] {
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
  getStatistics(): {
    totalEvents: number;
    totalRequests: number;
    averageDuration: number;
    failedRequests: number;
    pendingRequests: number;
  } {
    const timelines = Array.from(this.requestTimelines.values());
    const durations = timelines
      .filter((t) => t.duration !== null)
      .map((t) => t.duration as number);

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
  clear(): void {
    this.entries = [];
    this.requestTimelines.clear();
    this.nextEventId = 0;
  }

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
  } {
    return {
      entries: this.getAllEntries(),
      timelines: this.getAllRequestTimelines(),
      statistics: this.getStatistics()
    };
  }
}

// Singleton instance
let defaultCollector: EventTimelineCollector | null = null;

export function getDefaultTimelineCollector(): EventTimelineCollector {
  if (!defaultCollector) {
    defaultCollector = new EventTimelineCollector();
  }
  return defaultCollector;
}

export function createTimelineCollector(maxEntries: number = 1000): EventTimelineCollector {
  return new EventTimelineCollector(maxEntries);
}
