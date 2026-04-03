"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SYSTEM_ERROR_EXAMPLE = exports.SYSTEM_ACK_EXAMPLE = exports.DATA_UPDATE_EXAMPLE = exports.UI_CLICK_EXAMPLE = void 0;
exports.validateEvent = validateEvent;
exports.createEvent = createEvent;
const constants_1 = require("./constants");
exports.UI_CLICK_EXAMPLE = {
    type: "ui:click",
    source: constants_1.EXTENSION_IDS.ui,
    sessionId: "session-1",
    requestId: "request-1",
    timestamp: 1700000000000,
    version: constants_1.EVENT_VERSION,
    payload: {
        action: "read_voltage"
    }
};
exports.DATA_UPDATE_EXAMPLE = {
    type: "data:update",
    source: constants_1.EXTENSION_IDS.data,
    sessionId: "session-1",
    requestId: "request-1",
    timestamp: 1700000000001,
    version: constants_1.EVENT_VERSION,
    payload: {
        topics: ["workspace.symbols"],
        binding: "statusLabel",
        value: "Idle",
        data: {
            statusLabel: "Idle",
            statusIndicator: "idle",
            isStreaming: false
        }
    }
};
exports.SYSTEM_ACK_EXAMPLE = {
    type: "system:ack",
    source: constants_1.EXTENSION_IDS.backend,
    sessionId: "session-1",
    requestId: "request-1",
    timestamp: 1700000000002,
    version: constants_1.EVENT_VERSION,
    payload: {
        acknowledgedType: "session:start"
    }
};
exports.SYSTEM_ERROR_EXAMPLE = {
    type: "system:error",
    source: constants_1.EXTENSION_IDS.backend,
    sessionId: "session-1",
    requestId: "request-1",
    timestamp: 1700000000003,
    version: constants_1.EVENT_VERSION,
    payload: {
        error: "Action execution failed",
        details: "action=read_voltage"
    }
};
function isObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isStringOrNull(value) {
    return typeof value === "string" || value === null;
}
function isStringArray(value) {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
}
function isEventSource(value) {
    return (value === constants_1.EXTENSION_IDS.ui ||
        value === constants_1.EXTENSION_IDS.core ||
        value === constants_1.EXTENSION_IDS.data ||
        value === constants_1.EXTENSION_IDS.backend);
}
function isEventType(value) {
    return (value === "system:ready" ||
        value === "system:ack" ||
        value === "system:error" ||
        value === "session:start" ||
        value === "session:stop" ||
        value === "ui:mount" ||
        value === "ui:subscribe" ||
        value === "ui:click" ||
        value === "data:update" ||
        value === "instrument:load" ||
        value === "instrument:status");
}
function validateBaseEvent(event) {
    if (!isObject(event)) {
        throw new Error("Invalid event: event must be an object.");
    }
    if (typeof event.type !== "string" || event.type.length === 0) {
        throw new Error("Invalid event: type must be a non-empty string.");
    }
    if (!isEventSource(event.source)) {
        throw new Error("Invalid event: source must be CVI_UI, CVI_CORE, CVI_DATA, or CVI_BACKEND.");
    }
    if (!isStringOrNull(event.sessionId)) {
        throw new Error("Invalid event: sessionId must be a string or null.");
    }
    if (!isStringOrNull(event.requestId)) {
        throw new Error("Invalid event: requestId must be a string or null.");
    }
    if (typeof event.timestamp !== "number" || !Number.isFinite(event.timestamp)) {
        throw new Error("Invalid event: timestamp must be a finite number.");
    }
    if (typeof event.version !== "number" || !Number.isInteger(event.version)) {
        throw new Error("Invalid event: version must be an integer.");
    }
    if (!isObject(event.payload)) {
        throw new Error("Invalid event: payload must be an object.");
    }
}
function validateTypedEvent(event) {
    if (!isEventType(event.type)) {
        throw new Error("Invalid event: unsupported type.");
    }
    switch (event.type) {
        case "system:ready":
            if (event.source !== constants_1.EXTENSION_IDS.backend) {
                throw new Error("Invalid event: system:ready must come from CVI_BACKEND.");
            }
            return;
        case "system:ack":
            if (event.source !== constants_1.EXTENSION_IDS.backend) {
                throw new Error("Invalid event: system:ack must come from CVI_BACKEND.");
            }
            if (!isEventType(event.payload.acknowledgedType)) {
                throw new Error("Invalid event: system:ack requires a valid acknowledgedType.");
            }
            return;
        case "system:error":
            if (event.source !== constants_1.EXTENSION_IDS.backend) {
                throw new Error("Invalid event: system:error must come from CVI_BACKEND.");
            }
            if (typeof event.payload.error !== "string" || event.payload.error.length === 0) {
                throw new Error("Invalid event: system:error requires a non-empty error message.");
            }
            if (typeof event.payload.details !== "undefined" &&
                typeof event.payload.details !== "string") {
                throw new Error("Invalid event: system:error details must be a string.");
            }
            return;
        case "session:start":
            if (event.source !== constants_1.EXTENSION_IDS.core) {
                throw new Error("Invalid event: session:start must come from CVI_CORE.");
            }
            if (typeof event.payload.ui !== "string" || event.payload.ui.length === 0) {
                throw new Error("Invalid event: session:start requires a non-empty ui path.");
            }
            if (typeof event.payload.entry !== "string" || event.payload.entry.length === 0) {
                throw new Error("Invalid event: session:start requires a non-empty entry path.");
            }
            if (!Array.isArray(event.payload.instruments) ||
                !event.payload.instruments.every((instrument) => isObject(instrument) &&
                    typeof instrument.id === "string" &&
                    instrument.id.length > 0 &&
                    typeof instrument.resource === "string" &&
                    instrument.resource.length > 0)) {
                throw new Error("Invalid event: session:start requires instruments with id/resource.");
            }
            if (typeof event.payload.trigger !== "undefined" &&
                event.payload.trigger !== "user") {
                throw new Error("Invalid event: session:start trigger must be user when provided.");
            }
            return;
        case "session:stop":
            if (event.source !== constants_1.EXTENSION_IDS.core) {
                throw new Error("Invalid event: session:stop must come from CVI_CORE.");
            }
            return;
        case "ui:mount":
            if (event.source !== constants_1.EXTENSION_IDS.ui) {
                throw new Error("Invalid event: ui:mount must come from CVI_UI.");
            }
            if (typeof event.payload.viewId !== "string" || event.payload.viewId.length === 0) {
                throw new Error("Invalid event: ui:mount requires a non-empty viewId.");
            }
            return;
        case "ui:subscribe":
            if (event.source !== constants_1.EXTENSION_IDS.ui) {
                throw new Error("Invalid event: ui:subscribe must come from CVI_UI.");
            }
            if (!isStringArray(event.payload.topics)) {
                throw new Error("Invalid event: ui:subscribe requires topics as string array.");
            }
            return;
        case "ui:click":
            if (event.source !== constants_1.EXTENSION_IDS.ui) {
                throw new Error("Invalid event: ui:click must come from CVI_UI.");
            }
            if (typeof event.payload.action !== "string" || event.payload.action.length === 0) {
                throw new Error("Invalid event: ui:click requires a non-empty action.");
            }
            if (typeof event.payload.panelId !== "undefined" &&
                (typeof event.payload.panelId !== "string" || event.payload.panelId.length === 0)) {
                throw new Error("Invalid event: ui:click panelId must be a non-empty string when provided.");
            }
            return;
        case "data:update":
            if (event.source !== constants_1.EXTENSION_IDS.data) {
                throw new Error("Invalid event: data:update must come from CVI_DATA.");
            }
            if (!isStringArray(event.payload.topics)) {
                throw new Error("Invalid event: data:update requires topics as string array.");
            }
            if (typeof event.payload.binding !== "undefined" &&
                typeof event.payload.binding !== "string") {
                throw new Error("Invalid event: data:update binding must be a string when provided.");
            }
            if (typeof event.payload.data !== "undefined" && !isObject(event.payload.data)) {
                throw new Error("Invalid event: data:update data payload must be an object.");
            }
            return;
        case "instrument:load":
            if (event.source !== constants_1.EXTENSION_IDS.backend) {
                throw new Error("Invalid event: instrument:load must come from CVI_BACKEND.");
            }
            if (typeof event.payload.instrumentId !== "string" ||
                event.payload.instrumentId.length === 0) {
                throw new Error("Invalid event: instrument:load requires a non-empty instrumentId.");
            }
            return;
        case "instrument:status":
            if (event.source !== constants_1.EXTENSION_IDS.backend) {
                throw new Error("Invalid event: instrument:status must come from CVI_BACKEND.");
            }
            if (typeof event.payload.instrumentId !== "string" ||
                event.payload.instrumentId.length === 0) {
                throw new Error("Invalid event: instrument:status requires a non-empty instrumentId.");
            }
            if (event.payload.status !== "connected" &&
                event.payload.status !== "disconnected" &&
                event.payload.status !== "error") {
                throw new Error("Invalid event: instrument:status requires connected, disconnected, or error.");
            }
            if (typeof event.payload.details !== "undefined" &&
                typeof event.payload.details !== "string") {
                throw new Error("Invalid event: instrument:status details must be a string.");
            }
            return;
    }
}
function validateEvent(event) {
    validateBaseEvent(event);
    validateTypedEvent(event);
}
function createEvent(type, source, payload, requestId = null, sessionId = null) {
    const event = {
        type,
        source,
        sessionId,
        requestId,
        timestamp: Date.now(),
        version: constants_1.EVENT_VERSION,
        payload
    };
    validateEvent(event);
    return event;
}
