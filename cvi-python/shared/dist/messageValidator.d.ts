import { AppEvent } from "./index";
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
export declare function validateMessage(rawMessage: string, source: MessageSource): ValidationResult;
/**
 * Convenience function for validating backend messages.
 * Wraps validateMessage with source="backend".
 */
export declare function validateBackendMessage(rawMessage: string): ValidationResult;
/**
 * Convenience function for validating UI messages.
 * Wraps validateMessage with source="ui".
 */
export declare function validateUIMessage(rawMessage: string): ValidationResult;
