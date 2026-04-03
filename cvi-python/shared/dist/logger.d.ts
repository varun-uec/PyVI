import { type AppEvent, type EventSource, type EventType } from "./eventTypes";
export type LogLevel = "debug" | "info" | "error";
export interface StructuredLogEntry {
    level: LogLevel;
    module: string;
    message: string;
    timestamp: number;
    type?: EventType;
    requestId?: string | null;
    sessionId?: string | null;
    source?: EventSource;
    details?: Record<string, unknown>;
}
export declare function setDebugMode(enabled: boolean): void;
export declare function isDebugModeEnabled(): boolean;
export declare function logEntry(entry: StructuredLogEntry): void;
export declare function logStructured(level: LogLevel, module: string, message: string, details?: Record<string, unknown>): void;
export declare function logEvent(level: LogLevel, module: string, event: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source">, message: string, details?: Record<string, unknown>): void;
export interface ModuleLogger {
    debug(message: string, details?: Record<string, unknown>): void;
    info(message: string, details?: Record<string, unknown>): void;
    error(message: string, details?: Record<string, unknown>): void;
    event(level: LogLevel, event: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source">, message: string, details?: Record<string, unknown>): void;
}
export declare function createLogger(module: string): ModuleLogger;
