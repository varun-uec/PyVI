import { Control, ControlType } from "@cvi-python/shared";

/**
 * Defines how a control is rendered and what events it emits
 * Handler names reference functions in the webview runtime context
 */
export interface ControlHandler {
  /**
   * Name of the renderer function in webview runtime
   * (e.g., "renderButton", "renderDisplay")
   */
  rendererFunctionName: string;

  /**
   * Name of the event behavior handler in webview runtime
   * (e.g., "getButtonEventPayload", "getDisplayEventPayload")
   */
  eventBehaviorFunctionName: string;

  /**
   * CSS class name for styling
   */
  cssClass: string;

  /**
   * Whether this control type emits value changes
   */
  emitsValue: boolean;
}

/**
 * Registry mapping control types to their renderers and event behaviors
 * Functions referenced are injected into the webview runtime
 * Extensible for adding new control types
 */
const controlRegistry: Record<string, ControlHandler> = {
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
export function getControlHandler(controlType: ControlType): ControlHandler {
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
export function registerControlType(controlType: string, handler: ControlHandler): void {
  controlRegistry[controlType] = handler;
}

/**
 * Gets all registered control types
 */
export function getRegisteredControlTypes(): string[] {
  return Object.keys(controlRegistry);
}

/**
 * Checks if a control type is registered
 */
export function isControlTypeRegistered(controlType: string): boolean {
  return controlType in controlRegistry;
}

export default controlRegistry;
