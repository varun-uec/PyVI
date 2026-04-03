"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const shared_1 = require("@cvi-python/shared");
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
    constructor(streamId, maxBufferSize = 100) {
        this.queue = [];
        this.dropped = 0;
        this.processed = 0;
        this.streamId = streamId;
        this.maxBufferSize = maxBufferSize;
    }
    /**
     * Enqueue data with drop strategy if buffer full.
     * Strategy: drop oldest (FIFO drop)
     */
    enqueue(data) {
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
    dequeue() {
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
    peek() {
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
    clear() {
        this.queue = [];
    }
}
/**
 * Manages credit-based backpressure for data streaming.
 */
class BackpressureManager {
    constructor(streamId, initialCredits = 10, threshold = 5) {
        this.streamId = streamId;
        this.credits = initialCredits;
        this.creditThreshold = threshold;
    }
    /**
     * Consume a credit for processing one data item.
     */
    consume() {
        if (this.credits > 0) {
            this.credits--;
            return true;
        }
        return false;
    }
    /**
     * Refill credits.
     */
    refill(count) {
        this.credits = Math.min(this.credits + count, 20); // Max 20 credits
    }
    /**
     * Check if we should request more credits.
     */
    shouldRequestCredits() {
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
    constructor(context, sharedEventBus) {
        this.context = context;
        this.sharedEventBus = sharedEventBus;
        this.streamQueues = new Map();
        this.backpressureManagers = new Map();
        this.sessionId = null;
        this.logger = (0, shared_1.createLogger)("CVI_DATA");
    }
    activate() {
        this.log("Data extension activating");
        // Subscribe to data updates
        this.context.subscriptions.push(new vscode.Disposable(this.sharedEventBus.subscribe("data:update", (event) => {
            this.handleDataUpdate(event);
        })));
        // Subscribe to session start
        this.context.subscriptions.push(new vscode.Disposable(this.sharedEventBus.subscribe("session:start", (event) => {
            if (event.source === shared_1.EXTENSION_IDS.core) {
                this.sessionId = event.sessionId;
                this.log("Session started", event);
            }
        })));
        // Subscribe to ui:subscribe to know when UI is ready
        this.context.subscriptions.push(new vscode.Disposable(this.sharedEventBus.subscribe("ui:subscribe", (event) => {
            if (event.source === shared_1.EXTENSION_IDS.ui) {
                this.log("UI subscribed to data topics", event);
            }
        })));
        this.log("Data extension ready");
    }
    handleDataUpdate(event) {
        (0, shared_1.validateEvent)(event);
        const payload = event.payload;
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
            const queue = this.streamQueues.get(streamId);
            const backpressure = this.backpressureManagers.get(streamId);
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
    processStream(streamId, queue, backpressure, event) {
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
        const stats = {};
        for (const [streamId, queue] of this.streamQueues) {
            const backpressure = this.backpressureManagers.get(streamId);
            stats[streamId] = {
                queue: queue.getState(),
                backpressure: backpressure?.getState()
            };
        }
        return stats;
    }
    log(message, event, details) {
        if (event) {
            this.logger.event("debug", event, message, details);
            return;
        }
        this.logger.debug(message, details);
    }
}
async function activate(context) {
    const channel = (0, shared_1.getOutputChannel)();
    context.subscriptions.push(channel);
    (0, shared_1.logStartup)(shared_1.EXTENSION_IDS.data, "Activation start");
    try {
        let sharedEventBus = shared_1.eventBus;
        const coreExtension = vscode.extensions.getExtension("varun.cvi-python-core");
        if (coreExtension) {
            const exports = await coreExtension.activate();
            if (exports && exports.eventBus) {
                sharedEventBus = exports.eventBus;
            }
        }
        const dataExtension = new DataExtension(context, sharedEventBus);
        dataExtension.activate();
        (0, shared_1.logStartup)(shared_1.EXTENSION_IDS.data, "Activated");
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        (0, shared_1.createLogger)("CVI_DATA").error("activation failed", {
            error: message
        });
        (0, shared_1.logStartup)(shared_1.EXTENSION_IDS.data, "Activation failed", error);
        void vscode.window.showErrorMessage(`CVI data activation failed: ${message}`);
    }
}
function deactivate() { }
