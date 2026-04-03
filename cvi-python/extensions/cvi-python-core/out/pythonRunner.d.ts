import { AppEvent, EventBus } from "@cvi-python/shared";
export interface PythonRunnerConfig {
    scriptPath: string;
    eventBus: EventBus;
}
export interface PythonRunnerCallbacks {
    onReady?: () => void;
    onExit?: (code: number | null, signal: string | null) => void;
    onError?: (error: Error) => void;
    onRestart?: (attempt: number) => void;
    onPermanentFailure?: (error: Error) => void;
}
/**
 * Manages Python backend process lifecycle and event bridging.
 *
 * Responsibilities:
 * - Spawn Python process with stdio pipes
 * - Read stdout line-by-line
 * - Parse and validate JSON events
 * - Publish valid events to event bus
 * - Log stderr messages and errors
 * - Handle process exit/crash
 *
 * No business logic - purely process management and validation.
 */
export declare class PythonRunner {
    private static readonly MAX_RESTART_ATTEMPTS;
    private process;
    private stdoutReader;
    private readonly config;
    private readonly callbacks;
    private started;
    private lineCount;
    private restartAttempts;
    private restartTimer;
    private stopping;
    private readonly logger;
    constructor(config: PythonRunnerConfig, callbacks?: PythonRunnerCallbacks);
    /**
     * Start the Python process.
     *
     * Sets up stdout/stderr readers and process event handlers.
     * Non-blocking - callbacks indicate when process is ready.
     */
    start(): void;
    /**
     * Stop the Python process gracefully.
     * Sends SIGTERM and cleans up resources.
     */
    stop(): void;
    /**
     * Write a message to process stdin.
     * Caller is responsible for validation.
     */
    write(event: AppEvent): void;
    /**
     * Get the process PID (for debugging/monitoring).
     */
    getPid(): number | null;
    /**
     * Check if process is running.
     */
    isRunning(): boolean;
    /**
     * Set up stdout line reader.
     * Each line is expected to be a JSON event.
     */
    private setupStdoutReader;
    /**
     * Handle a single line from stdout.
     * Validates as event and publishes if valid.
     */
    private handleStdoutLine;
    /**
     * Set up stderr handler for logging.
     */
    private setupStderrHandler;
    /**
     * Set up process exit handler.
     */
    private setupExitHandler;
    /**
     * Clean up resources.
     */
    private cleanup;
    private spawnProcess;
    private handleUnexpectedShutdown;
    private clearRestartTimer;
    private log;
    private extractTracebackContext;
    private logBackendStderr;
}
