import * as vscode from "vscode";
import * as path from "node:path";
import {
  createEvent,
  createLogger,
  EXTENSION_IDS,
  eventBus,
  getOutputChannel,
  isDebugModeEnabled,
  logStartup,
  LOG_PREFIX,
  RequestLifecycleManager,
  type SessionStopPayload,
  type SessionStartPayload,
  type AppEvent,
  type RequestFailure,
} from "@cvi-python/shared";
import { EventRouter } from "./eventRouter";
import { loadProjectConfig } from "./projectLoader";
import { TimelinePanel } from "./timelinePanel";

let activeRouter: EventRouter | null = null;
let timelinePanel: TimelinePanel | null = null;
let requestLifecycle: RequestLifecycleManager | null = null;
let activeProjectConfig: SessionStartPayload | null = null;
let activeSessionId: string | null = null;
let sessionTransitionQueue: Promise<void> = Promise.resolve();
const logger = createLogger("CVI_CORE");

function extractScriptErrorContext(details: string | null | undefined): Record<string, unknown> {
  if (!details) {
    return {};
  }

  const frameRegex = /^\s*File "([^"]+)", line (\d+)(?:, in .+)?$/gm;
  const frames: Array<{ filePath: string; line: number }> = [];
  let match: RegExpExecArray | null = null;

  while ((match = frameRegex.exec(details)) !== null) {
    frames.push({
      filePath: match[1],
      line: Number.parseInt(match[2], 10)
    });
  }

  if (frames.length === 0) {
    return { traceback: details };
  }

  const preferredFrame =
    frames.find((frame) => {
      return (
        !frame.filePath.includes("/python-backend/") &&
        !frame.filePath.includes("/site-packages/") &&
        !frame.filePath.includes("/lib/python")
      );
    }) ||
    frames.find((frame) => path.basename(frame.filePath) === "main.py") ||
    frames[frames.length - 1];

  return {
    traceback: details,
    scriptPath: preferredFrame.filePath,
    scriptLine: preferredFrame.line
  };
}

async function openScriptEditor(): Promise<void> {
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) {
    void vscode.window.showErrorMessage("Open a workspace folder to edit the CVI script.");
    return;
  }

  const workspacePath = workspaceFolder.uri.fsPath;
  const projectConfig = loadProjectConfig(workspacePath);
  const scriptPath = path.join(workspacePath, projectConfig.entry);
  const scriptUri = vscode.Uri.file(scriptPath);

  try {
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.dirname(scriptPath)));
    try {
      await vscode.workspace.fs.stat(scriptUri);
    } catch {
      const initialContent = [
        "def main():",
        "    pass",
        "",
        'if __name__ == "__main__":',
        "    main()",
        "",
      ].join("\n");
      await vscode.workspace.fs.writeFile(scriptUri, new TextEncoder().encode(initialContent));
    }

    const document = await vscode.workspace.openTextDocument(scriptUri);
    await vscode.window.showTextDocument(document, {
      viewColumn: vscode.ViewColumn.Beside,
      preview: false,
      preserveFocus: false,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error("failed to open script editor", {
      error: message,
      scriptPath,
    });
    void vscode.window.showErrorMessage(`Failed to open script editor: ${message}`);
  }
}

async function saveDocumentIfDirty(filePath: string): Promise<void> {
  const normalizedPath = path.resolve(filePath);
  const document = vscode.workspace.textDocuments.find((candidate) => {
    return path.resolve(candidate.uri.fsPath) === normalizedPath;
  });

  if (document?.isDirty) {
    await document.save();
  }
}

async function prepareProjectConfigForRun(): Promise<SessionStartPayload> {
  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) {
    throw new Error("Open a workspace folder before running a CVI session.");
  }

  const workspacePath = workspaceFolder.uri.fsPath;
  const projectFilePath = path.join(workspacePath, "project.cvipy");
  await saveDocumentIfDirty(projectFilePath);

  const loadedConfig = loadProjectConfig(workspacePath);
  const resolvedEntry = path.isAbsolute(loadedConfig.entry)
    ? loadedConfig.entry
    : path.join(workspacePath, loadedConfig.entry);
  const resolvedUi = path.isAbsolute(loadedConfig.ui)
    ? loadedConfig.ui
    : path.join(workspacePath, loadedConfig.ui);

  await saveDocumentIfDirty(resolvedEntry);
  await saveDocumentIfDirty(resolvedUi);

  return {
    ...loadedConfig,
    entry: resolvedEntry,
    ui: resolvedUi
  };
}

