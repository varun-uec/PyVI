"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateMessage = validateMessage;
exports.validateBackendMessage = validateBackendMessage;
exports.validateUIMessage = validateUIMessage;
const index_1 = require("./index");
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
function validateMessage(rawMessage, source) {
    // Skip empty messages
    if (!rawMessage || rawMessage.trim().length === 0) {
        return {
            success: false,
            event: null,
            error: "Empty message"
        };
    }
    // Parse JSON
    let parsedMessage;
    try {
        parsedMessage = JSON.parse(rawMessage);
    }
    catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown parsing error";
        console.error(`${index_1.LOG_PREFIX} messageValidator: invalid JSON from ${source}`, {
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
        (0, index_1.validateEvent)(parsedMessage);
    }
    catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown validation error";
        // Extract context from parsed message if possible
        const requestId = parsedMessage?.requestId ?? null;
        const sessionId = parsedMessage?.sessionId ?? null;
        const type = parsedMessage?.type ?? "unknown";
        console.error(`${index_1.LOG_PREFIX} messageValidator: invalid event schema from ${source}`, {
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
    const event = parsedMessage;
    console.debug(`${index_1.LOG_PREFIX} messageValidator: valid event from ${source}`, {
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
function validateBackendMessage(rawMessage) {
    return validateMessage(rawMessage, "backend");
}
/**
 * Convenience function for validating UI messages.
 * Wraps validateMessage with source="ui".
 */
function validateUIMessage(rawMessage) {
    return validateMessage(rawMessage, "ui");
}
