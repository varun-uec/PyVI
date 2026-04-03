import { AppEvent } from "@cvi-python/shared";

/**
 * Represents the state of a single control
 */
export interface ControlState {
  value: unknown;
  lastUpdated: number;
}

/**
 * Request status during lifecycle
 */
export type RequestStatus = "pending" | "acknowledged" | "completed" | "failed";

/**
 * Represents the state of a single request
 */
export interface RequestState {
  requestId: string;
  status: RequestStatus;
  sessionId: string | null;
  createdAt: number;
  acknowledgedAt: number | null;
  completedAt: number | null;
  failureReason?: string;
}

/**
 * Complete UI state structure
 * Single source of truth for all control values and request states
 */
export interface UIState {
  /**
   * Map of control ID -> control state
   * Only updated via data:update events
   */
  controls: Record<string, ControlState>;
  /**
   * Map of requestId -> request state
   * Tracks lifecycle: pending → acknowledged → completed/failed
   */
  requests: Record<string, RequestState>;
}

/**
 * Type for state change listeners
 */
export type StateChangeListener = (
  newState: UIState,
  changedControlIds: string[],
  changedRequestIds: string[]
) => void;

/**
 * UI State Store
 * 
 * Manages all control state and request lifecycle with strict immutability constraints:
 * - Control state ONLY changes via updateFromDataEvent()
 * - Request state changes via markRequestPending/acknowledged/completed/failed()
 * - UI sends events but does not update state directly
 * - All mutations are tracked and notify listeners
 * - Changes marked with timestamps for reactivity
 * 
 * Request Lifecycle: pending → acknowledged → completed/failed
 * This enforces unidirectional data flow:
 * UI Action → emit event (pending) → backend ack (acknowledged) → result (completed) → re-render with loading states
 */
class UIStateStore {
  private state: UIState = {
    controls: {},
    requests: {}
  };

  private listeners: Set<StateChangeListener> = new Set();

  /**
   * Gets a read-only snapshot of current state
   * TypeScript users cannot mutate this directly
   */
  getState(): Readonly<UIState> {
    return Object.freeze({
      controls: Object.freeze({ ...this.state.controls }),
      requests: Object.freeze({ ...this.state.requests })
    });
  }

  /**
   * Gets the value of a specific control
   * @param controlId - The control ID
   * @returns The current control value, or undefined if control not in state
   */
  getControlValue(controlId: string): unknown {
    return this.state.controls[controlId]?.value;
  }

  /**
   * Get all control values as a plain object
   * Useful for debugging and form serialization
   */
  getAllControlValues(): Record<string, unknown> {
    const values: Record<string, unknown> = {};
    for (const [id, control] of Object.entries(this.state.controls)) {
      values[id] = control.value;
    }
    return values;
  }

  /**
   * Get a request state by requestId
   * @param requestId - The request ID
   * @returns The request state or undefined if not tracked
   */
  getRequestState(requestId: string): RequestState | undefined {
    return this.state.requests[requestId];
  }

  /**
   * Check if a request is pending (waiting for acknowledgment or completion)
   * @param requestId - The request ID
   * @returns true if request is pending or acknowledged, false otherwise
   */
  isRequestLoading(requestId: string): boolean {
    const req = this.state.requests[requestId];
    return req !== undefined && (req.status === "pending" || req.status === "acknowledged");
  }

  /**
   * Get all pending requests
   * Useful for showing loading UI for in-flight requests
   */
  getPendingRequests(): RequestState[] {
    return Object.values(this.state.requests).filter(
      (req) => req.status === "pending" || req.status === "acknowledged"
    );
  }

  /**
   * Mark a request as pending (when UI action is emitted)
   * @param requestId - The request ID
   * @param sessionId - The session ID (optional)
   */
  markRequestPending(requestId: string, sessionId: string | null = null): void {
    const existing = this.state.requests[requestId];
    if (existing && (existing.status === "completed" || existing.status === "failed")) {
      // Don't override completed/failed requests
      return;
    }

    this.state.requests[requestId] = {
      requestId,
      status: "pending",
      sessionId,
      createdAt: Date.now(),
      acknowledgedAt: null,
      completedAt: null
    };

    this.notifyListeners([], [requestId]);
  }

  /**
   * Mark a request as acknowledged (when system:ack is received)
   * @param requestId - The request ID
   */
  markRequestAcknowledged(requestId: string): void {
    const req = this.state.requests[requestId];
    if (!req || req.status === "failed") {
      return;
    }

    req.status = "acknowledged";
    req.acknowledgedAt = Date.now();

    this.notifyListeners([], [requestId]);
  }

  /**
   * Mark a request as completed (when data:update or final response received)
   * @param requestId - The request ID
   */
  markRequestCompleted(requestId: string): void {
    const req = this.state.requests[requestId];
    if (!req) {
      return;
    }

    req.status = "completed";
    req.completedAt = Date.now();

    this.notifyListeners([], [requestId]);
  }

