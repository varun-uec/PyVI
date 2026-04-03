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
export type StateChangeListener = (newState: UIState, changedControlIds: string[], changedRequestIds: string[]) => void;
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
declare class UIStateStore {
    private state;
    private listeners;
    /**
     * Gets a read-only snapshot of current state
     * TypeScript users cannot mutate this directly
     */
    getState(): Readonly<UIState>;
    /**
     * Gets the value of a specific control
     * @param controlId - The control ID
     * @returns The current control value, or undefined if control not in state
     */
    getControlValue(controlId: string): unknown;
    /**
     * Get all control values as a plain object
     * Useful for debugging and form serialization
     */
    getAllControlValues(): Record<string, unknown>;
    /**
     * Get a request state by requestId
     * @param requestId - The request ID
     * @returns The request state or undefined if not tracked
     */
    getRequestState(requestId: string): RequestState | undefined;
    /**
     * Check if a request is pending (waiting for acknowledgment or completion)
     * @param requestId - The request ID
     * @returns true if request is pending or acknowledged, false otherwise
     */
    isRequestLoading(requestId: string): boolean;
    /**
     * Get all pending requests
     * Useful for showing loading UI for in-flight requests
     */
    getPendingRequests(): RequestState[];
    /**
     * Mark a request as pending (when UI action is emitted)
     * @param requestId - The request ID
     * @param sessionId - The session ID (optional)
     */
    markRequestPending(requestId: string, sessionId?: string | null): void;
    /**
     * Mark a request as acknowledged (when system:ack is received)
     * @param requestId - The request ID
     */
    markRequestAcknowledged(requestId: string): void;
    /**
     * Mark a request as completed (when data:update or final response received)
     * @param requestId - The request ID
     */
    markRequestCompleted(requestId: string): void;
    /**
     * Mark a request as failed
     * @param requestId - The request ID
     * @param reason - Failure reason
     */
    markRequestFailed(requestId: string, reason: string): void;
    /**
     * Clear a completed or failed request from state
     * Call after user dismisses loading UI
     * @param requestId - The request ID
     */
    clearRequest(requestId: string): void;
    /**
     * Updates state from a data:update event
     * This is the ONLY way state should change
     *
     * @param event - The data:update event from backend
     * @throws Error if event type is not "data:update"
     */
    updateFromDataEvent(event: AppEvent): void;
    /**
     * Subscribe to state changes
     * Called whenever data:update event updates state
     *
     * @param listener - Function called with (newState, changedControlIds)
     * @returns Unsubscribe function
     */
    subscribe(listener: StateChangeListener): () => void;
    /**
     * Initialize state with known control IDs
     * Sets up empty state for all controls before data arrives
     *
     * @param controlIds - Array of control IDs from schema
     */
    initializeControls(controlIds: string[]): void;
    /**
     * Reset state to empty (useful for cleanup)
     */
    reset(): void;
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
    };
    /**
     * Notify all listeners of state change
     * @param changedControlIds - IDs of controls that changed
     * @param changedRequestIds - IDs of requests that changed
     */
    private notifyListeners;
}
/**
 * Singleton instance
 * All code uses this instance to access UI state
 */
declare const stateStore: UIStateStore;
export default stateStore;
export { UIStateStore };
