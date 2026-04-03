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
        this.logger = (0, shared_1.createLogger)("EVENT_ROUTER");
        this.pythonRunner = null;
        this.backendReady = false;
        this.outboundQueue = [];
        this.resolveReady = null;
        this.flushed = false;
        this.subscriptions = [];
        this.subscriptionManager = new shared_1.SubscriptionManager();
        this.readyPromise = new Promise((resolve) => {
            this.resolveReady = resolve;
        });
        this.eventBus = options.eventBus;
        this.extensionId = options.extensionId;
        this.onBackendRestart = options.onBackendRestart;
        this.onBackendPermanentFailure = options.onBackendPermanentFailure;
    }
    /**
     * Start the event router.
     * Sets up Python backend and registers all event subscriptions.
     * Awaiting this promise ensures backend is ready.
     */
    async start() {
        console.error("[CVI-ROUTER] ========== EVENT ROUTER START ==========");
        this.log("starting event router");
        try {
            this.registerInboundSubscriptions();
            console.error("[CVI-ROUTER] Registered inbound subscriptions");
            this.startPythonBackend();
            console.error("[CVI-ROUTER] Started Python backend");
            console.error("[CVI-ROUTER] Waiting for ready promise...");
            await this.readyPromise;
            this.log("event router ready");
            console.error("[CVI-ROUTER] ========== EVENT ROUTER READY ==========");
        }
        catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            console.error("[CVI-ROUTER] Catastrophic start error:", errorMsg, error);
            throw error;
        }
    }
    /**
     * Register subscriptions for incoming events.
     * Must be done BEFORE backend starts to prevent event loss.
     */
    registerInboundSubscriptions() {
        // Backend ready signal
        this.subscriptions.push(this.eventBus.subscribe("system:ready", (event) => {
            this.handleSystemReady(event);
        }));
        // UI events - route to backend
        this.subscriptions.push(this.eventBus.subscribe("session:start", (event) => {
            this.handleOutboundEvent(event);
        }));
        this.subscriptions.push(this.eventBus.subscribe("session:stop", (event) => {
            this.handleOutboundEvent(event);
        }));
        this.subscriptions.push(this.eventBus.subscribe("ui:mount", (event) => {
            this.handleOutboundEvent(event);
        }));
        this.subscriptions.push(this.eventBus.subscribe("ui:subscribe", (event) => {
            this.handleOutboundEvent(event);
            this.updateSubscriptions(event);
        }));
        this.subscriptions.push(this.eventBus.subscribe("ui:click", (event) => {
            this.handleOutboundEvent(event);
        }));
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
        const sent = this.sendToBackend(event);
        if (!sent) {
            this.outboundQueue.push(event);
            this.log("backend unavailable, re-queued outbound event", event);
        }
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
            this.backendReady = false;
            return false;
        }
        (0, shared_1.validateEvent)(event);
        try {
            this.pythonRunner.write(event);
            this.log("sent to backend", event);
            return true;
        }
        catch (error) {
            this.backendReady = false;
            this.logger.event("error", event, "failed to send event to backend", {
                error: error instanceof Error ? error.message : "unknown error"
            });
            return false;
        }
    }
    /**
     * Flush queued outbound events to backend.
     */
    flushOutboundQueue() {
        const count = this.outboundQueue.length;
        while (this.outboundQueue.length > 0) {
            const nextEvent = this.outboundQueue.shift();
            if (nextEvent) {
                const sent = this.sendToBackend(nextEvent);
                if (!sent) {
                    this.outboundQueue.unshift(nextEvent);
                    break;
                }
            }
        }
        this.log(`flushed ${count} queued events`);
    }
    /**
     * Start Python backend process.
     */
    startPythonBackend() {
        const scriptPath = (0, node_path_1.resolve)(__dirname, "../../../python-backend/runtime.py");
        console.error("[CVI-PYTHON-BACKEND] Starting Python backend");
        console.error("[CVI-PYTHON-BACKEND] __dirname:", __dirname);
        console.error("[CVI-PYTHON-BACKEND] Script path:", scriptPath);
        this.logger.info("starting python backend", { scriptPath });
        this.pythonRunner = new pythonRunner_1.PythonRunner({
            scriptPath,
            eventBus: this.eventBus
        }, {
            onReady: () => {
                this.backendReady = true;
                console.error("[CVI-PYTHON-BACKEND] Python process ready - resolving router");
                this.log("python process ready");
                // CRITICAL: Call resolveReady to unblock router startup
                if (this.resolveReady) {
                    this.resolveReady();
                    this.resolveReady = null; // Prevent duplicate calls
                }
            },
            onExit: (code, signal) => {
                this.log("python process exited", { code, signal });
                this.backendReady = false;
                this.pythonRunner = null;
            },
            onError: (error) => {
                console.error("[CVI-PYTHON-BACKEND] Process error:", error);
                this.logger.error("python process error", {
                    error: error.message
                });
            },
            onRestart: (attempt) => {
                this.backendReady = false;
                this.flushed = false;
                console.error("[CVI-PYTHON-BACKEND] Restart attempt:", attempt);
                this.logger.error("python backend restart scheduled", {
                    attempt
                });
                this.onBackendRestart?.();
            },
            onPermanentFailure: (error) => {
                this.backendReady = false;
                console.error("[CVI-PYTHON-BACKEND] PERMANENT FAILURE:", error);
                this.logger.error("python backend permanently failed", {
                    error: error.message
                });
                // Resolve router anyway so extension can continue with degraded functionality
                if (this.resolveReady) {
                    console.error("[CVI-PYTHON-BACKEND] Backend failed, initializing router in degraded mode");
                    this.resolveReady();
                    this.resolveReady = null;
                }
                this.onBackendPermanentFailure?.(error);
            }
        });
        try {
            console.error("[CVI-PYTHON-BACKEND] Calling pythonRunner.start()");
            this.pythonRunner.start();
            console.error("[CVI-PYTHON-BACKEND] pythonRunner.start() returned successfully");
        }
        catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            console.error("[CVI-PYTHON-BACKEND] Exception during pythonRunner.start():", errorMsg, error);
            this.logger.error("failed to start python runner", {
                error: errorMsg
            });
            // Resolve anyway so extension activates in degraded mode
            if (this.resolveReady) {
                console.error("[CVI-PYTHON-BACKEND] Resolving with degraded mode after start() exception");
                this.resolveReady();
                this.resolveReady = null;
            }
        }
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
    dispose() {
        for (const unsubscribe of this.subscriptions) {
            unsubscribe();
        }
        this.subscriptions.length = 0;
        this.outboundQueue.length = 0;
        this.backendReady = false;
        this.flushed = false;
        this.resolveReady = null;
        this.pythonRunner?.stop();
        this.pythonRunner = null;
    }
    notifySessionReset(projectConfig) {
        const sessionId = `session-${Date.now()}`;
        const sessionStartEvent = (0, shared_1.createEvent)("session:start", shared_1.EXTENSION_IDS.core, projectConfig ?? {
            ui: "ui-layout.json",
            entry: "main.py",
            instruments: [],
            trigger: "user"
        }, `session-restart-${Date.now()}`, sessionId);
        this.eventBus.publish(sessionStartEvent);
    }
    /**
     * Structured logging with requestId/sessionId.
     */
    log(message, event, extra) {
        if (event && "type" in event) {
            this.logger.event("debug", {
                type: event.type,
                requestId: ("requestId" in event ? event.requestId : null) ?? null,
                sessionId: ("sessionId" in event ? event.sessionId : null) ?? null,
                source: ("source" in event ? event.source : this.extensionId)
            }, message, {
                backendReady: this.backendReady,
                queuedEvents: this.outboundQueue.length,
                ...(extra || {})
            });
            return;
        }
        this.logger.debug(message, {
            backendReady: this.backendReady,
            queuedEvents: this.outboundQueue.length,
            ...(event || {}),
            ...(extra || {})
        });
    }
}
exports.EventRouter = EventRouter;
