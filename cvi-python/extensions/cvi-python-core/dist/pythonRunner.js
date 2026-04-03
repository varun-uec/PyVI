"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PythonRunner = void 0;
const node_child_process_1 = require("node:child_process");
const node_readline_1 = require("node:readline");
const shared_1 = require("@cvi-python/shared");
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
class PythonRunner {
    constructor(config, callbacks = {}) {
        this.process = null;
        this.stdoutReader = null;
        this.started = false;
        this.lineCount = 0;
        this.config = config;
        this.callbacks = callbacks;
    }
    /**
     * Start the Python process.
     *
     * Sets up stdout/stderr readers and process event handlers.
     * Non-blocking - callbacks indicate when process is ready.
     */
    start() {
        if (this.started) {
            this.log("already started");
            return;
        }
        this.started = true;
        try {
            this.process = (0, node_child_process_1.spawn)("python3", [this.config.scriptPath], {
                stdio: ["pipe", "pipe", "pipe"]
            });
            this.log("process spawned", { pid: this.process.pid });
            this.setupStdoutReader();
            this.setupStderrHandler();
            this.setupExitHandler();
        }
        catch (error) {
            this.started = false;
            const err = error instanceof Error ? error : new Error(String(error));
            this.log("failed to spawn process", { error: err.message });
            this.callbacks.onError?.(err);
        }
    }
    /**
     * Stop the Python process gracefully.
     * Sends SIGTERM and cleans up resources.
     */
    stop() {
        if (!this.process) {
            return;
        }
        try {
            this.process.kill("SIGTERM");
            this.log("process terminated");
        }
        catch (error) {
            this.log("failed to terminate process", {
                error: error instanceof Error ? error.message : "unknown error"
            });
        }
        this.cleanup();
    }
    /**
     * Write a message to process stdin.
     * Caller is responsible for validation.
     */
    write(event) {
        if (!this.process?.stdin?.writable) {
            throw new Error("Process stdin is not writable");
        }
        const message = JSON.stringify(event);
        this.process.stdin.write(`${message}\n`);
        this.log("wrote to process stdin", {
            type: event.type,
            requestId: event.requestId,
            sessionId: event.sessionId
        });
    }
    /**
     * Get the process PID (for debugging/monitoring).
     */
    getPid() {
        return this.process?.pid ?? null;
    }
    /**
     * Check if process is running.
     */
    isRunning() {
        return this.process !== null && !this.process.killed;
    }
    /**
     * Set up stdout line reader.
     * Each line is expected to be a JSON event.
     */
    setupStdoutReader() {
        if (!this.process?.stdout) {
            return;
        }
        this.stdoutReader = (0, node_readline_1.createInterface)({
            input: this.process.stdout
        });
        this.stdoutReader.on("line", (line) => {
            this.handleStdoutLine(line);
        });
        this.stdoutReader.on("close", () => {
            this.log("stdout reader closed");
            this.cleanup();
        });
    }
    /**
     * Handle a single line from stdout.
     * Validates as event and publishes if valid.
     */
    handleStdoutLine(line) {
        this.lineCount++;
        const result = (0, shared_1.validateBackendMessage)(line);
        if (!result.success || !result.event) {
            // Invalid message already logged by validator
            return;
        }
        // Publish valid event to bus
        this.log("publishing event from backend", {
            type: result.event.type,
            requestId: result.event.requestId,
            sessionId: result.event.sessionId
        });
        try {
            this.config.eventBus.publish(result.event);
        }
        catch (error) {
            console.error(`${shared_1.LOG_PREFIX} pythonRunner: failed to publish event`, {
                type: result.event.type,
                requestId: result.event.requestId,
                sessionId: result.event.sessionId,
                error: error instanceof Error ? error.message : "unknown error"
            });
        }
    }
    /**
     * Set up stderr handler for logging.
     */
    setupStderrHandler() {
        if (!this.process?.stderr) {
            return;
        }
        this.process.stderr.on("data", (chunk) => {
            const message = chunk.toString().trim();
            if (message.length > 0) {
                console.error(`${shared_1.LOG_PREFIX} pythonRunner: backend stderr`, {
                    type: "unknown",
                    requestId: null,
                    sessionId: null,
                    message
                });
            }
        });
    }
    /**
     * Set up process exit handler.
     */
    setupExitHandler() {
        if (!this.process) {
            return;
        }
        this.process.on("exit", (code, signal) => {
            this.log("process exited", {
                code,
                signal,
                linesProcessed: this.lineCount
            });
            this.cleanup();
            this.callbacks.onExit?.(code, signal);
        });
        this.process.on("error", (error) => {
            console.error(`${shared_1.LOG_PREFIX} pythonRunner: process error`, {
                type: "unknown",
                requestId: null,
                sessionId: null,
                error: error.message
            });
            this.cleanup();
            this.callbacks.onError?.(error);
        });
    }
    /**
     * Clean up resources.
     */
    cleanup() {
        this.started = false;
        if (this.stdoutReader) {
            this.stdoutReader.close();
            this.stdoutReader = null;
        }
        this.process = null;
    }
    log(message, context = {}) {
        console.debug(`${shared_1.LOG_PREFIX} pythonRunner: ${message}`, {
            type: "unknown",
            requestId: null,
            sessionId: null,
            ...context
        });
    }
}
exports.PythonRunner = PythonRunner;
