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
const shared_1 = require("@cvi-python/shared");
const webview_1 = require("./webview");
/**
 * CVI Python UI Extension
 */
class UIExtension {
    constructor(context) {
        this.context = context;
        this.sessionId = null;
        this.panel = null;
    }
    activate() {
        this.log("UI extension activating");
        this.panel = vscode.window.createWebviewPanel('cviUI', 'CVI Dashboard', vscode.ViewColumn.One, {
            enableScripts: true,
            retainContextWhenHidden: true
        });
        this.panel.webview.html = this.getHtml(this.panel.webview);
        this.context.subscriptions.push(this.panel.webview.onDidReceiveMessage((message) => {
            this.handleWebviewMessage(message);
        }));
        this.context.subscriptions.push(this.panel.onDidDispose(() => {
            this.panel = null;
        }));
        this.context.subscriptions.push(new vscode.Disposable(shared_1.eventBus.subscribe("system:ack", (event) => {
            this.handleSystemAck(event);
        })));
        this.context.subscriptions.push(new vscode.Disposable(shared_1.eventBus.subscribe("data:update", (event) => {
            this.handleDataUpdate(event);
        })));
        this.context.subscriptions.push(new vscode.Disposable(shared_1.eventBus.subscribe("session:start", (event) => {
            this.handleSessionStart(event);
        })));
        this.log("UI extension ready");
    }
    getHtml(webview) {
        return (0, webview_1.getWebviewHtml)(webview, this.createNonce());
    }
    handleWebviewMessage(message) {
        if (!message || typeof message !== "object") {
            return;
        }
        const candidate = message;
        if (candidate.type !== "ui:click" || typeof candidate.payload?.elementId !== "string") {
            return;
        }
        const uiClickEvent = (0, shared_1.createEvent)("ui:click", shared_1.EXTENSION_IDS.ui, { elementId: candidate.payload.elementId }, typeof candidate.requestId === "string" ? candidate.requestId : null, this.sessionId ?? (typeof candidate.sessionId === "string" ? candidate.sessionId : null));
        shared_1.eventBus.publish(uiClickEvent);
        this.log(`Forwarded ${candidate.payload.elementId} click`, uiClickEvent);
    }
    handleSystemAck(event) {
        (0, shared_1.validateEvent)(event);
        this.postToWebview(event);
        const acknowledgedType = event.payload.acknowledgedType;
        if (acknowledgedType !== "session:start")
            return;
        this.sessionId = event.sessionId;
        const mountEvent = (0, shared_1.createEvent)("ui:mount", shared_1.EXTENSION_IDS.ui, { viewId: "voltage-reader" }, event.requestId, event.sessionId);
        shared_1.eventBus.publish(mountEvent);
        this.log("Published ui:mount", mountEvent);
        const subscribeEvent = (0, shared_1.createEvent)("ui:subscribe", shared_1.EXTENSION_IDS.ui, { topics: ["voltage", "stream", "status"] }, event.requestId, event.sessionId);
        shared_1.eventBus.publish(subscribeEvent);
        this.log("Published ui:subscribe", subscribeEvent);
    }
    handleDataUpdate(event) {
        (0, shared_1.validateEvent)(event);
        this.log("Received data:update", event);
        this.postToWebview(event);
    }
    handleSessionStart(event) {
        (0, shared_1.validateEvent)(event);
        if (event.source !== shared_1.EXTENSION_IDS.core || event.type !== "session:start") {
            return;
        }
        this.sessionId = event.sessionId;
        this.log("Session started", event);
        this.postToWebview(event);
    }
    postToWebview(event) {
        this.panel?.webview.postMessage(event);
    }
    createNonce() {
        return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    }
    log(message, event) {
        console.debug(`${shared_1.LOG_PREFIX} ${shared_1.EXTENSION_IDS.ui}: ${message}`, {
            type: event?.type ?? "unknown",
            requestId: event?.requestId ?? null,
            sessionId: event?.sessionId ?? null
        });
    }
}
function activate(context) {
    console.log("CVI UI extension activated");
    const uiExtension = new UIExtension(context);
    uiExtension.activate();
}
function deactivate() { }
