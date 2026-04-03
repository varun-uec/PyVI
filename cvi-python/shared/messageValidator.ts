import {
  AppEvent,
  validateEvent,
  LOG_PREFIX
} from "./index";

export type MessageSource = "backend" | "ui" | "stdin" | "stdout";

export interface ValidationResult {
  success: boolean;
  event: AppEvent | null;
  error: string | null;
}

export interface StrictValidationResult {
  success: boolean;
  event: AppEvent | null;
  errors: string[];
  rawPayload?: Record<string, unknown>;
}

/**
 * Validates a message from an external source (backend or UI).
 * 
 * Responsibilities:
 * - Parse raw message (JSON)
 * - Validate against event schema
 * - Log structured errors with requestId and sessionId context
 * - Discard invalid messages gracefully
 * 
 * @param rawMessage Raw message string to validate
 * @param source Origin of the message ("backend" or "ui")
 * @returns ValidationResult with event or error details
 */
export function validateMessage(
  rawMessage: string,
  source: MessageSource
): ValidationResult {
  // Skip empty messages
  if (!rawMessage || rawMessage.trim().length === 0) {
    return {
      success: false,
      event: null,
      error: "Empty message"
    };
  }

  // Parse JSON
  let parsedMessage: unknown;
  try {
    parsedMessage = JSON.parse(rawMessage);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown parsing error";
    console.error(`${LOG_PREFIX} messageValidator: invalid JSON from ${source}`, {
      type: "unknown",
      requestId: null,
      sessionId: null,
      source,
      error: errorMessage,
      rawMessage: rawMessage.substring(0, 200) // Truncate for logging
    });
    return {
      success: false,
      event: null,
      error: `JSON parse error: ${errorMessage}`
    };
  }

  // Validate event schema
  try {
    validateEvent(parsedMessage);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown validation error";
    
    // Extract context from parsed message if possible
    const requestId = (parsedMessage as any)?.requestId ?? null;
    const sessionId = (parsedMessage as any)?.sessionId ?? null;
    const type = (parsedMessage as any)?.type ?? "unknown";
    
    console.error(`${LOG_PREFIX} messageValidator: invalid event schema from ${source}`, {
      type,
      requestId,
      sessionId,
      source,
      error: errorMessage
    });
    
    return {
      success: false,
      event: null,
      error: `Schema validation error: ${errorMessage}`
    };
  }

  // Event is valid
  const event = parsedMessage as AppEvent;
  console.debug(`${LOG_PREFIX} messageValidator: valid event from ${source}`, {
    type: event.type,
    requestId: event.requestId,
    sessionId: event.sessionId,
    source
  });

  return {
    success: true,
    event,
    error: null
  };
}

/**
 * Convenience function for validating backend messages.
 * Wraps validateMessage with source="backend".
 */
export function validateBackendMessage(rawMessage: string): ValidationResult {
  return validateMessage(rawMessage, "backend");
}

/**
 * Convenience function for validating UI messages.
 * Wraps validateMessage with source="ui".
 */
export function validateUIMessage(rawMessage: string): ValidationResult {
  return validateMessage(rawMessage, "ui");
}
