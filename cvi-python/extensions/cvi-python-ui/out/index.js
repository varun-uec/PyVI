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
const schemaLoader_1 = require("./schemaLoader");
const webview_1 = require("./webview");
class UIExtension {
    constructor(context, sharedEventBus, schema, schemaPath, requestLifecycle, workspaceAvailable) {
        this.context = context;
        this.sharedEventBus = sharedEventBus;
        this.requestLifecycle = requestLifecycle;
        this.workspaceAvailable = workspaceAvailable;
        this.sessionId = null;
        this.panel = null;
        this.autoRestartTimer = null;
        this.autoRestartSuppressedUntil = 0;
        this.schema = schema;
        this.schemaPath = schemaPath;
    }
    activate() {
        this.log("UI extension activating");
        this.panel = vscode.window.createWebviewPanel("cviUI", this.schema.title || "CVI Dashboard", vscode.ViewColumn.One, {
            enableScripts: true,
            retainContextWhenHidden: true
        });
        this.panel.webview.html = this.getHtml(this.panel.webview);
        this.context.subscriptions.push(this.panel.webview.onDidReceiveMessage((message) => {
            this.handleWebviewMessage(message);
        }));
        this.context.subscriptions.push(this.panel.onDidDispose(() => {
            if (this.autoRestartTimer) {
                clearTimeout(this.autoRestartTimer);
                this.autoRestartTimer = null;
            }
            this.panel = null;
        }));
        this.context.subscriptions.push(vscode.workspace.onDidSaveTextDocument((document) => {
            this.handleDocumentSaved(document);
        }));
        this.context.subscriptions.push(new vscode.Disposable(this.sharedEventBus.subscribe("system:ack", (event) => {
            this.handleSystemAck(event);
        })));
        this.context.subscriptions.push(new vscode.Disposable(this.sharedEventBus.subscribe("system:error", (event) => {
            this.handleSystemError(event);
        })));
        this.context.subscriptions.push(new vscode.Disposable(this.sharedEventBus.subscribe("data:update", (event) => {
            this.handleDataUpdate(event);
        })));
        this.context.subscriptions.push(new vscode.Disposable(this.sharedEventBus.subscribeAll((event) => {
            if (event.type !== "instrument:status") {
                return;
            }
            this.handleInstrumentStatus(event);
        })));
        this.context.subscriptions.push(new vscode.Disposable(this.sharedEventBus.subscribe("session:start", (event) => {
            this.handleSessionStart(event);
        })));
        this.log("UI extension ready");
    }
    postFailure(failure) {
        this.postToWebview({
            type: "request:failure",
            requestId: failure.requestId,
            payload: {
                reason: failure.reason,
                trace: failure.trace
            }
        });
    }
    getHtml(webview) {
        return (0, webview_1.getWebviewHtml)(webview, this.createNonce(), this.schema, {
            workspaceAvailable: this.workspaceAvailable
        });
    }
    handleWebviewMessage(message) {
        if (!message || typeof message !== "object") {
            return;
        }
        const candidate = message;
        if (candidate.type === "session:start") {
            this.autoRestartSuppressedUntil = Date.now() + 1000;
            this.postToWebview({ type: "run:status", status: this.sessionId ? "Restarting..." : "Running..." });
            if (typeof candidate.requestId === "string") {
                this.requestLifecycle.registerRequest(candidate.requestId, {
                    eventType: "session:start",
                    sessionId: this.sessionId,
                    source: shared_1.EXTENSION_IDS.core,
                    expectsResponse: false
                });
            }
            void vscode.commands.executeCommand("cvi.startSession", {
                requestId: typeof candidate.requestId === "string" ? candidate.requestId : undefined
            }).then(undefined, (error) => {
                const message = error instanceof Error ? error.message : String(error);
                if (typeof candidate.requestId === "string") {
                    this.requestLifecycle.handleFailure(candidate.requestId, "backend_error", {
                        message
                    });
                }
                this.postToWebview({ type: "run:status", status: "Stopped" });
            });
            return;
        }
        if (candidate.type === "session:stop") {
            this.autoRestartSuppressedUntil = Date.now() + 1000;
            if (!this.sessionId) {
                if (typeof candidate.requestId === "string") {
                    this.requestLifecycle.handleFailure(candidate.requestId, "backend_error", {
                        message: "No active session to stop"
                    });
                }
                return;
            }
            if (typeof candidate.requestId === "string") {
                this.requestLifecycle.registerRequest(candidate.requestId, {
                    eventType: "session:stop",
                    sessionId: this.sessionId,
                    source: shared_1.EXTENSION_IDS.core,
                    expectsResponse: false
                });
            }
            void vscode.commands.executeCommand("cvi.stopSession", {
                requestId: typeof candidate.requestId === "string" ? candidate.requestId : undefined
            }).then(undefined, (error) => {
                const message = error instanceof Error ? error.message : String(error);
                if (typeof candidate.requestId === "string") {
                    this.requestLifecycle.handleFailure(candidate.requestId, "backend_error", {
                        message
                    });
                }
                this.postToWebview({ type: "run:status", status: this.sessionId ? "Running..." : "Stopped" });
            });
            return;
        }
        if (candidate.type === "script:open") {
            void vscode.commands.executeCommand("cvi.openScriptEditor");
            return;
        }
        if (candidate.type === "workspace:create") {
            void vscode.commands.executeCommand("cvi.createDefaultWorkspace");
            return;
        }
        if (candidate.type === "schema:updateLayout") {
            const controlId = typeof candidate.payload?.controlId === "string" ? candidate.payload.controlId : null;
            const layout = candidate.payload?.layout;
            if (controlId && layout) {
                this.handleSchemaLayoutUpdate(controlId, layout);
            }
            return;
        }
        if (candidate.type === "schema:createControl") {
            const control = candidate.payload?.control;
            const panelId = typeof candidate.payload?.panelId === "string" ? candidate.payload.panelId : null;
            if (control && control.id) {
                this.handleSchemaControlCreation(control, panelId);
            }
            return;
        }
        if (candidate.type === "schema:replacePanels") {
            const panels = candidate.payload?.panels;
            if (Array.isArray(panels)) {
                this.handleSchemaPanelsReplace(panels);
            }
            return;
        }
        if (candidate.type !== "ui:click" || typeof candidate.payload?.action !== "string") {
            return;
        }
        const uiClickEvent = (0, shared_1.createEvent)("ui:click", shared_1.EXTENSION_IDS.ui, {
            action: candidate.payload.action,
            value: candidate.payload.value
        }, typeof candidate.requestId === "string" ? candidate.requestId : null, this.sessionId ?? (typeof candidate.sessionId === "string" ? candidate.sessionId : null));
        if (uiClickEvent.requestId) {
            this.requestLifecycle.registerRequest(uiClickEvent.requestId, {
                eventType: uiClickEvent.type,
                sessionId: uiClickEvent.sessionId,
                source: uiClickEvent.source,
                expectsResponse: true,
                details: {
                    action: candidate.payload.action
                }
            });
        }
        this.sharedEventBus.publish(uiClickEvent);
        this.log(`Forwarded ${candidate.payload.action} action`, uiClickEvent);
    }
    handleSystemAck(event) {
        (0, shared_1.validateEvent)(event);
        if (event.requestId && this.requestLifecycle.getRequest(event.requestId)) {
            this.requestLifecycle.markAcknowledged(event.requestId, event);
        }
        this.postToWebview(event);
        const acknowledgedType = event.payload.acknowledgedType;
        if (acknowledgedType === "session:start") {
            this.postToWebview({ type: "run:status", status: "Running..." });
            this.log("Received system:ack for session:start", event);
        }
        else if (acknowledgedType === "session:stop") {
            this.sessionId = null;
            this.postToWebview({ type: "run:status", status: "Stopped" });
            this.log("Received system:ack for session:stop", event);
        }
    }
    handleDataUpdate(event) {
        (0, shared_1.validateEvent)(event);
        if (event.requestId) {
            const request = this.requestLifecycle.getRequest(event.requestId);
            if (request?.expectsResponse) {
                this.requestLifecycle.markCompleted(event.requestId, event);
            }
        }
        this.log("Received data:update", event);
        this.postToWebview(event);
    }
    handleInstrumentStatus(event) {
        (0, shared_1.validateEvent)(event);
        this.log("Received instrument:status", event);
        this.postToWebview(event);
    }
    handleSystemError(event) {
        (0, shared_1.validateEvent)(event);
        const managedRequest = event.requestId
            ? this.requestLifecycle.getRequest(event.requestId)
            : undefined;
        if (managedRequest?.trace.some((entry) => entry.eventType === "session:start")) {
            this.sessionId = null;
            this.postToWebview({ type: "run:status", status: "Stopped" });
            this.postToWebview({ type: "session:stop" });
        }
        if (event.requestId && this.requestLifecycle.getRequest(event.requestId)) {
            this.requestLifecycle.handleFailure(event.requestId, "backend_error", {
                error: event.payload.error ?? "Backend error",
                details: event.payload.details ?? null
            });
        }
        this.postToWebview({
            type: "request:failure",
            requestId: event.requestId,
            payload: {
                reason: "backend_error",
                message: event.payload.error ?? "Backend error"
            }
        });
    }
    handleSessionStart(event) {
        (0, shared_1.validateEvent)(event);
        if (event.source !== shared_1.EXTENSION_IDS.core || event.type !== "session:start") {
            return;
        }
        if (this.sessionId && this.sessionId !== event.sessionId) {
            for (const request of this.requestLifecycle.getActiveRequests()) {
                this.requestLifecycle.handleFailure(request.requestId, request.acknowledgedAt === null ? "missing_ack" : "missing_response", {
                    stage: "session_reset",
                    previousSessionId: this.sessionId,
                    nextSessionId: event.sessionId
                });
            }
        }
        this.postToWebview({
            type: "run:status",
            status: this.sessionId && this.sessionId !== event.sessionId ? "Restarting..." : "Running..."
        });
        this.sessionId = event.sessionId;
        this.log("Session started", event);
        this.postToWebview(event);
        const mountEvent = (0, shared_1.createEvent)("ui:mount", shared_1.EXTENSION_IDS.ui, { viewId: "dynamic-dashboard" }, this.createRequestId("ui-mount"), event.sessionId);
        if (mountEvent.requestId) {
            this.requestLifecycle.registerRequest(mountEvent.requestId, {
                eventType: mountEvent.type,
                sessionId: mountEvent.sessionId,
                source: mountEvent.source,
                expectsResponse: false
            });
        }
        this.sharedEventBus.publish(mountEvent);
        this.log("Published ui:mount", mountEvent);
        const controlTopics = (0, shared_1.getAllControls)(this.schema).map((control) => control.binding || control.id);
        const subscribeEvent = (0, shared_1.createEvent)("ui:subscribe", shared_1.EXTENSION_IDS.ui, { topics: controlTopics }, this.createRequestId("ui-subscribe"), event.sessionId);
        if (subscribeEvent.requestId) {
            this.requestLifecycle.registerRequest(subscribeEvent.requestId, {
                eventType: subscribeEvent.type,
                sessionId: subscribeEvent.sessionId,
                source: subscribeEvent.source,
                expectsResponse: false
            });
        }
        this.sharedEventBus.publish(subscribeEvent);
        this.log("Published ui:subscribe", subscribeEvent);
    }
    persistSchema() {
        if (!this.schemaPath) {
            console.error("[CVI UI] Schema path missing, cannot persist layout changes.");
            return;
        }
        try {
            (0, schemaLoader_1.saveSchemaToFile)(this.schema, this.schemaPath);
        }
        catch (error) {
            const message = error instanceof Error ? error.stack ?? error.message : String(error);
            console.error(`[CVI UI] Failed to persist schema: ${message}`);
        }
    }
    handleSchemaLayoutUpdate(controlId, layout) {
        const control = (0, shared_1.findControlById)(this.schema, controlId);
        if (!control) {
            console.warn(`[CVI UI] Layout update target not found: ${controlId}`);
            return;
        }
        control.layout = {
            ...(control.layout || {}),
            ...layout
        };
        this.persistSchema();
    }
    handleSchemaControlCreation(control, panelId) {
        const panels = this.schema.panels || [];
        let targetPanel = panelId ? panels.find((panel) => panel.id === panelId) : panels[0];
        if (!targetPanel && panels.length === 0) {
            targetPanel = {
                id: panelId || "main_panel",
                controls: []
            };
            this.schema.panels = [targetPanel];
        }
        if (!targetPanel) {
            console.warn(`[CVI UI] Failed to add control ${control.id}: no panels available.`);
            return;
        }
        targetPanel.controls.push(control);
        if (this.schema.panels?.[0] === targetPanel) {
            this.schema.controls = targetPanel.controls;
        }
        this.persistSchema();
    }
    handleSchemaPanelsReplace(panels) {
        this.schema.panels = JSON.parse(JSON.stringify(panels));
        this.schema.controls = this.schema.panels?.[0]?.controls ?? [];
        this.persistSchema();
    }
    postToWebview(message) {
        this.panel?.webview.postMessage(message);
    }
    handleDocumentSaved(document) {
        const filePath = document.uri.fsPath;
        const fileName = path.basename(filePath);
        if (this.schemaPath && path.resolve(filePath) === path.resolve(this.schemaPath)) {
            try {
                this.schema = (0, schemaLoader_1.loadSchemaFromFile)(this.schemaPath);
                if (this.panel) {
                    this.panel.title = this.schema.title || "CVI Dashboard";
                    this.panel.webview.html = this.getHtml(this.panel.webview);
                }
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                console.error(`[CVI UI] Failed to reload schema from disk: ${message}`);
            }
        }
        if (Date.now() < this.autoRestartSuppressedUntil || !this.sessionId) {
            return;
        }
        if (fileName !== "main.py" && fileName !== "ui-layout.json") {
            return;
        }
        if (this.autoRestartTimer) {
            clearTimeout(this.autoRestartTimer);
        }
        this.autoRestartTimer = setTimeout(() => {
            this.autoRestartTimer = null;
            if (!this.sessionId) {
                return;
            }
            this.postToWebview({ type: "run:status", status: "Restarting..." });
            void vscode.commands.executeCommand("cvi.startSession");
        }, 300);
    }
    createNonce() {
        return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    }
    createRequestId(prefix) {
        return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    log(message, event) {
        console.debug(`${shared_1.LOG_PREFIX} ${shared_1.EXTENSION_IDS.ui}: ${message}`, {
            type: event?.type ?? "unknown",
            requestId: event?.requestId ?? null,
            sessionId: event?.sessionId ?? null
        });
    }
}
async function activate(context) {
    const channel = (0, shared_1.getOutputChannel)();
    context.subscriptions.push(channel);
    (0, shared_1.logStartup)(shared_1.EXTENSION_IDS.ui, "Activation start");
    try {
        let sharedEventBus = shared_1.eventBus;
        const coreExtension = vscode.extensions.getExtension("varun.cvi-python-core");
        if (coreExtension) {
            const exports = await coreExtension.activate();
            if (exports && exports.eventBus) {
                sharedEventBus = exports.eventBus;
            }
        }
        const dataExtension = vscode.extensions.getExtension("varun.cvi-python-data");
        if (dataExtension) {
            await dataExtension.activate();
        }
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        const workspaceAvailable = Boolean(workspaceFolder);
        const workspacePath = workspaceFolder?.uri.fsPath ?? null;
        const { schema, schemaPath } = workspacePath
            ? (0, schemaLoader_1.loadLayoutSchema)(workspacePath)
            : { schema: (0, schemaLoader_1.loadDefaultSchema)(), schemaPath: "" };
        const requestLifecycle = new shared_1.RequestLifecycleManager({
            module: "CVI_UI_REQUESTS",
            onFailure: (failure) => {
                channel.appendLine(JSON.stringify({
                    module: shared_1.EXTENSION_IDS.ui,
                    message: "Request failed",
                    timestamp: Date.now(),
                    requestId: failure.requestId,
                    reason: failure.reason
                }));
                uiExtension?.postFailure(failure);
            }
        });
        context.subscriptions.push(new vscode.Disposable(() => {
            requestLifecycle.dispose();
        }));
        let uiExtension = new UIExtension(context, sharedEventBus, schema, schemaPath, requestLifecycle, workspaceAvailable);
        uiExtension.activate();
        (0, shared_1.logStartup)(shared_1.EXTENSION_IDS.ui, "Activated");
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`${shared_1.LOG_PREFIX} ${shared_1.EXTENSION_IDS.ui}: activation failed`, {
            type: "unknown",
            requestId: null,
            sessionId: null,
            error: message
        });
        (0, shared_1.logStartup)(shared_1.EXTENSION_IDS.ui, "Activation failed", error);
        void vscode.window.showErrorMessage(`CVI UI activation failed: ${message}`);
    }
}
function deactivate() { }
