import {
  type AppEvent,
  type EventSource,
  type EventType,
} from "./eventTypes";
import { getOutputChannel } from "./logging";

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

let debugModeEnabled = process.env.CVI_DEBUG === "1";

export function setDebugMode(enabled: boolean): void {
  debugModeEnabled = enabled;
}

export function isDebugModeEnabled(): boolean {
  return debugModeEnabled;
}

function writeConsole(entry: StructuredLogEntry): void {
  const serialized = JSON.stringify(entry);

  switch (entry.level) {
    case "error":
      console.error(serialized);
      return;
    case "info":
      console.info(serialized);
      return;
    default:
      console.debug(serialized);
  }
}

export function logEntry(entry: StructuredLogEntry): void {
  if (entry.level === "debug" && !debugModeEnabled) {
    return;
  }

  const outputChannel = getOutputChannel();
  outputChannel.appendLine(JSON.stringify(entry));
  if (!outputChannel?.isMockOutputChannel) {
    writeConsole(entry);
  }
}

export function logStructured(
  level: LogLevel,
  module: string,
  message: string,
  details?: Record<string, unknown>
): void {
  logEntry({
    level,
    module,
    message,
    timestamp: Date.now(),
    details
  });
}

export function logEvent(
  level: LogLevel,
  module: string,
  event: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source">,
  message: string,
  details?: Record<string, unknown>
): void {
  logEntry({
    level,
    module,
    message,
    timestamp: Date.now(),
    type: event.type,
    requestId: event.requestId,
    sessionId: event.sessionId,
    source: event.source,
    details
  });
}

export interface ModuleLogger {
  debug(message: string, details?: Record<string, unknown>): void;
  info(message: string, details?: Record<string, unknown>): void;
  error(message: string, details?: Record<string, unknown>): void;
  event(
    level: LogLevel,
    event: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source">,
    message: string,
    details?: Record<string, unknown>
  ): void;
}

export function createLogger(module: string): ModuleLogger {
  return {
    debug(message: string, details?: Record<string, unknown>): void {
      logStructured("debug", module, message, details);
    },
    info(message: string, details?: Record<string, unknown>): void {
      logStructured("info", module, message, details);
    },
    error(message: string, details?: Record<string, unknown>): void {
      logStructured("error", module, message, details);
    },
    event(
      level: LogLevel,
      event: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source">,
      message: string,
      details?: Record<string, unknown>
    ): void {
      logEvent(level, module, event, message, details);
    }
  };
}
