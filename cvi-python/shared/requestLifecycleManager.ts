import { type AppEvent, type EventType } from "./eventTypes";
import { createLogger } from "./logger";

export type RequestFailureReason =
  | "missing_ack"
  | "missing_response"
  | "backend_error"
  | "duplicate_completion"
  | "duplicate_registration"
  | "unknown_request";

export type RequestStatus = "pending" | "acknowledged" | "completed" | "failed";

export interface RequestTraceEntry {
  stage: string;
  timestamp: number;
  eventType?: EventType;
  details?: Record<string, unknown>;
}

export interface ManagedRequest {
  requestId: string;
  status: RequestStatus;
  createdAt: number;
  acknowledgedAt: number | null;
  completedAt: number | null;
  sessionId: string | null;
  source: string | null;
  expectsResponse: boolean;
  trace: RequestTraceEntry[];
}

export interface RegisterRequestOptions {
  eventType?: EventType;
  sessionId?: string | null;
  source?: string | null;
  expectsResponse?: boolean;
  timeoutMs?: number;
  details?: Record<string, unknown>;
}

export interface RequestFailure {
  requestId: string;
  reason: RequestFailureReason;
  timestamp: number;
  request: ManagedRequest | null;
  trace: RequestTraceEntry[];
}

export interface RequestLifecycleManagerOptions {
  module?: string;
  defaultTimeoutMs?: number;
  historyLimit?: number;
  onFailure?: (failure: RequestFailure) => void;
}

interface InternalManagedRequest extends ManagedRequest {
  timeoutMs: number;
  timer: NodeJS.Timeout | null;
}

export class RequestLifecycleManager {
  private readonly logger;
  private readonly defaultTimeoutMs: number;
  private readonly historyLimit: number;
  private readonly onFailure?: (failure: RequestFailure) => void;
  private readonly requests = new Map<string, InternalManagedRequest>();
  private readonly historyOrder: string[] = [];

  constructor(options: RequestLifecycleManagerOptions = {}) {
    this.logger = createLogger(options.module ?? "REQUEST_LIFECYCLE");
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 5000;
    this.historyLimit = options.historyLimit ?? 500;
    this.onFailure = options.onFailure;
  }

  registerRequest(requestId: string, options: RegisterRequestOptions = {}): void {
    if (this.requests.has(requestId)) {
      this.handleFailure(requestId, "duplicate_registration", {
        eventType: options.eventType ?? null,
        details: options.details ?? null
      });
      return;
    }

    const request: InternalManagedRequest = {
      requestId,
      status: "pending",
      createdAt: Date.now(),
      acknowledgedAt: null,
      completedAt: null,
      sessionId: options.sessionId ?? null,
      source: options.source ?? null,
      expectsResponse: options.expectsResponse ?? true,
      trace: [],
      timeoutMs: options.timeoutMs ?? this.defaultTimeoutMs,
      timer: null
    };

    this.recordTrace(request, "registered", options.eventType, options.details);
    request.timer = this.startTimer(requestId, request.timeoutMs);
    this.requests.set(requestId, request);
    this.historyOrder.push(requestId);
    this.evictHistory();

    this.logger.info("request registered", {
      requestId,
      sessionId: request.sessionId,
      source: request.source,
      expectsResponse: request.expectsResponse,
      timeoutMs: request.timeoutMs
    });
  }

  markAcknowledged(
    requestId: string,
    eventOrType?: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source"> | EventType
  ): void {
    const request = this.requests.get(requestId);
    if (!request) {
      this.handleFailure(requestId, "unknown_request", {
        stage: "acknowledged",
        eventType: typeof eventOrType === "string" ? eventOrType : eventOrType?.type ?? null
      });
      return;
    }

    if (request.status === "failed" || request.status === "completed") {
      return;
    }

    request.status = "acknowledged";
    request.acknowledgedAt = Date.now();
    this.recordTrace(
      request,
      "acknowledged",
      typeof eventOrType === "string" ? eventOrType : eventOrType?.type,
      typeof eventOrType === "object"
        ? {
            sessionId: eventOrType.sessionId,
            source: eventOrType.source
          }
        : undefined
    );

    if (!request.expectsResponse) {
      this.markCompleted(requestId, typeof eventOrType === "string" ? eventOrType : eventOrType?.type);
    }
  }

