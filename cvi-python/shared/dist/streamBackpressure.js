"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StreamBackpressureManager = void 0;
/**
 * Manages credit and buffering for a single data stream
 */
class StreamBackpressureManager {
    constructor() {
        this.credits = new Map();
        this.buffers = new Map();
        this.defaultCredit = 10;
        this.defaultMaxBuffer = 100;
        this.defaultStrategy = "drop";
    }
    /**
     * Get stream key (unique per stream)
     */
    getStreamKey(requestId, sessionId) {
        return `${requestId}:${sessionId}`;
    }
    /**
     * Initialize credit for a new stream
     */
    initializeStream(requestId, sessionId, initialCredit = this.defaultCredit, maxBuffer = this.defaultMaxBuffer, strategy = this.defaultStrategy) {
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
    requestCredit(requestId, sessionId, amount = 10) {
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
    tryConsumeCredit(event, isChunkEvent = false) {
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
                }
                else {
                    // "block" strategy - buffer it anyway (backlog will grow)
                    buffer.push({ event, enqueuedAt: Date.now() });
                    return { allowed: false, buffered: true, dropped: false };
                }
            }
            else {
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
        }
        else {
            // Buffer full - apply strategy
            if (credit.strategy === "drop") {
                return { allowed: false, buffered: false, dropped: true };
            }
            else {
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
    flushBufferedChunks(requestId, sessionId) {
        const key = this.getStreamKey(requestId, sessionId);
        const credit = this.credits.get(key);
        const buffer = this.buffers.get(key);
        if (!credit || !buffer || buffer.length === 0 || credit.available === 0) {
            return [];
        }
        const toSend = [];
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
    getStreamStats(requestId, sessionId) {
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
    closeStream(requestId, sessionId) {
        const key = this.getStreamKey(requestId, sessionId);
        this.credits.delete(key);
        this.buffers.delete(key);
    }
    /**
     * Get all active streams
     */
    getActiveStreams() {
        return Array.from(this.credits.values());
    }
}
exports.StreamBackpressureManager = StreamBackpressureManager;
/**
 * Singleton instance
 */
const backpressureManager = new StreamBackpressureManager();
exports.default = backpressureManager;
