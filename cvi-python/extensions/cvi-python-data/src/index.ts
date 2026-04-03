import * as vscode from 'vscode';
import {
  eventBus,
  EXTENSION_IDS,
  validateEvent,
  AppEvent,
  getOutputChannel,
  logStartup,
  EventBus,
  createLogger
} from "@cvi-python/shared";

/**
 * CVI Python Data Extension
 * 
 * Responsibilities:
 * - Manage data webview panel
 * - Stream data with per-streamId queuing
 * - Handle buffer limits and drop strategy
 * - Implement credit-based backpressure
 * - Display chart visualization
 */

class StreamQueue {
  private readonly streamId: string;
  private readonly maxBufferSize: number;
  private queue: Array<any> = [];
  private dropped: number = 0;
  private processed: number = 0;

  constructor(streamId: string, maxBufferSize: number = 100) {
    this.streamId = streamId;
    this.maxBufferSize = maxBufferSize;
  }

  /**
   * Enqueue data with drop strategy if buffer full.
   * Strategy: drop oldest (FIFO drop)
   */
  enqueue(data: any): boolean {
    if (this.queue.length >= this.maxBufferSize) {
      // Drop oldest item
      this.queue.shift();
      this.dropped++;
      console.warn("CVI_DATA stream buffer full", {
        streamId: this.streamId,
        dropped: this.dropped,
        maxBufferSize: this.maxBufferSize
      });
    }

    this.queue.push(data);
    return true;
  }

  /**
   * Dequeue next item in order.
   */
  dequeue(): any | null {
    if (this.queue.length === 0) {
      return null;
    }

    const item = this.queue.shift();
    this.processed++;
    return item;
  }

  /**
   * Peek at queue without removing.
   */
  peek(): any | null {
    return this.queue.length > 0 ? this.queue[0] : null;
  }

  /**
   * Get current queue state.
   */
  getState() {
    return {
      streamId: this.streamId,
      queued: this.queue.length,
      processed: this.processed,
      dropped: this.dropped,
      bufferRemaining: this.maxBufferSize - this.queue.length
    };
  }

  /**
   * Clear queue.
   */
  clear(): void {
    this.queue = [];
  }
}

/**
 * Manages credit-based backpressure for data streaming.
 */
class BackpressureManager {
  private readonly streamId: string;
  private credits: number;
  private readonly creditThreshold: number;

  constructor(streamId: string, initialCredits: number = 10, threshold: number = 5) {
    this.streamId = streamId;
    this.credits = initialCredits;
    this.creditThreshold = threshold;
  }

  /**
   * Consume a credit for processing one data item.
   */
  consume(): boolean {
    if (this.credits > 0) {
      this.credits--;
      return true;
    }
    return false;
  }

  /**
   * Refill credits.
   */
  refill(count: number): void {
    this.credits = Math.min(this.credits + count, 20); // Max 20 credits
  }

  /**
   * Check if we should request more credits.
   */
  shouldRequestCredits(): boolean {
    return this.credits < this.creditThreshold;
  }

  /**
   * Get current credit state.
   */
  getState() {
    return {
      streamId: this.streamId,
      credits: this.credits,
      threshold: this.creditThreshold,
      needsRefill: this.shouldRequestCredits()
    };
  }
}

/**
 * Data extension manager.
 * Handles streaming data with backpressure and visualization.
 */
