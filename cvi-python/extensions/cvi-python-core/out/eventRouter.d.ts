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
import { SubscriptionManager, EventBus, EventSource, type SessionStartPayload } from "@cvi-python/shared";
export declare class EventRouter {
    private readonly logger;
    private pythonRunner;
    private backendReady;
    private readonly subscriptionManager;
    private readonly outboundQueue;
    private readonly readyPromise;
    private resolveReady;
    private flushed;
    private readonly eventBus;
    private readonly extensionId;
    private readonly subscriptions;
    private readonly onBackendRestart?;
    private readonly onBackendPermanentFailure?;
    constructor(options: {
        eventBus: EventBus;
        extensionId: EventSource;
        onBackendRestart?: () => void;
        onBackendPermanentFailure?: (error: Error) => void;
    });
    /**
     * Start the event router.
     * Sets up Python backend and registers all event subscriptions.
     * Awaiting this promise ensures backend is ready.
     */
    start(): Promise<void>;
    /**
     * Register subscriptions for incoming events.
     * Must be done BEFORE backend starts to prevent event loss.
     */
    private registerInboundSubscriptions;
    /**
     * Handle system:ready event from backend.
     * Flushes queued events after backend is ready.
     */
    private handleSystemReady;
    /**
     * Handle outbound events (UI → backend).
     * Queue if backend not ready, otherwise send immediately.
     */
    private handleOutboundEvent;
    /**
     * Update subscription tracking from ui:subscribe events.
     */
    private updateSubscriptions;
    /**
     * Send event to backend process.
     */
    private sendToBackend;
    /**
     * Flush queued outbound events to backend.
     */
    private flushOutboundQueue;
    /**
     * Start Python backend process.
     */
    private startPythonBackend;
    /**
     * Get subscription manager for external access (if needed).
     */
    getSubscriptionManager(): SubscriptionManager;
    /**
     * Check if backend is ready.
     */
    isBackendReady(): boolean;
    /**
     * Get diagnostic information.
     */
    getDiagnostics(): {
        backendReady: boolean;
        queuedEvents: number;
        pythonProcessRunning: boolean;
        pythonProcessPid: number | null;
    };
    dispose(): void;
    notifySessionReset(projectConfig?: SessionStartPayload | null): void;
    /**
     * Structured logging with requestId/sessionId.
     */
    private log;
}
