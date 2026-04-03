"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getControlHandler = getControlHandler;
exports.registerControlType = registerControlType;
exports.getRegisteredControlTypes = getRegisteredControlTypes;
exports.isControlTypeRegistered = isControlTypeRegistered;
/**
 * Registry mapping control types to their renderers and event behaviors
 * Functions referenced are injected into the webview runtime
 * Extensible for adding new control types
 */
const controlRegistry = {
    button: {
        rendererFunctionName: "renderButton",
        eventBehaviorFunctionName: "getButtonEventPayload",
        cssClass: "button-control",
        emitsValue: false
    },
    display: {
        rendererFunctionName: "renderDisplay",
        eventBehaviorFunctionName: "getDisplayEventPayload",
        cssClass: "display-control",
        emitsValue: false
    },
    toggle: {
        rendererFunctionName: "renderToggle",
        eventBehaviorFunctionName: "getToggleEventPayload",
        cssClass: "toggle-control",
        emitsValue: true
    },
    dropdown: {
        rendererFunctionName: "renderDropdown",
        eventBehaviorFunctionName: "getDropdownEventPayload",
        cssClass: "dropdown-control",
        emitsValue: true
    }
};
/**
 * Retrieves the handler metadata for a control type
 * @param controlType - The type of control (button, display, toggle, dropdown)
 * @returns The ControlHandler metadata
 * @throws Error if control type is not registered
 */
function getControlHandler(controlType) {
    const handler = controlRegistry[controlType];
    if (!handler) {
        throw new Error(`Unknown control type: ${controlType}`);
    }
    return handler;
}
/**
 * Registers a new control type (for future extensibility)
 * @param controlType - The name of the new control type
 * @param handler - The handler with renderer and event behavior function names
 */
function registerControlType(controlType, handler) {
    controlRegistry[controlType] = handler;
}
/**
 * Gets all registered control types
 */
function getRegisteredControlTypes() {
    return Object.keys(controlRegistry);
}
/**
 * Checks if a control type is registered
 */
function isControlTypeRegistered(controlType) {
    return controlType in controlRegistry;
}
exports.default = controlRegistry;
