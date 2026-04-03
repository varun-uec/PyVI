"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("node:path"));
const shared_1 = require("@cvi-python/shared");
const eventRouter_1 = require("./eventRouter");
const projectLoader_1 = require("./projectLoader");
const timelinePanel_1 = require("./timelinePanel");
let activeRouter = null;
let timelinePanel = null;
let requestLifecycle = null;
let activeProjectConfig = null;
let activeSessionId = null;
let sessionTransitionQueue = Promise.resolve();
const logger = (0, shared_1.createLogger)("CVI_CORE");
function extractScriptErrorContext(details) {
    if (!details) {
        return {};
    }
    const frameRegex = /^\s*File "([^"]+)", line (\d+)(?:, in .+)?$/gm;
    const frames = [];
    let match = null;
    while ((match = frameRegex.exec(details)) !== null) {
        frames.push({
            filePath: match[1],
            line: Number.parseInt(match[2], 10)
        });
    }
    if (frames.length === 0) {
        return { traceback: details };
    }
    const preferredFrame = frames.find((frame) => {
        return (!frame.filePath.includes("/python-backend/") &&
            !frame.filePath.includes("/site-packages/") &&
            !frame.filePath.includes("/lib/python"));
    }) ||
        frames.find((frame) => path.basename(frame.filePath) === "main.py") ||
        frames[frames.length - 1];
    return {
        traceback: details,
        scriptPath: preferredFrame.filePath,
        scriptLine: preferredFrame.line
    };
}
async function openScriptEditor() {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        void vscode.window.showErrorMessage("Open a workspace folder to edit the CVI script.");
        return;
    }
    const workspacePath = workspaceFolder.uri.fsPath;
    const projectConfig = (0, projectLoader_1.loadProjectConfig)(workspacePath);
    const scriptPath = path.join(workspacePath, projectConfig.entry);
    const scriptUri = vscode.Uri.file(scriptPath);
    try {
        await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.dirname(scriptPath)));
        try {
            await vscode.workspace.fs.stat(scriptUri);
        }
        catch {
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
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error("failed to open script editor", {
            error: message,
            scriptPath,
        });
        void vscode.window.showErrorMessage(`Failed to open script editor: ${message}`);
    }
}
async function saveDocumentIfDirty(filePath) {
    const normalizedPath = path.resolve(filePath);
    const document = vscode.workspace.textDocuments.find((candidate) => {
        return path.resolve(candidate.uri.fsPath) === normalizedPath;
    });
    if (document?.isDirty) {
        await document.save();
    }
}
async function prepareProjectConfigForRun() {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
        throw new Error("Open a workspace folder before running a CVI session.");
    }
    const workspacePath = workspaceFolder.uri.fsPath;
    const projectFilePath = path.join(workspacePath, "project.cvipy");
    await saveDocumentIfDirty(projectFilePath);
    const loadedConfig = (0, projectLoader_1.loadProjectConfig)(workspacePath);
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
function getDefaultWorkspaceUri(context) {
    return vscode.Uri.joinPath(context.globalStorageUri, "default-workspace");
}
async function createAndOpenDefaultWorkspace(context, options) {
    const workspaceUri = getDefaultWorkspaceUri(context);
    try {
        await vscode.workspace.fs.createDirectory(workspaceUri);
        (0, projectLoader_1.loadProjectConfig)(workspaceUri.fsPath);
        await vscode.commands.executeCommand("vscode.openFolder", workspaceUri, false);
    }
    catch (error) {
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
function queueSessionTransition(work) {
    sessionTransitionQueue = sessionTransitionQueue
        .catch(() => {
        // Keep the queue alive after a failed transition.
    })
        .then(work);
    return sessionTransitionQueue;
}
function waitForLifecycleAck(requestId, acknowledgedType, timeoutMs = 1500) {
    return new Promise((resolve, reject) => {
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
        const unsubscribeAck = shared_1.eventBus.subscribe("system:ack", (event) => {
            const payload = event.payload;
            if (event.requestId !== requestId || payload.acknowledgedType !== acknowledgedType) {
                return;
            }
            cleanup();
            resolve();
        });
        const unsubscribeError = shared_1.eventBus.subscribe("system:error", (event) => {
            if (event.requestId !== requestId) {
                return;
            }
            cleanup();
            reject(new Error(event.payload.error ?? `${acknowledgedType} failed`));
        });
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error(`${acknowledgedType} timed out`));
        }, timeoutMs);
    });
}
async function stopSessionAndWait(requestId) {
    if (!activeSessionId) {
        return;
    }
    const stopRequestId = requestId ?? `session-stop-${Date.now()}`;
    const sessionStopEvent = (0, shared_1.createEvent)("session:stop", shared_1.EXTENSION_IDS.core, {}, stopRequestId, activeSessionId);
    shared_1.eventBus.publish(sessionStopEvent);
    await waitForLifecycleAck(stopRequestId, "session:stop");
}
async function runSession(requestId) {
    return queueSessionTransition(async () => {
        if (activeSessionId) {
            await stopSessionAndWait(`session-stop-${Date.now()}`);
        }
        activeProjectConfig = await prepareProjectConfigForRun();
        requestLifecycle?.reset();
        const sessionId = `session-${Date.now()}`;
        const sessionStartEvent = (0, shared_1.createEvent)("session:start", shared_1.EXTENSION_IDS.core, activeProjectConfig, requestId ?? `session-start-${Date.now()}`, sessionId);
        activeSessionId = sessionId;
        shared_1.eventBus.publish(sessionStartEvent);
        console.error(`${shared_1.LOG_PREFIX} start session command executed`, {
            requestId: sessionStartEvent.requestId,
            sessionId,
            source: shared_1.EXTENSION_IDS.core
        });
    });
}
async function activate(context) {
    console.error("[CVI-INIT] ==================== EXTENSION ACTIVATION START ====================");
    try {
        const channel = (0, shared_1.getOutputChannel)();
        context.subscriptions.push(channel);
        channel.show(true);
        (0, shared_1.logStartup)(shared_1.EXTENSION_IDS.core, "Activation start");
        console.error(`${shared_1.LOG_PREFIX} activating core extension`, {
            requestId: null,
            sessionId: null,
            source: shared_1.EXTENSION_IDS.core
        });
        timelinePanel = new timelinePanel_1.TimelinePanel();
        const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? null;
        activeProjectConfig = (0, projectLoader_1.loadProjectConfig)(workspacePath);
        requestLifecycle = new shared_1.RequestLifecycleManager({
            module: "CVI_REQUESTS",
            onFailure: (failure) => {
                timelinePanel?.recordFailure(failure);
                void vscode.window.showWarningMessage(`Request ${failure.requestId} failed: ${failure.reason}`);
            }
        });
        const unsubscribeAll = shared_1.eventBus.subscribeAll((event) => {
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
                    if (event.payload.acknowledgedType === "session:stop") {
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
                        error: event.payload.error ?? "Backend error",
                        ...extractScriptErrorContext(event.payload.details ?? null)
                    });
                    requestLifecycle?.handleFailure(event.requestId, "backend_error", {
                        error: event.payload.error ?? "Backend error",
                        details: event.payload.details ?? null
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
        context.subscriptions.push(new vscode.Disposable(() => {
            requestLifecycle?.dispose();
            requestLifecycle = null;
            timelinePanel?.dispose();
            timelinePanel = null;
        }));
        const router = new eventRouter_1.EventRouter({
            extensionId: shared_1.EXTENSION_IDS.core,
            eventBus: shared_1.eventBus,
            onBackendRestart: () => {
                for (const request of requestLifecycle?.getActiveRequests() ?? []) {
                    requestLifecycle?.handleFailure(request.requestId, request.acknowledgedAt === null ? "missing_ack" : "missing_response", { stage: "backend_restart", sessionId: request.sessionId });
                }
                logger.info("backend restarted - resetting session");
                activeRouter?.notifySessionReset(activeProjectConfig);
                if ((0, shared_1.isDebugModeEnabled)()) {
                    timelinePanel?.show();
                }
            },
            onBackendPermanentFailure: (error) => {
                logger.error("backend permanently failed", {
                    error: error.message
                });
                void vscode.window.showErrorMessage(`CVI backend failed: ${error.message}`);
            }
        });
        activeRouter = router;
        // Start router with error handling and logging
        console.error("[CVI-ROUTER] Starting event router");
        router.start().catch((err) => {
            const errorMsg = err instanceof Error ? err.message : String(err);
            console.error(`[CVI-ROUTER-ERROR] Event router start failed: ${errorMsg}`, err);
            logger.error("event router start failed", { error: errorMsg });
        });
        context.subscriptions.push(vscode.commands.registerCommand("cvi.startSession", async (options) => {
            try {
                await runSession(options?.requestId);
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                logger.error("start session command failed", { error: message });
                void vscode.window.showErrorMessage(`Failed to start CVI session: ${message}`);
                throw error;
            }
        }));
        context.subscriptions.push(vscode.commands.registerCommand("cvi.stopSession", async (options) => {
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
                    const sessionStopEvent = (0, shared_1.createEvent)("session:stop", shared_1.EXTENSION_IDS.core, {}, stopRequestId, sessionId);
                    shared_1.eventBus.publish(sessionStopEvent);
                    console.error(`${shared_1.LOG_PREFIX} stop session command executed`, {
                        requestId: sessionStopEvent.requestId,
                        sessionId,
                        source: shared_1.EXTENSION_IDS.core
                    });
                });
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                logger.error("stop session command failed", { error: message });
                void vscode.window.showErrorMessage(`Failed to stop CVI session: ${message}`);
                throw error;
            }
        }));
        context.subscriptions.push(vscode.commands.registerCommand("cvi.openEventTimeline", () => {
            console.error("[CVI-TIMELINE] Opening event timeline panel");
            timelinePanel?.show();
        }));
        context.subscriptions.push(vscode.commands.registerCommand("cvi.openScriptEditor", async () => {
            await openScriptEditor();
        }));
        context.subscriptions.push(vscode.commands.registerCommand("cvi.createDefaultWorkspace", async (options) => {
            await createAndOpenDefaultWorkspace(context, options);
        }));
        context.subscriptions.push(new vscode.Disposable(() => {
            activeRouter?.dispose();
            activeRouter = null;
        }));
        if ((0, shared_1.isDebugModeEnabled)()) {
            timelinePanel.show();
        }
        if (!vscode.workspace.workspaceFolders?.length) {
            setTimeout(() => {
                void vscode.commands.executeCommand("cvi.createDefaultWorkspace", { auto: true });
            }, 0);
        }
        console.error(`${shared_1.LOG_PREFIX} core extension ready`, {
            requestId: null,
            sessionId: null,
            source: shared_1.EXTENSION_IDS.core,
            diagnostics: router.getDiagnostics()
        });
        (0, shared_1.logStartup)(shared_1.EXTENSION_IDS.core, "Activated");
        console.error("[CVI-INIT] ==================== EXTENSION ACTIVATION SUCCESS ====================");
        return { eventBus: shared_1.eventBus };
    }
    catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        const errorStack = error instanceof Error ? error.stack : "no stack trace";
        console.error("[CVI-FATAL-ERROR] ==================== EXTENSION ACTIVATION FAILED ====================");
        console.error("[CVI-FATAL-ERROR] Message:", errorMsg);
        console.error("[CVI-FATAL-ERROR] Stack:", errorStack);
        console.error("[CVI-FATAL-ERROR] Full error:", error);
        (0, shared_1.logStartup)(shared_1.EXTENSION_IDS.core, "Activation failed", error);
        void vscode.window.showErrorMessage(`CVI Python Core activation failed: ${errorMsg}. Check Output panel for details.`);
        throw error;
    }
}
function deactivate() {
    activeProjectConfig = null;
    activeSessionId = null;
    requestLifecycle?.dispose();
    requestLifecycle = null;
    timelinePanel?.dispose();
    timelinePanel = null;
    activeRouter?.dispose();
    activeRouter = null;
}
