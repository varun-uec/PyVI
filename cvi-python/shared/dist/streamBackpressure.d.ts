import { AppEvent } from "./index";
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
declare class StreamBackpressureManager {
    private credits;
    private buffers;
    private readonly defaultCredit;
    private readonly defaultMaxBuffer;
    private readonly defaultStrategy;
    /**
     * Get stream key (unique per stream)
     */
    private getStreamKey;
    /**
     * Initialize credit for a new stream
     */
    initializeStream(requestId: string, sessionId: string, initialCredit?: number, maxBuffer?: number, strategy?: "drop" | "block"): void;
    /**
     * Request additional credit (called by consumer via data:stream:request)
     * @param requestId - Request ID
     * @param sessionId - Session ID
     * @param amount - Amount of credit to add
     * @returns The new total available credit
     */
    requestCredit(requestId: string, sessionId: string, amount?: number): number;
    /**
     * Try to send a chunk with credit check
     * Works with any event that carries data/chunks
     * Returns true if chunk can be sent, false if buffered or dropped
     * @param event - The event (typically data:update or similar)
     * @param isChunkEvent - Whether to treat this as a chunk event requiring credit
     * @returns { allowed: boolean; buffered: boolean; dropped: boolean }
     */
    tryConsumeCredit(event: AppEvent, isChunkEvent?: boolean): {
        allowed: boolean;
        buffered: boolean;
        dropped: boolean;
    };
    /**
     * Get buffered chunks ready to send (when credit becomes available)
     * @param requestId - Request ID
     * @param sessionId - Session ID
     * @returns Array of buffered chunks that can now be sent (up to available credit)
     */
    flushBufferedChunks(requestId: string, sessionId: string): AppEvent[];
    /**
     * Get statistics for a stream
     */
    getStreamStats(requestId: string, sessionId: string): {
        credit: StreamCredit | undefined;
        bufferSize: number;
    };
    /**
     * Clean up stream (call when stream ends)
     */
    closeStream(requestId: string, sessionId: string): void;
    /**
     * Get all active streams
     */
    getActiveStreams(): StreamCredit[];
}
/**
 * Singleton instance
 */
declare const backpressureManager: StreamBackpressureManager;
export default backpressureManager;
export { StreamBackpressureManager };
