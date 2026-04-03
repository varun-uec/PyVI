"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setDebugMode = setDebugMode;
exports.isDebugModeEnabled = isDebugModeEnabled;
exports.logEntry = logEntry;
exports.logStructured = logStructured;
exports.logEvent = logEvent;
exports.createLogger = createLogger;
const logging_1 = require("./logging");
let debugModeEnabled = process.env.CVI_DEBUG === "1";
function setDebugMode(enabled) {
    debugModeEnabled = enabled;
}
function isDebugModeEnabled() {
    return debugModeEnabled;
}
function writeConsole(entry) {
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
function logEntry(entry) {
    if (entry.level === "debug" && !debugModeEnabled) {
        return;
    }
    const outputChannel = (0, logging_1.getOutputChannel)();
    outputChannel.appendLine(JSON.stringify(entry));
    if (!outputChannel?.isMockOutputChannel) {
        writeConsole(entry);
    }
}
function logStructured(level, module, message, details) {
    logEntry({
        level,
        module,
        message,
        timestamp: Date.now(),
        details
    });
}
function logEvent(level, module, event, message, details) {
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
function createLogger(module) {
    return {
        debug(message, details) {
            logStructured("debug", module, message, details);
        },
        info(message, details) {
            logStructured("info", module, message, details);
        },
        error(message, details) {
            logStructured("error", module, message, details);
        },
        event(level, event, message, details) {
            logEvent(level, module, event, message, details);
        }
    };
}
