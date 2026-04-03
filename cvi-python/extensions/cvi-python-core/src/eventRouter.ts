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

import { resolve } from "node:path";
import {
  AppEvent,
  createEvent,
  createLogger,
  EXTENSION_IDS,
  SessionEvent,
  UIEvent,
  validateEvent,
  SubscriptionManager,
  EventType,
  EventByType,
  EventBus,
  EventSource,
  type SessionStartPayload,
} from "@cvi-python/shared";
import { PythonRunner } from "./pythonRunner";

type OutboundBackendEvent = SessionEvent | UIEvent;

export class EventRouter {
  private readonly logger = createLogger("EVENT_ROUTER");
  private pythonRunner: PythonRunner | null = null;
  private backendReady = false;
  private readonly subscriptionManager: SubscriptionManager;
  private readonly outboundQueue: OutboundBackendEvent[] = [];
  private readonly readyPromise: Promise<void>;
  private resolveReady: (() => void) | null = null;
  private flushed = false;
  private readonly eventBus: EventBus;
  private readonly extensionId: EventSource;
  private readonly subscriptions: Array<() => void> = [];
  private readonly onBackendRestart?: () => void;
  private readonly onBackendPermanentFailure?: (error: Error) => void;

  constructor(options: {
    eventBus: EventBus;
    extensionId: EventSource;
    onBackendRestart?: () => void;
    onBackendPermanentFailure?: (error: Error) => void;
  }) {
    this.subscriptionManager = new SubscriptionManager();
    this.readyPromise = new Promise<void>((resolve) => {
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
  async start(): Promise<void> {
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
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error("[CVI-ROUTER] Catastrophic start error:", errorMsg, error);
      throw error;
    }
  }

  /**
   * Register subscriptions for incoming events.
   * Must be done BEFORE backend starts to prevent event loss.
   */
  private registerInboundSubscriptions(): void {
    // Backend ready signal
    this.subscriptions.push(
      this.eventBus.subscribe("system:ready", (event: EventByType<"system:ready">) => {
        this.handleSystemReady(event);
      })
    );

    // UI events - route to backend
    this.subscriptions.push(
      this.eventBus.subscribe("session:start", (event: EventByType<"session:start">) => {
        this.handleOutboundEvent(event);
      })
    );

    this.subscriptions.push(
      this.eventBus.subscribe("session:stop", (event: EventByType<"session:stop">) => {
        this.handleOutboundEvent(event);
      })
    );

    this.subscriptions.push(
      this.eventBus.subscribe("ui:mount", (event: EventByType<"ui:mount">) => {
        this.handleOutboundEvent(event);
      })
    );

    this.subscriptions.push(
      this.eventBus.subscribe("ui:subscribe", (event: EventByType<"ui:subscribe">) => {
        this.handleOutboundEvent(event);
        this.updateSubscriptions(event);
      })
    );

    this.subscriptions.push(
      this.eventBus.subscribe("ui:click", (event: EventByType<"ui:click">) => {
        this.handleOutboundEvent(event);
      })
    );

    this.log("inbound subscriptions registered");
  }

  /**
   * Handle system:ready event from backend.
   * Flushes queued events after backend is ready.
   */
  private handleSystemReady(event: EventByType<"system:ready">): void {
    validateEvent(event);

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
  private handleOutboundEvent(event: OutboundBackendEvent): void {
    validateEvent(event);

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
  private updateSubscriptions(event: EventByType<"ui:subscribe">): void {
    validateEvent(event);

    const payload = event.payload as any;
    const topics = payload.topics || [];
    const webviewId = payload.viewId || event.sessionId || "default";

    // Convert topics to event types
    const eventTypes = new Set<EventType>();
    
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
  private sendToBackend(event: OutboundBackendEvent): boolean {
    if (!this.pythonRunner || !this.pythonRunner.isRunning()) {
      this.backendReady = false;
      return false;
    }

    validateEvent(event);
    try {
      this.pythonRunner.write(event);
      this.log("sent to backend", event);
      return true;
    } catch (error) {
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
  private flushOutboundQueue(): void {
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
  private startPythonBackend(): void {
    const scriptPath = resolve(__dirname, "../../../python-backend/runtime.py");
    
    console.error("[CVI-PYTHON-BACKEND] Starting Python backend");
    console.error("[CVI-PYTHON-BACKEND] __dirname:", __dirname);
    console.error("[CVI-PYTHON-BACKEND] Script path:", scriptPath);
    this.logger.info("starting python backend", { scriptPath });

    this.pythonRunner = new PythonRunner(
      {
        scriptPath,
        eventBus: this.eventBus
      },
      {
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
      }
    );

    try {
      console.error("[CVI-PYTHON-BACKEND] Calling pythonRunner.start()");
      this.pythonRunner.start();
      console.error("[CVI-PYTHON-BACKEND] pythonRunner.start() returned successfully");
    } catch (error) {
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
  getSubscriptionManager(): SubscriptionManager {
    return this.subscriptionManager;
  }

  /**
   * Check if backend is ready.
   */
  isBackendReady(): boolean {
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

  dispose(): void {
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

  notifySessionReset(projectConfig?: SessionStartPayload | null): void {
    const sessionId = `session-${Date.now()}`;
    const sessionStartEvent = createEvent(
      "session:start",
      EXTENSION_IDS.core,
      projectConfig ?? {
        ui: "ui-layout.json",
        entry: "main.py",
        instruments: [],
        trigger: "user"
      },
      `session-restart-${Date.now()}`,
      sessionId
    );

    this.eventBus.publish(sessionStartEvent);
  }

  /**
   * Structured logging with requestId/sessionId.
   */
  private log(
    message: string,
    event?: Partial<AppEvent> | Record<string, any>,
    extra?: Record<string, any>
  ): void {
    if (event && "type" in event) {
      this.logger.event("debug", {
        type: event.type as AppEvent["type"],
        requestId: ("requestId" in event ? event.requestId : null) ?? null,
        sessionId: ("sessionId" in event ? event.sessionId : null) ?? null,
        source: ("source" in event ? event.source : this.extensionId) as EventSource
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
