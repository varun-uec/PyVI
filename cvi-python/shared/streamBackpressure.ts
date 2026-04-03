import { AppEvent, EventBus, createEvent, EXTENSION_IDS } from "./index";

/**
 * Credit-based backpressure for data streams
 * Prevents overwhelming consumers by limiting concurrent data:stream:chunk events
 * 
 * Flow:
 * 1. Producer starts with 0 credit
 * 2. Consumer requests credit via data:stream:request events
 * 3. Producer buffers chunks, sends only when credit available
 * 4. Each chunk sent decrements credit by 1
 * 5. When buffer fills, chunks are dropped (configurable strategy)
 */

export interface StreamCredit {
  requestId: string;
  sessionId: string;
  available: number;
  maxBuffer: number;
  strategy: "drop" | "block";
}

export interface BufferedChunk {
  event: AppEvent;
  enqueuedAt: number;
}

/**
 * Manages credit and buffering for a single data stream
 */
class StreamBackpressureManager {
  private credits: Map<string, StreamCredit> = new Map();
  private buffers: Map<string, BufferedChunk[]> = new Map();
  private readonly defaultCredit = 10;
  private readonly defaultMaxBuffer = 100;
  private readonly defaultStrategy: "drop" | "block" = "drop";

  /**
   * Get stream key (unique per stream)
   */
  private getStreamKey(requestId: string, sessionId: string): string {
    return `${requestId}:${sessionId}`;
  }

  /**
   * Initialize credit for a new stream
   */
  initializeStream(
    requestId: string,
    sessionId: string,
    initialCredit: number = this.defaultCredit,
    maxBuffer: number = this.defaultMaxBuffer,
    strategy: "drop" | "block" = this.defaultStrategy
  ): void {
    const key = this.getStreamKey(requestId, sessionId);

    if (this.credits.has(key)) {
      return; // Already initialized
    }

    this.credits.set(key, {
      requestId,
      sessionId,
      available: initialCredit,
      maxBuffer,
      strategy
    });

    this.buffers.set(key, []);
  }

  /**
   * Request additional credit (called by consumer via data:stream:request)
   * @param requestId - Request ID
   * @param sessionId - Session ID
   * @param amount - Amount of credit to add
   * @returns The new total available credit
   */
  requestCredit(requestId: string, sessionId: string, amount: number = 10): number {
    const key = this.getStreamKey(requestId, sessionId);
    const credit = this.credits.get(key);

    if (!credit) {
      return 0;
    }

    credit.available += amount;
    return credit.available;
  }

  /**
   * Try to send a chunk with credit check
   * Works with any event that carries data/chunks
   * Returns true if chunk can be sent, false if buffered or dropped
   * @param event - The event (typically data:update or similar)
   * @param isChunkEvent - Whether to treat this as a chunk event requiring credit
   * @returns { allowed: boolean; buffered: boolean; dropped: boolean }
   */
  tryConsumeCredit(event: AppEvent, isChunkEvent: boolean = false): {
    allowed: boolean;
    buffered: boolean;
    dropped: boolean;
  } {
    if (!isChunkEvent) {
      // Non-chunk events pass through without credit check
      return { allowed: true, buffered: false, dropped: false };
    }

    const requestId = event.requestId || "";
    const sessionId = event.sessionId || "";
    const key = this.getStreamKey(requestId, sessionId);
    const credit = this.credits.get(key);
    const buffer = this.buffers.get(key);

    if (!credit || !buffer) {
      // Stream not initialized, allow through
      return { allowed: true, buffered: false, dropped: false };
    }

    // If we have pending buffered items, add to buffer first (maintain order)
    if (buffer.length > 0) {
      if (buffer.length >= credit.maxBuffer) {
        // Buffer full - apply strategy
        if (credit.strategy === "drop") {
          return { allowed: false, buffered: false, dropped: true };
        } else {
          // "block" strategy - buffer it anyway (backlog will grow)
          buffer.push({ event, enqueuedAt: Date.now() });
          return { allowed: false, buffered: true, dropped: false };
        }
      } else {
        buffer.push({ event, enqueuedAt: Date.now() });
        return { allowed: false, buffered: true, dropped: false };
      }
    }

    // No buffered items - check if we have credit
    if (credit.available > 0) {
      credit.available--;
      return { allowed: true, buffered: false, dropped: false };
    }

    // No credit - try to buffer
    if (buffer.length < credit.maxBuffer) {
      buffer.push({ event, enqueuedAt: Date.now() });
      return { allowed: false, buffered: true, dropped: false };
    } else {
      // Buffer full - apply strategy
      if (credit.strategy === "drop") {
        return { allowed: false, buffered: false, dropped: true };
      } else {
        buffer.push({ event, enqueuedAt: Date.now() });
        return { allowed: false, buffered: true, dropped: false };
      }
    }
  }

  /**
   * Get buffered chunks ready to send (when credit becomes available)
   * @param requestId - Request ID
   * @param sessionId - Session ID
   * @returns Array of buffered chunks that can now be sent (up to available credit)
   */
  flushBufferedChunks(requestId: string, sessionId: string): AppEvent[] {
    const key = this.getStreamKey(requestId, sessionId);
    const credit = this.credits.get(key);
    const buffer = this.buffers.get(key);

    if (!credit || !buffer || buffer.length === 0 || credit.available === 0) {
      return [];
    }

    const toSend: AppEvent[] = [];
    const canSend = Math.min(buffer.length, credit.available);

    for (let i = 0; i < canSend; i++) {
      const buffered = buffer.shift();
      if (buffered) {
        toSend.push(buffered.event);
        credit.available--;
      }
    }

    return toSend;
  }

  /**
   * Get statistics for a stream
   */
  getStreamStats(requestId: string, sessionId: string): {
    credit: StreamCredit | undefined;
    bufferSize: number;
  } {
    const key = this.getStreamKey(requestId, sessionId);
    const credit = this.credits.get(key);
    const buffer = this.buffers.get(key);

    return {
      credit,
      bufferSize: buffer?.length ?? 0
    };
  }

  /**
   * Clean up stream (call when stream ends)
   */
  closeStream(requestId: string, sessionId: string): void {
    const key = this.getStreamKey(requestId, sessionId);
    this.credits.delete(key);
    this.buffers.delete(key);
  }

  /**
   * Get all active streams
   */
  getActiveStreams(): StreamCredit[] {
    return Array.from(this.credits.values());
  }
}

/**
 * Singleton instance
 */
const backpressureManager = new StreamBackpressureManager();

export default backpressureManager;
export { StreamBackpressureManager };
