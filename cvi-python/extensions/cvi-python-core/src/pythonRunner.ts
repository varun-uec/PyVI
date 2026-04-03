import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { basename } from "node:path";
import { createInterface } from "node:readline";
import {
  AppEvent,
  EventBus,
  validateBackendMessage,
  createLogger
} from "@cvi-python/shared";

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
export class PythonRunner {
  private static readonly MAX_RESTART_ATTEMPTS = 3;
  private process: ChildProcessWithoutNullStreams | null = null;
  private stdoutReader: ReturnType<typeof createInterface> | null = null;
  private readonly config: PythonRunnerConfig;
  private readonly callbacks: PythonRunnerCallbacks;
  private started = false;
  private lineCount = 0;
  private restartAttempts = 0;
  private restartTimer: NodeJS.Timeout | null = null;
  private stopping = false;
  private readonly logger = createLogger("PYTHON_RUNNER");

  public constructor(
    config: PythonRunnerConfig,
    callbacks: PythonRunnerCallbacks = {}
  ) {
    this.config = config;
    this.callbacks = callbacks;
  }

  /**
   * Start the Python process.
   * 
   * Sets up stdout/stderr readers and process event handlers.
   * Non-blocking - callbacks indicate when process is ready.
   */
  public start(): void {
    console.error("[PYTHON-RUNNER] ========== START CALLED ==========");
    console.error("[PYTHON-RUNNER] Started flag:", this.started);
    console.error("[PYTHON-RUNNER] Process exists:", this.process !== null);
    
    if (this.started && this.process) {
      console.error("[PYTHON-RUNNER] Already started, skipping");
      this.log("already started");
      return;
    }

    console.error("[PYTHON-RUNNER] Initializing Python runner");
    this.clearRestartTimer();
    this.stopping = false;
    this.started = true;
    console.error("[PYTHON-RUNNER] Calling spawnProcess()");
    this.spawnProcess();
  }

  /**
   * Stop the Python process gracefully.
   * Sends SIGTERM and cleans up resources.
   */
  public stop(): void {
    this.stopping = true;
    this.clearRestartTimer();

    if (!this.process) {
      return;
    }

    try {
      this.process.kill("SIGTERM");
      this.log("process terminated");
    } catch (error) {
      this.log("failed to terminate process", {
        error: error instanceof Error ? error.message : "unknown error"
      });
    }

    this.cleanup(true);
  }

