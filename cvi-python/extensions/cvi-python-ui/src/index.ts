import * as vscode from "vscode";
import * as path from "node:path";
import {
  AppEvent,
  Control,
  ControlLayout,
  createEvent,
  eventBus,
  EventBus,
  EXTENSION_IDS,
  findControlById,
  getAllControls,
  getOutputChannel,
  logStartup,
  LOG_PREFIX,
  PageSchema,
  RequestFailure,
  RequestLifecycleManager,
  validateEvent,
} from "@cvi-python/shared";
import { loadDefaultSchema, loadLayoutSchema, loadSchemaFromFile, saveSchemaToFile } from "./schemaLoader";
import { getWebviewHtml } from "./webview";

class UIExtension {
  private sessionId: string | null = null;
  private panel: vscode.WebviewPanel | null = null;
  private schema: PageSchema;
  private schemaPath: string;
  private autoRestartTimer: NodeJS.Timeout | null = null;
  private autoRestartSuppressedUntil = 0;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly sharedEventBus: EventBus,
    schema: PageSchema,
    schemaPath: string,
    private readonly requestLifecycle: RequestLifecycleManager,
    private readonly workspaceAvailable: boolean
  ) {
    this.schema = schema;
    this.schemaPath = schemaPath;
  }

  activate(): void {
    this.log("UI extension activating");

    this.panel = vscode.window.createWebviewPanel(
      "cviUI",
      this.schema.title || "CVI Dashboard",
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true
      }
    );

    this.panel.webview.html = this.getHtml(this.panel.webview);
    this.context.subscriptions.push(
      this.panel.webview.onDidReceiveMessage((message) => {
        this.handleWebviewMessage(message);
      })
    );

    this.context.subscriptions.push(
      this.panel.onDidDispose(() => {
        if (this.autoRestartTimer) {
          clearTimeout(this.autoRestartTimer);
          this.autoRestartTimer = null;
        }
        this.panel = null;
      })
    );

    this.context.subscriptions.push(
      vscode.workspace.onDidSaveTextDocument((document) => {
        this.handleDocumentSaved(document);
      })
    );

    this.context.subscriptions.push(
      new vscode.Disposable(
        this.sharedEventBus.subscribe("system:ack", (event: AppEvent) => {
          this.handleSystemAck(event);
        })
      )
    );

    this.context.subscriptions.push(
      new vscode.Disposable(
        this.sharedEventBus.subscribe("system:error", (event: AppEvent) => {
          this.handleSystemError(event);
        })
      )
    );

    this.context.subscriptions.push(
      new vscode.Disposable(
        this.sharedEventBus.subscribe("data:update", (event: AppEvent) => {
          this.handleDataUpdate(event);
        })
      )
    );

    this.context.subscriptions.push(
      new vscode.Disposable(
        this.sharedEventBus.subscribeAll((event: AppEvent) => {
          if (event.type !== "instrument:status") {
            return;
          }
          this.handleInstrumentStatus(event);
        })
      )
    );

    this.context.subscriptions.push(
      new vscode.Disposable(
        this.sharedEventBus.subscribe("session:start", (event: AppEvent) => {
          this.handleSessionStart(event);
        })
      )
    );

    this.log("UI extension ready");
  }

  postFailure(failure: RequestFailure): void {
    this.postToWebview({
      type: "request:failure",
      requestId: failure.requestId,
      payload: {
        reason: failure.reason,
        trace: failure.trace
      }
    });
  }

  private getHtml(webview: vscode.Webview): string {
    return getWebviewHtml(webview, this.createNonce(), this.schema, {
      workspaceAvailable: this.workspaceAvailable
    });
  }

  private handleWebviewMessage(message: unknown): void {
    if (!message || typeof message !== "object") {
      return;
    }

    const candidate = message as {
      type?: unknown;
      requestId?: unknown;
      sessionId?: unknown;
      payload?: Record<string, unknown> & {
        action?: unknown;
        value?: unknown;
      };
    };

    if (candidate.type === "session:start") {
      this.autoRestartSuppressedUntil = Date.now() + 1000;
      this.postToWebview({ type: "run:status", status: this.sessionId ? "Restarting..." : "Running..." });
      if (typeof candidate.requestId === "string") {
        this.requestLifecycle.registerRequest(candidate.requestId, {
          eventType: "session:start",
          sessionId: this.sessionId,
          source: EXTENSION_IDS.core,
          expectsResponse: false
        });
      }

      void vscode.commands.executeCommand("cvi.startSession", {
        requestId: typeof candidate.requestId === "string" ? candidate.requestId : undefined
      }).then(undefined, (error: unknown) => {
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
          source: EXTENSION_IDS.core,
          expectsResponse: false
        });
      }

      void vscode.commands.executeCommand("cvi.stopSession", {
        requestId: typeof candidate.requestId === "string" ? candidate.requestId : undefined
      }).then(undefined, (error: unknown) => {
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
      const layout = candidate.payload?.layout as ControlLayout | undefined;
      if (controlId && layout) {
        this.handleSchemaLayoutUpdate(controlId, layout);
      }
      return;
    }

    if (candidate.type === "schema:createControl") {
      const control = candidate.payload?.control as Control | undefined;
      const panelId = typeof candidate.payload?.panelId === "string" ? candidate.payload.panelId : null;
      if (control && control.id) {
        this.handleSchemaControlCreation(control, panelId);
      }
      return;
    }

    if (candidate.type === "schema:replacePanels") {
      const panels = candidate.payload?.panels as PageSchema["panels"];
      if (Array.isArray(panels)) {
        this.handleSchemaPanelsReplace(panels);
      }
      return;
    }

    if (candidate.type !== "ui:click" || typeof candidate.payload?.action !== "string") {
      return;
    }

    const uiClickEvent = createEvent(
      "ui:click",
      EXTENSION_IDS.ui,
      {
        action: candidate.payload.action,
        value: candidate.payload.value
      },
      typeof candidate.requestId === "string" ? candidate.requestId : null,
      this.sessionId ?? (typeof candidate.sessionId === "string" ? candidate.sessionId : null)
    );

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

  private handleSystemAck(event: AppEvent): void {
    validateEvent(event);

    if (event.requestId && this.requestLifecycle.getRequest(event.requestId)) {
      this.requestLifecycle.markAcknowledged(event.requestId, event);
    }

    this.postToWebview(event);

    const acknowledgedType = (event.payload as { acknowledgedType?: string }).acknowledgedType;
    if (acknowledgedType === "session:start") {
      this.postToWebview({ type: "run:status", status: "Running..." });
      this.log("Received system:ack for session:start", event);
    } else if (acknowledgedType === "session:stop") {
      this.sessionId = null;
      this.postToWebview({ type: "run:status", status: "Stopped" });
      this.log("Received system:ack for session:stop", event);
    }
  }

  private handleDataUpdate(event: AppEvent): void {
    validateEvent(event);

    if (event.requestId) {
      const request = this.requestLifecycle.getRequest(event.requestId);
      if (request?.expectsResponse) {
        this.requestLifecycle.markCompleted(event.requestId, event);
      }
    }

    this.log("Received data:update", event);
    this.postToWebview(event);
  }

  private handleInstrumentStatus(event: AppEvent): void {
    validateEvent(event);
    this.log("Received instrument:status", event);
    this.postToWebview(event);
  }

  private handleSystemError(event: AppEvent): void {
    validateEvent(event);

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
        error: (event.payload as { error?: string }).error ?? "Backend error",
        details: (event.payload as { details?: string }).details ?? null
      });
    }

    this.postToWebview({
      type: "request:failure",
      requestId: event.requestId,
      payload: {
        reason: "backend_error",
        message: (event.payload as { error?: string }).error ?? "Backend error"
      }
    });
  }

  private handleSessionStart(event: AppEvent): void {
    validateEvent(event);

    if (event.source !== EXTENSION_IDS.core || event.type !== "session:start") {
      return;
    }

    if (this.sessionId && this.sessionId !== event.sessionId) {
      for (const request of this.requestLifecycle.getActiveRequests()) {
        this.requestLifecycle.handleFailure(
          request.requestId,
          request.acknowledgedAt === null ? "missing_ack" : "missing_response",
          {
            stage: "session_reset",
            previousSessionId: this.sessionId,
            nextSessionId: event.sessionId
          }
        );
      }
    }

    this.postToWebview({
      type: "run:status",
      status: this.sessionId && this.sessionId !== event.sessionId ? "Restarting..." : "Running..."
    });
    this.sessionId = event.sessionId;
    this.log("Session started", event);
    this.postToWebview(event);

    const mountEvent = createEvent(
      "ui:mount",
      EXTENSION_IDS.ui,
      { viewId: "dynamic-dashboard" },
      this.createRequestId("ui-mount"),
      event.sessionId
    );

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

    const controlTopics = getAllControls(this.schema).map((control) => control.binding || control.id);
    const subscribeEvent = createEvent(
      "ui:subscribe",
      EXTENSION_IDS.ui,
      { topics: controlTopics },
      this.createRequestId("ui-subscribe"),
      event.sessionId
    );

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

  private persistSchema(): void {
    if (!this.schemaPath) {
      console.error("[CVI UI] Schema path missing, cannot persist layout changes.");
      return;
    }

    try {
      saveSchemaToFile(this.schema, this.schemaPath);
    } catch (error) {
      const message = error instanceof Error ? error.stack ?? error.message : String(error);
      console.error(`[CVI UI] Failed to persist schema: ${message}`);
    }
  }

  private handleSchemaLayoutUpdate(controlId: string, layout: ControlLayout): void {
    const control = findControlById(this.schema, controlId);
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

  private handleSchemaControlCreation(control: Control, panelId: string | null): void {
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

  private handleSchemaPanelsReplace(panels: PageSchema["panels"]): void {
    this.schema.panels = JSON.parse(JSON.stringify(panels));
    this.schema.controls = this.schema.panels?.[0]?.controls ?? [];
    this.persistSchema();
  }

  private postToWebview(message: AppEvent | Record<string, unknown>): void {
    this.panel?.webview.postMessage(message);
  }

  private handleDocumentSaved(document: vscode.TextDocument): void {
    const filePath = document.uri.fsPath;
    const fileName = path.basename(filePath);

    if (this.schemaPath && path.resolve(filePath) === path.resolve(this.schemaPath)) {
      try {
        this.schema = loadSchemaFromFile(this.schemaPath);
        if (this.panel) {
          this.panel.title = this.schema.title || "CVI Dashboard";
          this.panel.webview.html = this.getHtml(this.panel.webview);
        }
      } catch (error) {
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

  private createNonce(): string {
    return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }

  private createRequestId(prefix: string): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  private log(message: string, event?: AppEvent): void {
    console.debug(`${LOG_PREFIX} ${EXTENSION_IDS.ui}: ${message}`, {
      type: event?.type ?? "unknown",
      requestId: event?.requestId ?? null,
      sessionId: event?.sessionId ?? null
    });
  }
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const channel = getOutputChannel();
  context.subscriptions.push(channel);
  logStartup(EXTENSION_IDS.ui, "Activation start");

  try {
    let sharedEventBus = eventBus;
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
      ? loadLayoutSchema(workspacePath)
      : { schema: loadDefaultSchema(), schemaPath: "" };

    const requestLifecycle = new RequestLifecycleManager({
      module: "CVI_UI_REQUESTS",
      onFailure: (failure: RequestFailure) => {
        channel.appendLine(
          JSON.stringify({
            module: EXTENSION_IDS.ui,
            message: "Request failed",
            timestamp: Date.now(),
            requestId: failure.requestId,
            reason: failure.reason
          })
        );
        uiExtension?.postFailure(failure);
      }
    });
    context.subscriptions.push(
      new vscode.Disposable(() => {
        requestLifecycle.dispose();
      })
    );

    let uiExtension: UIExtension | null = new UIExtension(
      context,
      sharedEventBus,
      schema,
      schemaPath,
      requestLifecycle,
      workspaceAvailable
    );
    uiExtension.activate();

    logStartup(EXTENSION_IDS.ui, "Activated");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${LOG_PREFIX} ${EXTENSION_IDS.ui}: activation failed`, {
      type: "unknown",
      requestId: null,
      sessionId: null,
      error: message
    });
    logStartup(EXTENSION_IDS.ui, "Activation failed", error);
    void vscode.window.showErrorMessage(`CVI UI activation failed: ${message}`);
  }
}

export function deactivate(): void {}
