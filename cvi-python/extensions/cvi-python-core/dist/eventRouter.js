"use strict";
/**
 * Event Router - Central coordination for event flow
 *
 * Responsibilities:
 * - Route events between backend, event bus, and UI
 * - Validate events at all boundaries
 * - Apply subscription filtering
 * - Manage backend process lifecycle
 * - Provide structured logging
 *
 * Flow:
 * - backend → validate → event bus
 * - ui:* events → queue → send to backend
 * - event bus → filter by subscription → forward
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.EventRouter = void 0;
const node_path_1 = require("node:path");
const shared_1 = require("@cvi-python/shared");
const pythonRunner_1 = require("./pythonRunner");
class EventRouter {
    constructor(options) {
        this.pythonRunner = null;
        this.backendReady = false;
        this.outboundQueue = [];
        this.resolveReady = null;
        this.flushed = false;
        this.subscriptionManager = new shared_1.SubscriptionManager();
        this.readyPromise = new Promise((resolve) => {
            this.resolveReady = resolve;
        });
        this.eventBus = options.eventBus;
        this.extensionId = options.extensionId;
    }
    /**
     * Start the event router.
     * Sets up Python backend and registers all event subscriptions.
     * Awaiting this promise ensures backend is ready.
     */
    async start() {
        this.log("starting event router");
        this.registerInboundSubscriptions();
        this.startPythonBackend();
        await this.readyPromise;
        this.log("event router ready");
    }
    /**
     * Register subscriptions for incoming events.
     * Must be done BEFORE backend starts to prevent event loss.
     */
    registerInboundSubscriptions() {
        // Backend ready signal
        this.eventBus.subscribe("system:ready", (event) => {
            this.handleSystemReady(event);
        });
        // UI events - route to backend
        this.eventBus.subscribe("session:start", (event) => {
            this.handleOutboundEvent(event);
        });
        this.eventBus.subscribe("ui:mount", (event) => {
            this.handleOutboundEvent(event);
        });
        this.eventBus.subscribe("ui:subscribe", (event) => {
            this.handleOutboundEvent(event);
            this.updateSubscriptions(event);
        });
        this.eventBus.subscribe("ui:click", (event) => {
            this.handleOutboundEvent(event);
        });
        this.log("inbound subscriptions registered");
    }
    /**
     * Handle system:ready event from backend.
     * Flushes queued events after backend is ready.
     */
    handleSystemReady(event) {
        (0, shared_1.validateEvent)(event);
        this.backendReady = true;
        this.log("backend ready", event);
        if (!this.flushed) {
            this.flushed = true;
            this.flushOutboundQueue();
        }
        if (this.resolveReady) {
            this.resolveReady();
            this.resolveReady = null;
        }
    }
    /**
     * Handle outbound events (UI → backend).
     * Queue if backend not ready, otherwise send immediately.
     */
    handleOutboundEvent(event) {
        (0, shared_1.validateEvent)(event);
        if (!this.backendReady) {
            this.outboundQueue.push(event);
            this.log("queued outbound event", event);
            return;
        }
        this.sendToBackend(event);
    }
    /**
     * Update subscription tracking from ui:subscribe events.
     */
    updateSubscriptions(event) {
        (0, shared_1.validateEvent)(event);
        const payload = event.payload;
        const topics = payload.topics || [];
        const webviewId = payload.viewId || event.sessionId || "default";
        // Convert topics to event types
        const eventTypes = new Set();
        // Map topics to event types
        // For now, subscribe to data:update for all subscribed topics
        for (const topic of topics) {
            if (topic.includes("voltage") || topic.includes("data")) {
                eventTypes.add("data:update");
            }
            if (topic.includes("status")) {
                eventTypes.add("system:ack");
            }
        }
        if (eventTypes.size > 0) {
            this.subscriptionManager.subscribe(webviewId, eventTypes);
            this.log("subscription updated", { webviewId, topics, eventTypes: Array.from(eventTypes) });
        }
    }
    /**
     * Send event to backend process.
     */
    sendToBackend(event) {
        if (!this.pythonRunner || !this.pythonRunner.isRunning()) {
            throw new Error("Backend process is not available");
        }
        (0, shared_1.validateEvent)(event);
        this.pythonRunner.write(event);
        this.log("sent to backend", event);
    }
    /**
     * Flush queued outbound events to backend.
     */
    flushOutboundQueue() {
        const count = this.outboundQueue.length;
        while (this.outboundQueue.length > 0) {
            const nextEvent = this.outboundQueue.shift();
            if (nextEvent) {
                this.sendToBackend(nextEvent);
            }
        }
        this.log(`flushed ${count} queued events`);
    }
    /**
     * Start Python backend process.
     */
    startPythonBackend() {
        const scriptPath = (0, node_path_1.resolve)(__dirname, "../../../python-backend/runtime.py");
        this.pythonRunner = new pythonRunner_1.PythonRunner({
            scriptPath,
            eventBus: this.eventBus
        }, {
            onReady: () => {
                this.log("python process ready");
            },
            onExit: (code, signal) => {
                this.log("python process exited", { code, signal });
                this.backendReady = false;
                this.pythonRunner = null;
            },
            onError: (error) => {
                console.error(`${shared_1.LOG_PREFIX} python process error`, {
                    requestId: null,
                    sessionId: null,
                    error: error.message
                });
            }
        });
        this.pythonRunner.start();
        this.log("python backend started");
    }
    /**
     * Get subscription manager for external access (if needed).
     */
    getSubscriptionManager() {
        return this.subscriptionManager;
    }
    /**
     * Check if backend is ready.
     */
    isBackendReady() {
        return this.backendReady;
    }
    /**
     * Get diagnostic information.
     */
    getDiagnostics() {
        return {
            backendReady: this.backendReady,
            queuedEvents: this.outboundQueue.length,
            pythonProcessRunning: this.pythonRunner?.isRunning() ?? false,
            pythonProcessPid: this.pythonRunner?.getPid() ?? null
        };
    }
    /**
     * Structured logging with requestId/sessionId.
     */
    log(message, event, extra) {
        const eventType = event && "type" in event ? event.type : "unknown";
        const requestId = event && "requestId" in event ? event.requestId : null;
        const sessionId = event && "sessionId" in event ? event.sessionId : null;
        console.debug(`${shared_1.LOG_PREFIX} eventRouter: ${message}`, {
            type: eventType,
            requestId,
            sessionId,
            backendReady: this.backendReady,
            queuedEvents: this.outboundQueue.length,
            ...(extra || {})
        });
    }
}
exports.EventRouter = EventRouter;
