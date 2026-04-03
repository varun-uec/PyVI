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
 * Generates a UUID v4
 * Used for requestId to track event correlation
 */
function generateUUID(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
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
export function dispatchUIEvent(
  eventType: "ui:click" | "ui:input" | "ui:change",
  action: string,
  additionalPayload?: Record<string, unknown>
): void {
  const uiEvent: UIEvent = {
    type: eventType,
    requestId: generateUUID(),
    payload: {
      action,
      ...additionalPayload
    }
  };

  // Post to extension through webview
  try {
    notifyLocalListeners(uiEvent);
    (window as any).acquireVsCodeApi?.().postMessage(uiEvent);
  } catch (error) {
    console.error("Failed to dispatch UI event", { eventType, action, error });
  }
}

/**
 * Helper: Dispatch a click event from a button or clickable control
 */
export function dispatchButtonClick(action: string): void {
  dispatchUIEvent("ui:click", action);
}

/**
 * Helper: Dispatch a value change from a toggle or input
 */
export function dispatchValueChange(
  action: string,
  value: unknown,
  eventType: "ui:click" | "ui:input" | "ui:change" = "ui:click"
): void {
  dispatchUIEvent(eventType, action, { value });
}

/**
 * Helper: Dispatch selection change from dropdown
 */
export function dispatchSelection(action: string, value: string): void {
  dispatchUIEvent("ui:click", action, { value });
}

/**
 * Event listener factory
 * Used to attach event handlers to DOM elements
 * 
 * @example
 * const clickHandler = createClickHandler("read_voltage");
 * button.addEventListener("click", clickHandler);
 */
export function createClickHandler(action: string): () => void {
  return () => {
    dispatchButtonClick(action);
  };
}

/**
 * Event listener factory for change events with value
 * 
 * @example
 * const changeHandler = createChangeHandler("power_toggle");
 * toggle.addEventListener("change", changeHandler);
 */
export function createChangeHandler(action: string): (e: Event) => void {
  return (e: Event) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement | null;
    if (!target) return;

    const value = target instanceof HTMLSelectElement ? target.value : target.checked;
    dispatchValueChange(action, value, "ui:change");
  };
}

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
export class BatchEventDispatcher {
  private events: Array<{
    eventType: "ui:click" | "ui:input" | "ui:change";
    action: string;
    payload?: Record<string, unknown>;
  }> = [];

  add(
    action: string,
    additionalPayload?: Record<string, unknown>,
    eventType: "ui:click" | "ui:input" | "ui:change" = "ui:click"
  ): this {
    this.events.push({ eventType, action, payload: additionalPayload });
    return this;
  }

  dispatch(): void {
    for (const event of this.events) {
      dispatchUIEvent(event.eventType, event.action, event.payload);
    }
    this.events = [];
  }

  clear(): void {
    this.events = [];
  }

  get length(): number {
    return this.events.length;
  }
}

/**
 * Event subscription helper
 * Allows listening to events before they're dispatched
 * Useful for testing and debugging
 */
const localListeners: Set<(event: UIEvent) => void> = new Set();

export function subscribeToUIEvents(listener: (event: UIEvent) => void): () => void {
  localListeners.add(listener);
  return () => {
    localListeners.delete(listener);
  };
}

/**
 * Internal: Notify local listeners (for debugging/testing)
 */
function notifyLocalListeners(event: UIEvent): void {
  for (const listener of localListeners) {
    try {
      listener(event);
    } catch (error) {
      console.error("Error in UI event listener", error);
    }
  }
}

/**
 * Debug mode: Log all dispatched events to console
 */
export function enableUIEventDebugLogging(): void {
  subscribeToUIEvents((event) => {
    console.debug("[UIEvent]", event);
  });
}

export default {
  dispatchUIEvent,
  dispatchButtonClick,
  dispatchValueChange,
  dispatchSelection,
  createClickHandler,
  createChangeHandler,
  BatchEventDispatcher,
  subscribeToUIEvents,
  enableUIEventDebugLogging
};
