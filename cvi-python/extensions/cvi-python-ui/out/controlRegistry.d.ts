import { ControlType } from "@cvi-python/shared";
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
declare const controlRegistry: Record<string, ControlHandler>;
/**
 * Retrieves the handler metadata for a control type
 * @param controlType - The type of control (button, display, toggle, dropdown)
 * @returns The ControlHandler metadata
 * @throws Error if control type is not registered
 */
export declare function getControlHandler(controlType: ControlType): ControlHandler;
/**
 * Registers a new control type (for future extensibility)
 * @param controlType - The name of the new control type
 * @param handler - The handler with renderer and event behavior function names
 */
export declare function registerControlType(controlType: string, handler: ControlHandler): void;
/**
 * Gets all registered control types
 */
export declare function getRegisteredControlTypes(): string[];
/**
 * Checks if a control type is registered
 */
export declare function isControlTypeRegistered(controlType: string): boolean;
export default controlRegistry;
