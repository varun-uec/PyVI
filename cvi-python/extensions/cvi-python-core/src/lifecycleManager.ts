import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import {
  AppEvent,
  createEvent,
  EventBus,
  EventSource,
  LOG_PREFIX,
  SessionEvent,
  UIEvent,
  validateEvent,
  validateBackendMessage,
  EXTENSION_IDS,
} from "@cvi-python/shared";

type OutboundBackendEvent = SessionEvent | UIEvent;

export class LifecycleManager {
  private backendProcess: ChildProcessWithoutNullStreams | null = null;
  private backendReady = false;
  private started = false;
  private readonly outboundQueue: OutboundBackendEvent[] = [];
  private readonly subscriptions: Array<() => void> = [];
  private readonly readyPromise: Promise<void>;
  private resolveReady: (() => void) | null = null;
  private readonly eventBus: EventBus;
  private readonly extensionId: EventSource;

  public constructor(options: { eventBus: EventBus, extensionId: EventSource }) {
    this.readyPromise = new Promise<void>((resolve) => {
      this.resolveReady = resolve;
    });
    this.eventBus = options.eventBus;
    this.extensionId = options.extensionId;
  }

  public async start(): Promise<void> {
    if (this.started) {
      await this.readyPromise;
      return;
    }

    this.started = true;
    this.registerSubscriptions();
    this.startBackendProcess();
    await this.readyPromise;
  }

  public isBackendReady(): boolean {
    return this.backendReady;
  }

  public dispose(): void {
    for (const unsubscribe of this.subscriptions) {
      unsubscribe();
    }

    this.subscriptions.length = 0;

    if (this.backendProcess) {
      this.backendProcess.kill();
      this.backendProcess = null;
    }
  }

  private registerSubscriptions(): void {
    this.subscriptions.push(
      this.eventBus.subscribe("system:ready", (event: AppEvent) => {
        validateEvent(event);
        this.backendReady = true;
        this.log("backend ready received", event);
        this.flushOutboundQueue();

        if (this.resolveReady) {
          this.resolveReady();
          this.resolveReady = null;
        }
      })
    );

    this.subscriptions.push(
      this.eventBus.subscribe("session:start", (event: AppEvent) => {
        validateEvent(event);
        if (event.type === 'session:start') {
          this.handleOutboundEvent(event);
        }
      })
    );

    this.subscriptions.push(
      this.eventBus.subscribe("ui:mount", (event: AppEvent) => {
        validateEvent(event);
        if (event.type === 'ui:mount') {
          this.handleOutboundEvent(event);
        }
      })
    );

    this.subscriptions.push(
      this.eventBus.subscribe("ui:subscribe", (event: AppEvent) => {
        validateEvent(event);
        if (event.type === 'ui:subscribe') {
          this.handleOutboundEvent(event);
        }
      })
    );
  }

  private startBackendProcess(): void {
    const scriptPath = resolve(__dirname, "../../../python-backend/runtime.py");

    this.backendProcess = spawn("python3", [scriptPath], {
      stdio: ["pipe", "pipe", "pipe"]
    });

    this.log("starting backend process", {
      type: "system:ack",
      source: EXTENSION_IDS.core,
      requestId: null,
      sessionId: null
    });

    const stdoutReader = createInterface({
      input: this.backendProcess.stdout
    });

    stdoutReader.on("line", (line) => {
      this.handleBackendLine(line);
    });

    this.backendProcess.stderr.on("data", (chunk: Buffer) => {
      const message = chunk.toString().trim();

      if (message.length > 0) {
        console.error(`${LOG_PREFIX} backend stderr`, {
          requestId: null,
          sessionId: null,
          message
        });
      }
    });

    this.backendProcess.on("exit", (code, signal) => {
      console.debug(`${LOG_PREFIX} backend exited`, {
        requestId: null,
        sessionId: null,
        code,
        signal
      });
    });
  }

  private handleBackendLine(line: string): void {
    const result = validateBackendMessage(line);

    if (!result.success || !result.event) {
      // Invalid message discarded (error already logged by validator)
      return;
    }

    this.log("publishing backend event", result.event);
    this.eventBus.publish(result.event);
  }

  private handleOutboundEvent(event: OutboundBackendEvent): void {
    if (!this.backendReady) {
      this.outboundQueue.push(event);
      this.log("queueing outbound event", event);
      return;
    }

    this.sendToBackend(event);
  }

  private flushOutboundQueue(): void {
    while (this.outboundQueue.length > 0) {
      const nextEvent = this.outboundQueue.shift();

      if (nextEvent) {
        this.sendToBackend(nextEvent);
      }
    }
  }

  private sendToBackend(event: OutboundBackendEvent): void {
    if (!this.backendProcess) {
      throw new Error("Backend process is not available.");
    }

    validateEvent(event);
    this.backendProcess.stdin.write(`${JSON.stringify(event)}\n`);
    this.log("sent event to backend", event);
  }

  private log(message: string, event: Pick<AppEvent, "type" | "source" | "requestId" | "sessionId">): void {
    console.debug(`${LOG_PREFIX} ${message}`, {
      type: event.type,
      source: event.source,
      requestId: event.requestId,
      sessionId: event.sessionId,
      backendReady: this.backendReady,
      queuedEvents: this.outboundQueue.length
    });
  }
}