class DataExtension {
  private streamQueues: Map<string, StreamQueue> = new Map();
  private backpressureManagers: Map<string, BackpressureManager> = new Map();
  private sessionId: string | null = null;
  private readonly logger = createLogger("CVI_DATA");

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly sharedEventBus: EventBus
  ) {}

  activate(): void {
    this.log("Data extension activating");

    // Subscribe to data updates
    this.context.subscriptions.push(
      new vscode.Disposable(
        this.sharedEventBus.subscribe("data:update", (event: AppEvent) => {
          this.handleDataUpdate(event);
        })
      )
    );

    // Subscribe to session start
    this.context.subscriptions.push(
      new vscode.Disposable(
        this.sharedEventBus.subscribe("session:start", (event: AppEvent) => {
          if (event.source === EXTENSION_IDS.core) {
            this.sessionId = event.sessionId;
            this.log("Session started", event);
          }
        })
      )
    );

    // Subscribe to ui:subscribe to know when UI is ready
    this.context.subscriptions.push(
      new vscode.Disposable(
        this.sharedEventBus.subscribe("ui:subscribe", (event: AppEvent) => {
          if (event.source === EXTENSION_IDS.ui) {
            this.log("UI subscribed to data topics", event);
          }
        })
      )
    );

    this.log("Data extension ready");
  }

  private handleDataUpdate(event: AppEvent): void {
    validateEvent(event);

    const payload = event.payload as any;
    const topics = payload.topics || [];

    this.log(`Data update received with topics: ${topics.join(", ")}`, event);

    // Process each topic
    for (const topic of topics) {
      // Extract streamId from topic (e.g., "element.read-voltage-btn" -> "element")
      const streamId = topic.split(".")[0] || "default";

      // Get or create queue for this streamId
      if (!this.streamQueues.has(streamId)) {
        this.streamQueues.set(streamId, new StreamQueue(streamId, 100));
        this.backpressureManagers.set(streamId, new BackpressureManager(streamId, 10, 5));
        this.log(`Created stream queue and backpressure manager for ${streamId}`);
      }

      const queue = this.streamQueues.get(streamId)!;
      const backpressure = this.backpressureManagers.get(streamId)!;

      // Enqueue data
      const accepted = queue.enqueue({
        topic,
        requestId: event.requestId,
        sessionId: event.sessionId,
        timestamp: event.timestamp,
        data: payload.data || {}
      });

      this.log(`Enqueued data for stream ${streamId}`, event, {
        accepted,
        queueState: queue.getState()
      });

      // Process queued data
      this.processStream(streamId, queue, backpressure, event);

      // Track backpressure state
      const backpressureState = backpressure.getState();
      if (backpressureState.needsRefill) {
        this.log(`Stream ${streamId} in backpressure state. Credits: ${backpressureState.credits}`, event);
      }
    }
  }

  private processStream(
    streamId: string,
    queue: StreamQueue,
    backpressure: BackpressureManager,
    event: AppEvent
  ): void {
    // Process items in queue while we have credits
    while (backpressure.consume()) {
      const item = queue.dequeue();
      if (!item) {
        break; // Queue empty
      }

      // Log stream state
      const queueState = queue.getState();
      const backpressureState = backpressure.getState();

      this.logger.debug("processed stream item", {
        type: "data:update",
        requestId: item.requestId,
        sessionId: item.sessionId,
        streamId,
        queueState,
        backpressureState
      });

      // In real scenario, would forward to webview here for chart update
      // For now, just log the item
    }
  }


  /**
   * Get stream statistics for debugging.
   */
  getStreamStats() {
    const stats: Record<string, any> = {};

    for (const [streamId, queue] of this.streamQueues) {
      const backpressure = this.backpressureManagers.get(streamId);
      stats[streamId] = {
        queue: queue.getState(),
        backpressure: backpressure?.getState()
      };
    }

    return stats;
  }

  private log(message: string, event?: AppEvent, details?: Record<string, unknown>): void {
    if (event) {
      this.logger.event("debug", event, message, details);
      return;
    }

    this.logger.debug(message, details);
  }
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const channel = getOutputChannel();
  context.subscriptions.push(channel);
  logStartup(EXTENSION_IDS.data, "Activation start");
  try {
    let sharedEventBus = eventBus;
    const coreExtension = vscode.extensions.getExtension("varun.cvi-python-core");
    if (coreExtension) {
      const exports = await coreExtension.activate();
      if (exports && exports.eventBus) {
        sharedEventBus = exports.eventBus;
      }
    }

    const dataExtension = new DataExtension(context, sharedEventBus);
    dataExtension.activate();
    logStartup(EXTENSION_IDS.data, "Activated");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    createLogger("CVI_DATA").error("activation failed", {
      error: message
    });
    logStartup(EXTENSION_IDS.data, "Activation failed", error);
    void vscode.window.showErrorMessage(`CVI data activation failed: ${message}`);
  }
}

export function deactivate(): void {}