function getDefaultWorkspaceUri(context: vscode.ExtensionContext): vscode.Uri {
  return vscode.Uri.joinPath(context.globalStorageUri, "default-workspace");
}

async function createAndOpenDefaultWorkspace(
  context: vscode.ExtensionContext,
  options?: { auto?: boolean }
): Promise<void> {
  const workspaceUri = getDefaultWorkspaceUri(context);

  try {
    await vscode.workspace.fs.createDirectory(workspaceUri);
    loadProjectConfig(workspaceUri.fsPath);
    await vscode.commands.executeCommand("vscode.openFolder", workspaceUri, false);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error("failed to create default workspace", {
      error: message,
      workspacePath: workspaceUri.fsPath,
      auto: Boolean(options?.auto)
    });
    void vscode.window.showErrorMessage(`Failed to create CVI workspace: ${message}`);
    throw error;
  }
}

function queueSessionTransition(work: () => Promise<void>): Promise<void> {
  sessionTransitionQueue = sessionTransitionQueue
    .catch(() => {
      // Keep the queue alive after a failed transition.
    })
    .then(work);
  return sessionTransitionQueue;
}

function waitForLifecycleAck(
  requestId: string,
  acknowledgedType: "session:start" | "session:stop",
  timeoutMs = 1500
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let finished = false;

    const cleanup = () => {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timer);
      unsubscribeAck();
      unsubscribeError();
    };

    const unsubscribeAck = eventBus.subscribe("system:ack", (event: AppEvent) => {
      const payload = event.payload as { acknowledgedType?: string };
      if (event.requestId !== requestId || payload.acknowledgedType !== acknowledgedType) {
        return;
      }
      cleanup();
      resolve();
    });

    const unsubscribeError = eventBus.subscribe("system:error", (event: AppEvent) => {
      if (event.requestId !== requestId) {
        return;
      }
      cleanup();
      reject(new Error((event.payload as { error?: string }).error ?? `${acknowledgedType} failed`));
    });

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`${acknowledgedType} timed out`));
    }, timeoutMs);
  });
}

async function stopSessionAndWait(requestId?: string): Promise<void> {
  if (!activeSessionId) {
    return;
  }

  const stopRequestId = requestId ?? `session-stop-${Date.now()}`;
  const sessionStopEvent = createEvent(
    "session:stop",
    EXTENSION_IDS.core,
    {} as SessionStopPayload,
    stopRequestId,
    activeSessionId
  );

  eventBus.publish(sessionStopEvent);
  await waitForLifecycleAck(stopRequestId, "session:stop");
}

async function runSession(requestId?: string): Promise<void> {
  return queueSessionTransition(async () => {
    if (activeSessionId) {
      await stopSessionAndWait(`session-stop-${Date.now()}`);
    }

    activeProjectConfig = await prepareProjectConfigForRun();
    requestLifecycle?.reset();

    const sessionId = `session-${Date.now()}`;
    const sessionStartEvent = createEvent(
      "session:start",
      EXTENSION_IDS.core,
      activeProjectConfig,
      requestId ?? `session-start-${Date.now()}`,
      sessionId
    );

    activeSessionId = sessionId;
    eventBus.publish(sessionStartEvent);
    console.error(`${LOG_PREFIX} start session command executed`, {
      requestId: sessionStartEvent.requestId,
      sessionId,
      source: EXTENSION_IDS.core
    });
  });
}

