"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequestLifecycleManager = void 0;
const logger_1 = require("./logger");
class RequestLifecycleManager {
    constructor(options = {}) {
        this.requests = new Map();
        this.historyOrder = [];
        this.logger = (0, logger_1.createLogger)(options.module ?? "REQUEST_LIFECYCLE");
        this.defaultTimeoutMs = options.defaultTimeoutMs ?? 5000;
        this.historyLimit = options.historyLimit ?? 500;
        this.onFailure = options.onFailure;
    }
    registerRequest(requestId, options = {}) {
        if (this.requests.has(requestId)) {
            this.handleFailure(requestId, "duplicate_registration", {
                eventType: options.eventType ?? null,
                details: options.details ?? null
            });
            return;
        }
        const request = {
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
    markAcknowledged(requestId, eventOrType) {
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
        this.recordTrace(request, "acknowledged", typeof eventOrType === "string" ? eventOrType : eventOrType?.type, typeof eventOrType === "object"
            ? {
                sessionId: eventOrType.sessionId,
                source: eventOrType.source
            }
            : undefined);
        if (!request.expectsResponse) {
            this.markCompleted(requestId, typeof eventOrType === "string" ? eventOrType : eventOrType?.type);
        }
    }
    markCompleted(requestId, eventOrType) {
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
        this.recordTrace(request, "completed", typeof eventOrType === "string" ? eventOrType : eventOrType?.type, typeof eventOrType === "object"
            ? {
                sessionId: eventOrType.sessionId,
                source: eventOrType.source
            }
            : undefined);
        this.logger.info("request completed", {
            requestId,
            latencyMs: request.completedAt - request.createdAt,
            acknowledged: request.acknowledgedAt !== null
        });
        this.evictHistory();
    }
    handleFailure(requestId, reason, details) {
        const request = this.requests.get(requestId) ?? null;
        if (request) {
            request.status = "failed";
            this.clearTimer(request);
            this.recordTrace(request, "failed", undefined, {
                reason,
                ...(details ?? {})
            });
        }
        const failure = {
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
    getRequest(requestId) {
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
    getActiveRequests() {
        return Array.from(this.requests.values())
            .filter((request) => request.status === "pending" || request.status === "acknowledged")
            .map((request) => this.getRequest(request.requestId))
            .filter(Boolean);
    }
    getTrace(requestId) {
        return [...(this.requests.get(requestId)?.trace ?? [])];
    }
    reset() {
        for (const request of this.requests.values()) {
            this.clearTimer(request);
        }
        this.requests.clear();
        this.historyOrder.length = 0;
    }
    dispose() {
        this.reset();
    }
    startTimer(requestId, timeoutMs) {
        return setTimeout(() => {
            const request = this.requests.get(requestId);
            if (!request || request.status === "completed" || request.status === "failed") {
                return;
            }
            const reason = request.acknowledgedAt === null ? "missing_ack" : "missing_response";
            this.handleFailure(requestId, reason, { timeoutMs });
        }, timeoutMs);
    }
    clearTimer(request) {
        if (!request.timer) {
            return;
        }
        clearTimeout(request.timer);
        request.timer = null;
    }
    recordTrace(request, stage, eventType, details) {
        request.trace.push({
            stage,
            timestamp: Date.now(),
            eventType,
            details
        });
    }
    evictHistory() {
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
exports.RequestLifecycleManager = RequestLifecycleManager;
