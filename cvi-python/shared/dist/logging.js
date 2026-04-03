"use strict";
/**
 * Logging utilities for CVI Python system
 *
 * Responsibilities:
 * - Provide VS Code output channel for structured logging
 * - Support startup logging
 * - Maintain context (extensionId, requestId, sessionId)
 * - Fallback to console when VS Code APIs unavailable
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOutputChannel = getOutputChannel;
exports.logStartup = logStartup;
exports.logStructured = logStructured;
const constants_1 = require("./constants");
let outputChannel = null;
/**
 * Get or create VS Code output channel
 * Returns mock channel if VS Code API not available
 */
function getOutputChannel() {
    if (outputChannel) {
        return outputChannel;
    }
    try {
        // Try to get VSCode module
        const vscode = require("vscode");
        outputChannel = vscode.window.createOutputChannel("CVI Python");
        console.error("[CVI-LOGGING] Using real VS Code output channel");
        return outputChannel;
    }
    catch {
        // Running outside VS Code (e.g., tests) or VS Code API unavailable
        console.error("[CVI-LOGGING] VS Code API unavailable, using mock output channel");
        outputChannel = getMockOutputChannel();
        return outputChannel;
    }
}
/**
 * Mock output channel for testing environments / VS Code API failures
 * Falls back to console.error and console.log
 */
function getMockOutputChannel() {
    return {
        isMockOutputChannel: true,
        appendLine(message) {
            // Always log to console as fallback
            console.error(message);
        },
        show(preserveFocus) {
            // No-op for mock
        },
        dispose() {
            // No-op for mock
        }
    };
}
/**
 * Log startup message
 */
function logStartup(extensionId, message, error) {
    const channel = getOutputChannel();
    const timestamp = new Date().toISOString();
    let output = `[${timestamp}] ${constants_1.LOG_PREFIX} [${extensionId}] ${message}`;
    if (error) {
        const errorStr = error instanceof Error ? error.message : String(error);
        output += ` - Error: ${errorStr}`;
    }
    channel.appendLine(output);
    // Also log to console as backup
    console.error(output);
}
/**
 * Log structured message
 */
function logStructured(level, message, context) {
    const channel = getOutputChannel();
    const timestamp = new Date().toISOString();
    const levelMap = { debug: "DEBUG", info: "INFO", warn: "WARN", error: "ERROR" };
    let output = `[${timestamp}] ${constants_1.LOG_PREFIX} [${levelMap[level]}] ${message}`;
    if (context) {
        output += ` ${JSON.stringify(context)}`;
    }
    channel.appendLine(output);
    // Also log to console as backup
    if (level === "error" || level === "warn") {
        console.error(output);
    }
    else {
        console.log(output);
    }
}