export async function activate(context: vscode.ExtensionContext): Promise<any> {
  console.error("[CVI-INIT] ==================== EXTENSION ACTIVATION START ====================");
  
  try {
    const channel = getOutputChannel();
    context.subscriptions.push(channel);
    channel.show(true);
    logStartup(EXTENSION_IDS.core, "Activation start");
    
    console.error(`${LOG_PREFIX} activating core extension`, {
      requestId: null,
      sessionId: null,
      source: EXTENSION_IDS.core
    });

    timelinePanel = new TimelinePanel();
    const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? null;
    activeProjectConfig = loadProjectConfig(workspacePath);
    requestLifecycle = new RequestLifecycleManager({
      module: "CVI_REQUESTS",
      onFailure: (failure: RequestFailure) => {
        timelinePanel?.recordFailure(failure);
        void vscode.window.showWarningMessage(
          `Request ${failure.requestId} failed: ${failure.reason}`
        );
      }
    });

    const unsubscribeAll = eventBus.subscribeAll((event: AppEvent) => {
      timelinePanel?.recordEvent(event);

      if (!event.requestId) {
        return;
      }

      switch (event.type) {
        case "session:start":
          activeSessionId = event.sessionId;
          requestLifecycle?.registerRequest(event.requestId, {
            eventType: event.type,
            sessionId: event.sessionId,
            source: event.source,
            expectsResponse: false
          });
          break;
        case "session:stop":
          requestLifecycle?.registerRequest(event.requestId, {
            eventType: event.type,
            sessionId: event.sessionId,
            source: event.source,
            expectsResponse: false
          });
          break;
        case "ui:mount":
        case "ui:subscribe":
          requestLifecycle?.registerRequest(event.requestId, {
            eventType: event.type,
            sessionId: event.sessionId,
            source: event.source,
            expectsResponse: false
          });
          break;
        case "ui:click":
          requestLifecycle?.registerRequest(event.requestId, {
            eventType: event.type,
            sessionId: event.sessionId,
            source: event.source,
            expectsResponse: true
          });
          break;
        case "system:ack":
          if ((event.payload as { acknowledgedType?: string }).acknowledgedType === "session:stop") {
            activeSessionId = null;
          }
          requestLifecycle?.markAcknowledged(event.requestId, event);
          break;
        case "system:error":
          if (requestLifecycle && event.requestId) {
            const managedRequest = requestLifecycle.getRequest(event.requestId);
            if (managedRequest?.trace.some((entry) => entry.eventType === "session:start")) {
              activeSessionId = null;
            }
          }
          logger.error("backend system:error", {
            error: (event.payload as { error?: string }).error ?? "Backend error",
            ...extractScriptErrorContext(
              (event.payload as { details?: string }).details ?? null
            )
          });
          requestLifecycle?.handleFailure(event.requestId, "backend_error", {
            error: (event.payload as { error?: string }).error ?? "Backend error",
            details: (event.payload as { details?: string }).details ?? null
          });
          break;
        case "data:update":
          if (event.requestId) {
            const request = requestLifecycle?.getRequest(event.requestId);
            if (request?.expectsResponse) {
              requestLifecycle?.markCompleted(event.requestId, event);
            }
          }
          break;
      }
    });

    context.subscriptions.push(new vscode.Disposable(unsubscribeAll));
    context.subscriptions.push(
      new vscode.Disposable(() => {
        requestLifecycle?.dispose();
        requestLifecycle = null;
        timelinePanel?.dispose();
        timelinePanel = null;
      })
    );

    const router = new EventRouter({
      extensionId: EXTENSION_IDS.core,
      eventBus,
      onBackendRestart: () => {
        for (const request of requestLifecycle?.getActiveRequests() ?? []) {
          requestLifecycle?.handleFailure(
            request.requestId,
            request.acknowledgedAt === null ? "missing_ack" : "missing_response",
            { stage: "backend_restart", sessionId: request.sessionId }
          );
        }
        logger.info("backend restarted - resetting session");
        activeRouter?.notifySessionReset(activeProjectConfig);
        if (isDebugModeEnabled()) {
          timelinePanel?.show();
        }
      },
      onBackendPermanentFailure: (error: Error) => {
        logger.error("backend permanently failed", {
          error: error.message
        });
        void vscode.window.showErrorMessage(`CVI backend failed: ${error.message}`);
      }
    });
    activeRouter = router;

    // Start router with error handling and logging
    console.error("[CVI-ROUTER] Starting event router");
    router.start().catch((err: unknown) => {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error(`[CVI-ROUTER-ERROR] Event router start failed: ${errorMsg}`, err);
      logger.error("event router start failed", { error: errorMsg });
    });
    
    context.subscriptions.push(
      vscode.commands.registerCommand("cvi.startSession", async (options?: { requestId?: string }) => {
        try {
          await runSession(options?.requestId);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          logger.error("start session command failed", { error: message });
          void vscode.window.showErrorMessage(`Failed to start CVI session: ${message}`);
          throw error;
        }
      })
    );
    context.subscriptions.push(
      vscode.commands.registerCommand("cvi.stopSession", async (options?: { requestId?: string }) => {
        if (!activeSessionId) {
          logger.info("stop session requested with no active session");
          return;
        }

        try {
          await queueSessionTransition(async () => {
            const sessionId = activeSessionId;
            if (!sessionId) {
              return;
            }

            const stopRequestId = options?.requestId ?? `session-stop-${Date.now()}`;
            const sessionStopEvent = createEvent(
              "session:stop",
              EXTENSION_IDS.core,
              {} as SessionStopPayload,
              stopRequestId,
              sessionId
            );

            eventBus.publish(sessionStopEvent);
            console.error(`${LOG_PREFIX} stop session command executed`, {
              requestId: sessionStopEvent.requestId,
              sessionId,
              source: EXTENSION_IDS.core
            });
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          logger.error("stop session command failed", { error: message });
          void vscode.window.showErrorMessage(`Failed to stop CVI session: ${message}`);
          throw error;
        }
      })
    );
    context.subscriptions.push(
      vscode.commands.registerCommand("cvi.openEventTimeline", () => {
        console.error("[CVI-TIMELINE] Opening event timeline panel");
        timelinePanel?.show();
      })
    );
    context.subscriptions.push(
      vscode.commands.registerCommand("cvi.openScriptEditor", async () => {
        await openScriptEditor();
      })
    );
    context.subscriptions.push(
      vscode.commands.registerCommand("cvi.createDefaultWorkspace", async (options?: { auto?: boolean }) => {
        await createAndOpenDefaultWorkspace(context, options);
      })
    );
    context.subscriptions.push(
      new vscode.Disposable(() => {
        activeRouter?.dispose();
        activeRouter = null;
      })
    );

    if (isDebugModeEnabled()) {
      timelinePanel.show();
    }

    if (!vscode.workspace.workspaceFolders?.length) {
      setTimeout(() => {
        void vscode.commands.executeCommand("cvi.createDefaultWorkspace", { auto: true });
      }, 0);
    }

    console.error(`${LOG_PREFIX} core extension ready`, {
      requestId: null,
      sessionId: null,
      source: EXTENSION_IDS.core,
      diagnostics: router.getDiagnostics()
    });
    logStartup(EXTENSION_IDS.core, "Activated");
    console.error("[CVI-INIT] ==================== EXTENSION ACTIVATION SUCCESS ====================");
    
    return { eventBus };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : "no stack trace";
    
    console.error("[CVI-FATAL-ERROR] ==================== EXTENSION ACTIVATION FAILED ====================");
    console.error("[CVI-FATAL-ERROR] Message:", errorMsg);
    console.error("[CVI-FATAL-ERROR] Stack:", errorStack);
    console.error("[CVI-FATAL-ERROR] Full error:", error);
    
    logStartup(EXTENSION_IDS.core, "Activation failed", error);
    
    void vscode.window.showErrorMessage(
      `CVI Python Core activation failed: ${errorMsg}. Check Output panel for details.`
    );
    
    throw error;
  }
}

export function deactivate(): void {
  activeProjectConfig = null;
  activeSessionId = null;
  requestLifecycle?.dispose();
  requestLifecycle = null;
  timelinePanel?.dispose();
  timelinePanel = null;
  activeRouter?.dispose();
  activeRouter = null;
}