  markCompleted(
    requestId: string,
    eventOrType?: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source"> | EventType
  ): void {
    const request = this.requests.get(requestId);
    if (!request) {
      this.handleFailure(requestId, "unknown_request", {
        stage: "completed",
        eventType: typeof eventOrType === "string" ? eventOrType : eventOrType?.type ?? null
      });
      return;
    }

    if (request.status === "completed") {
      const eventType = typeof eventOrType === "string" ? eventOrType : eventOrType?.type ?? null;
      if (eventType === "data:update") {
        return;
      }

      this.handleFailure(requestId, "duplicate_completion", {
        eventType
      });
      return;
    }

    if (request.status === "failed") {
      return;
    }

    if (request.acknowledgedAt === null) {
      this.handleFailure(requestId, "missing_ack", {
        stage: "completed_without_ack",
        eventType: typeof eventOrType === "string" ? eventOrType : eventOrType?.type ?? null
      });
      return;
    }

    request.status = "completed";
    request.completedAt = Date.now();
    this.clearTimer(request);
    this.recordTrace(
      request,
      "completed",
      typeof eventOrType === "string" ? eventOrType : eventOrType?.type,
      typeof eventOrType === "object"
        ? {
            sessionId: eventOrType.sessionId,
            source: eventOrType.source
          }
        : undefined
    );

    this.logger.info("request completed", {
      requestId,
      latencyMs: request.completedAt - request.createdAt,
      acknowledged: request.acknowledgedAt !== null
    });
    this.evictHistory();
  }

  handleFailure(
    requestId: string,
    reason: RequestFailureReason,
    details?: Record<string, unknown>
  ): void {
    const request = this.requests.get(requestId) ?? null;

    if (request) {
      request.status = "failed";
      this.clearTimer(request);
      this.recordTrace(request, "failed", undefined, {
        reason,
        ...(details ?? {})
      });
    }

    const failure: RequestFailure = {
      requestId,
      reason,
      timestamp: Date.now(),
      request,
      trace: request ? [...request.trace] : []
    };

    this.logger.error("request lifecycle failure", {
      requestId,
      reason,
      trace: failure.trace
    });

    this.onFailure?.(failure);
    this.evictHistory();
  }

  getRequest(requestId: string): ManagedRequest | undefined {
    const request = this.requests.get(requestId);
    if (!request) {
      return undefined;
    }

    return {
      requestId: request.requestId,
      status: request.status,
      createdAt: request.createdAt,
      acknowledgedAt: request.acknowledgedAt,
      completedAt: request.completedAt,
      sessionId: request.sessionId,
      source: request.source,
      expectsResponse: request.expectsResponse,
      trace: [...request.trace]
    };
  }

  getActiveRequests(): ManagedRequest[] {
    return Array.from(this.requests.values())
      .filter((request) => request.status === "pending" || request.status === "acknowledged")
      .map((request) => this.getRequest(request.requestId)!)
      .filter(Boolean);
  }

  getTrace(requestId: string): RequestTraceEntry[] {
    return [...(this.requests.get(requestId)?.trace ?? [])];
  }

  reset(): void {
    for (const request of this.requests.values()) {
      this.clearTimer(request);
    }
    this.requests.clear();
    this.historyOrder.length = 0;
  }

  dispose(): void {
    this.reset();
  }

  private startTimer(requestId: string, timeoutMs: number): NodeJS.Timeout {
    return setTimeout(() => {
      const request = this.requests.get(requestId);
      if (!request || request.status === "completed" || request.status === "failed") {
        return;
      }

      const reason: RequestFailureReason =
        request.acknowledgedAt === null ? "missing_ack" : "missing_response";
      this.handleFailure(requestId, reason, { timeoutMs });
    }, timeoutMs);
  }

  private clearTimer(request: InternalManagedRequest): void {
    if (!request.timer) {
      return;
    }

    clearTimeout(request.timer);
    request.timer = null;
  }

  private recordTrace(
    request: InternalManagedRequest,
    stage: string,
    eventType?: EventType,
    details?: Record<string, unknown>
  ): void {
    request.trace.push({
      stage,
      timestamp: Date.now(),
      eventType,
      details
    });
  }

  private evictHistory(): void {
    while (this.historyOrder.length > this.historyLimit) {
      const oldestRequestId = this.historyOrder.shift();
      if (!oldestRequestId) {
        continue;
      }

      const request = this.requests.get(oldestRequestId);
      if (request && (request.status === "pending" || request.status === "acknowledged")) {
        this.historyOrder.push(oldestRequestId);
        return;
      }

      if (request) {
        this.clearTimer(request);
        this.requests.delete(oldestRequestId);
      }
    }
  }
}