  /**
   * Write a message to process stdin.
   * Caller is responsible for validation.
   */
  public write(event: AppEvent): void {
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
  public getPid(): number | null {
    return this.process?.pid ?? null;
  }

  /**
   * Check if process is running.
   */
  public isRunning(): boolean {
    return this.process !== null && !this.process.killed;
  }

  /**
   * Set up stdout line reader.
   * Each line is expected to be a JSON event.
   */
  private setupStdoutReader(): void {
    if (!this.process?.stdout) {
      return;
    }

    this.stdoutReader = createInterface({
      input: this.process.stdout
    });

    this.stdoutReader.on("line", (line) => {
      this.handleStdoutLine(line);
    });

    this.stdoutReader.on("close", () => {
      this.log("stdout reader closed");
    });
  }

  /**
   * Handle a single line from stdout.
   * Validates as event and publishes if valid.
   */
  private handleStdoutLine(line: string): void {
    this.lineCount++;

    const result = validateBackendMessage(line);

    if (!result.success || !result.event) {
      // Invalid message already logged by validator
      return;
    }

    // Publish valid event to bus
    this.logger.event("debug", result.event, "publishing event from backend");

    if (result.event.type === "system:ready") {
      this.restartAttempts = 0;
      this.callbacks.onReady?.();
    }

    try {
      this.config.eventBus.publish(result.event);
    } catch (error) {
      this.logger.event("error", result.event, "failed to publish backend event", {
        error: error instanceof Error ? error.message : "unknown error"
      });
    }
  }

  /**
   * Set up stderr handler for logging.
   */
  private setupStderrHandler(): void {
    if (!this.process?.stderr) {
      return;
    }

    this.process.stderr.on("data", (chunk: Buffer) => {
      const message = chunk.toString().trim();

      if (message.length > 0) {
        this.logBackendStderr(message);
      }
    });
  }

  /**
   * Set up process exit handler.
   */
  private setupExitHandler(): void {
    if (!this.process) {
      return;
    }

    this.process.on("exit", (code, signal) => {
      this.log("process exited", {
        code,
        signal,
        linesProcessed: this.lineCount
      });

      this.cleanup(false);
      this.callbacks.onExit?.(code, signal);

      if (!this.stopping) {
        this.handleUnexpectedShutdown(
          new Error(`Backend process exited with code=${code} signal=${signal}`)
        );
      }
    });

    this.process.on("error", (error) => {
      this.logger.error("process error", {
        error: error.message
      });

      this.cleanup(false);
      this.callbacks.onError?.(error);
      if (!this.stopping) {
        this.handleUnexpectedShutdown(error);
      }
    });
  }

  /**
   * Clean up resources.
   */
  private cleanup(resetStopping: boolean): void {
    this.started = false;

    if (this.stdoutReader) {
      this.stdoutReader.removeAllListeners();
      this.stdoutReader.close();
      this.stdoutReader = null;
    }

    if (this.process) {
      this.process.removeAllListeners();
      this.process.stderr.removeAllListeners();
      this.process.stdout.removeAllListeners();
    }

    this.process = null;
    if (resetStopping) {
      this.stopping = false;
    }
  }

  private spawnProcess(): void {
    try {
      console.error("[PYTHON-RUNNER] ========== SPAWN PROCESS START ==========");
      console.error("[PYTHON-RUNNER] Script path:", this.config.scriptPath);
      console.error("[PYTHON-RUNNER] Spawning Python process with: python3", this.config.scriptPath);
      
      this.process = spawn("python3", [this.config.scriptPath], {
        stdio: ["pipe", "pipe", "pipe"]
      });

      console.error("[PYTHON-RUNNER] Process spawned successfully");
      console.error("[PYTHON-RUNNER] Process PID:", this.process.pid);
      console.error("[PYTHON-RUNNER] Restart attempts:", this.restartAttempts);
      this.log("process spawned", { pid: this.process.pid, restartAttempts: this.restartAttempts });

      this.setupStdoutReader();
      this.setupStderrHandler();
      this.setupExitHandler();
      
      console.error("[PYTHON-RUNNER] ========== SPAWN PROCESS COMPLETE ==========");
    } catch (error) {
      this.started = false;
      const err = error instanceof Error ? error : new Error(String(error));
      const errorMsg = err.message;
      
      console.error("[PYTHON-RUNNER] FATAL ERROR - spawn() failed");
      console.error("[PYTHON-RUNNER] Error message:", errorMsg);
      console.error("[PYTHON-RUNNER] Error stack:", err.stack);
      console.error("[PYTHON-RUNNER] Script path:", this.config.scriptPath);
      
      this.log("failed to spawn process", { error: errorMsg });
      this.callbacks.onError?.(err);
      this.handleUnexpectedShutdown(err);
    }
  }

  private handleUnexpectedShutdown(error: Error): void {
    if (this.restartAttempts >= PythonRunner.MAX_RESTART_ATTEMPTS) {
      this.logger.error("backend restart limit reached", {
        error: error.message,
        restartAttempts: this.restartAttempts
      });
      this.callbacks.onPermanentFailure?.(error);
      return;
    }

    this.restartAttempts += 1;
    this.logger.error("backend crashed - scheduling restart", {
      error: error.message,
      restartAttempt: this.restartAttempts,
      maxRestartAttempts: PythonRunner.MAX_RESTART_ATTEMPTS
    });
    this.callbacks.onRestart?.(this.restartAttempts);
    this.clearRestartTimer();
    this.restartTimer = setTimeout(() => {
      this.spawnProcess();
    }, 500);
  }

  private clearRestartTimer(): void {
    if (!this.restartTimer) {
      return;
    }

    clearTimeout(this.restartTimer);
    this.restartTimer = null;
  }

  private log(message: string, context: Record<string, unknown> = {}): void {
    this.logger.debug(message, context);
  }

  private extractTracebackContext(message: string): Record<string, unknown> | null {
    const frameRegex = /^\s*File "([^"]+)", line (\d+)(?:, in .+)?$/gm;
    const frames: Array<{ filePath: string; line: number }> = [];
    let match: RegExpExecArray | null = null;

    while ((match = frameRegex.exec(message)) !== null) {
      frames.push({
        filePath: match[1],
        line: Number.parseInt(match[2], 10)
      });
    }

    if (frames.length === 0) {
      return null;
    }

    const preferredFrame =
      frames.find((frame) => {
        return (
          !frame.filePath.includes("/python-backend/") &&
          !frame.filePath.includes("/site-packages/") &&
          !frame.filePath.includes("/lib/python")
        );
      }) ||
      frames.find((frame) => basename(frame.filePath) === "main.py") ||
      frames[frames.length - 1];

    return {
      traceback: message,
      scriptPath: preferredFrame.filePath,
      scriptLine: preferredFrame.line
    };
  }

  private logBackendStderr(message: string): void {
    const tracebackContext = this.extractTracebackContext(message);
    const details = tracebackContext
      ? { message, ...tracebackContext }
      : { message };

    if (message.startsWith("DEBUG:")) {
      this.logger.debug("backend stderr", details);
      return;
    }

    if (message.startsWith("INFO:")) {
      this.logger.info("backend stderr", details);
      return;
    }

    this.logger.error("backend stderr", details);
  }
}
