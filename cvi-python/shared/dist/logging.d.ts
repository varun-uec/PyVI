/**
 * Logging utilities for CVI Python system
 *
 * Responsibilities:
 * - Provide VS Code output channel for structured logging
 * - Support startup logging
 * - Maintain context (extensionId, requestId, sessionId)
 * - Fallback to console when VS Code APIs unavailable
 */
/**
 * Get or create VS Code output channel
 * Returns mock channel if VS Code API not available
 */
export declare function getOutputChannel(): any;
/**
 * Log startup message
 */
export declare function logStartup(extensionId: string, message: string, error?: unknown): void;
/**
 * Log structured message
 */
export declare function logStructured(level: "debug" | "info" | "warn" | "error", message: string, context?: Record<string, unknown>): void;
