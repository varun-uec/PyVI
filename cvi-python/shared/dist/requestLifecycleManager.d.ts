import { type AppEvent, type EventType } from "./eventTypes";
export type RequestFailureReason = "missing_ack" | "missing_response" | "backend_error" | "duplicate_completion" | "duplicate_registration" | "unknown_request";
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
export declare class RequestLifecycleManager {
    private readonly logger;
    private readonly defaultTimeoutMs;
    private readonly historyLimit;
    private readonly onFailure?;
    private readonly requests;
    private readonly historyOrder;
    constructor(options?: RequestLifecycleManagerOptions);
    registerRequest(requestId: string, options?: RegisterRequestOptions): void;
    markAcknowledged(requestId: string, eventOrType?: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source"> | EventType): void;
    markCompleted(requestId: string, eventOrType?: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source"> | EventType): void;
    handleFailure(requestId: string, reason: RequestFailureReason, details?: Record<string, unknown>): void;
    getRequest(requestId: string): ManagedRequest | undefined;
    getActiveRequests(): ManagedRequest[];
    getTrace(requestId: string): RequestTraceEntry[];
    reset(): void;
    dispose(): void;
    private startTimer;
    private clearTimer;
    private recordTrace;
    private evictHistory;
}
