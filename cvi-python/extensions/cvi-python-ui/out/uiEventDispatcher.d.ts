/**
 * UI Event Dispatcher
 *
 * Provides a standard interface for all UI controls to emit events
 * Ensures consistent event structure across the application
 *
 * Flow:
 * 1. Control calls dispatch(action, eventData)
 * 2. Dispatcher creates uuid for requestId
 * 3. Formats event as { type, requestId, payload }
 * 4. Posts to extension via webview.postMessage()
 * 5. Extension creates AppEvent and publishes to eventBus
 */
/**
 * Structure of events dispatched from UI to extension
 * This is the intermediate format before AppEvent transformation
 */
export interface UIEvent {
    type: "ui:click" | "ui:input" | "ui:change";
    requestId: string;
    payload: {
        action: string;
        [key: string]: unknown;
    };
}
/**
 * Dispatches a UI event to the extension
 * All controls should use this function to emit events
 *
 * @param eventType - Type of event (ui:click, ui:input, ui:change)
 * @param action - The action emitted by the control
 * @param additionalPayload - Optional extra data (e.g., { value, selectedOption })
 *
 * @example
 * // Button click
 * dispatchUIEvent("ui:click", "read_voltage");
 *
 * @example
 * // Toggle change
 * dispatchUIEvent("ui:click", "power_enabled", { value: true });
 *
 * @example
 * // Dropdown selection
 * dispatchUIEvent("ui:click", "range_select", { value: "10V" });
 */
export declare function dispatchUIEvent(eventType: "ui:click" | "ui:input" | "ui:change", action: string, additionalPayload?: Record<string, unknown>): void;
/**
 * Helper: Dispatch a click event from a button or clickable control
 */
export declare function dispatchButtonClick(action: string): void;
/**
 * Helper: Dispatch a value change from a toggle or input
 */
export declare function dispatchValueChange(action: string, value: unknown, eventType?: "ui:click" | "ui:input" | "ui:change"): void;
/**
 * Helper: Dispatch selection change from dropdown
 */
export declare function dispatchSelection(action: string, value: string): void;
/**
 * Event listener factory
 * Used to attach event handlers to DOM elements
 *
 * @example
 * const clickHandler = createClickHandler("read_voltage");
 * button.addEventListener("click", clickHandler);
 */
export declare function createClickHandler(action: string): () => void;
/**
 * Event listener factory for change events with value
 *
 * @example
 * const changeHandler = createChangeHandler("power_toggle");
 * toggle.addEventListener("change", changeHandler);
 */
export declare function createChangeHandler(action: string): (e: Event) => void;
/**
 * Batch dispatcher for multiple events
 * Useful for complex interactions that emit multiple events
 *
 * @example
 * const batch = new BatchEventDispatcher();
 * batch.add("read_voltage");
 * batch.add("status_display", { value: "ready" });
 * batch.dispatch(); // Sends all events
 */
export declare class BatchEventDispatcher {
    private events;
    add(action: string, additionalPayload?: Record<string, unknown>, eventType?: "ui:click" | "ui:input" | "ui:change"): this;
    dispatch(): void;
    clear(): void;
    get length(): number;
}
export declare function subscribeToUIEvents(listener: (event: UIEvent) => void): () => void;
/**
 * Debug mode: Log all dispatched events to console
 */
export declare function enableUIEventDebugLogging(): void;
declare const _default: {
    dispatchUIEvent: typeof dispatchUIEvent;
    dispatchButtonClick: typeof dispatchButtonClick;
    dispatchValueChange: typeof dispatchValueChange;
    dispatchSelection: typeof dispatchSelection;
    createClickHandler: typeof createClickHandler;
    createChangeHandler: typeof createChangeHandler;
    BatchEventDispatcher: typeof BatchEventDispatcher;
    subscribeToUIEvents: typeof subscribeToUIEvents;
    enableUIEventDebugLogging: typeof enableUIEventDebugLogging;
};
export default _default;