  /**
   * Mark a request as failed
   * @param requestId - The request ID
   * @param reason - Failure reason
   */
  markRequestFailed(requestId: string, reason: string): void {
    const req = this.state.requests[requestId];
    if (!req) {
      // Create failed request entry even if not previously tracked
      this.state.requests[requestId] = {
        requestId,
        status: "failed",
        sessionId: null,
        createdAt: Date.now(),
        acknowledgedAt: null,
        completedAt: Date.now(),
        failureReason: reason
      };
    } else {
      req.status = "failed";
      req.completedAt = Date.now();
      req.failureReason = reason;
    }

    this.notifyListeners([], [requestId]);
  }

  /**
   * Clear a completed or failed request from state
   * Call after user dismisses loading UI
   * @param requestId - The request ID
   */
  clearRequest(requestId: string): void {
    const req = this.state.requests[requestId];
    if (req && (req.status === "completed" || req.status === "failed")) {
      delete this.state.requests[requestId];
      this.notifyListeners([], [requestId]);
    }
  }

  /**
   * Updates state from a data:update event
   * This is the ONLY way state should change
   * 
   * @param event - The data:update event from backend
   * @throws Error if event type is not "data:update"
   */
  updateFromDataEvent(event: AppEvent): void {
    if (event.type !== "data:update") {
      throw new Error(
        `Invalid event type for state update: ${event.type}. Expected "data:update"`
      );
    }

    const payload = (event.payload as unknown) as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== "object") {
      console.warn("data:update event has invalid payload", event);
      return;
    }

    const changedControlIds: string[] = [];
    const applyValue = (bindingOrControlId: string, value: unknown): void => {
      const hasChanged =
        !this.state.controls[bindingOrControlId] ||
        this.state.controls[bindingOrControlId].value !== value;

      if (!hasChanged) {
        return;
      }

      this.state.controls[bindingOrControlId] = {
        value,
        lastUpdated: Date.now()
      };
      changedControlIds.push(bindingOrControlId);
    };

    if (typeof payload.binding === "string") {
      applyValue(payload.binding, payload.value);
    }

    const data = payload.data;
    if (data && typeof data === "object" && !Array.isArray(data)) {
      for (const [bindingOrControlId, newValue] of Object.entries(data)) {
        applyValue(bindingOrControlId, newValue);
      }
    }

    // Notify listeners only if something actually changed
    if (changedControlIds.length > 0) {
      this.notifyListeners(changedControlIds, []);
    }
  }

  /**
   * Subscribe to state changes
   * Called whenever data:update event updates state
   * 
   * @param listener - Function called with (newState, changedControlIds)
   * @returns Unsubscribe function
   */
  subscribe(listener: StateChangeListener): () => void {
    this.listeners.add(listener);

    // Return unsubscribe function
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Initialize state with known control IDs
   * Sets up empty state for all controls before data arrives
   * 
   * @param controlIds - Array of control IDs from schema
   */
  initializeControls(controlIds: string[]): void {
    for (const id of controlIds) {
      if (!this.state.controls[id]) {
        this.state.controls[id] = {
          value: undefined,
          lastUpdated: 0
        };
      }
    }
  }

  /**
   * Reset state to empty (useful for cleanup)
   */
  reset(): void {
    const changedControlIds = Object.keys(this.state.controls);
    const changedRequestIds = Object.keys(this.state.requests);
    this.state.controls = {};
    this.state.requests = {};
    if (changedControlIds.length > 0 || changedRequestIds.length > 0) {
      this.notifyListeners(changedControlIds, changedRequestIds);
    }
  }

  /**
   * Get state for debugging (includes all metadata)
   */
  getDebugInfo(): {
    totalControls: number;
    controlIds: string[];
    values: Record<string, unknown>;
    totalRequests: number;
    requestIds: string[];
    requestStates: Record<string, RequestState>;
  } {
    const controlIds = Object.keys(this.state.controls);
    const values = this.getAllControlValues();
    const requestIds = Object.keys(this.state.requests);

    return {
      totalControls: controlIds.length,
      controlIds,
      values,
      totalRequests: requestIds.length,
      requestIds,
      requestStates: { ...this.state.requests }
    };
  }

  /**
   * Notify all listeners of state change
   * @param changedControlIds - IDs of controls that changed
   * @param changedRequestIds - IDs of requests that changed
   */
  private notifyListeners(changedControlIds: string[], changedRequestIds: string[]): void {
    const readonlyState = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(readonlyState, changedControlIds, changedRequestIds);
      } catch (error) {
        console.error("Error in state change listener", error);
      }
    }
  }
}

/**
 * Singleton instance
 * All code uses this instance to access UI state
 */
const stateStore = new UIStateStore();

export default stateStore;
export { UIStateStore };
