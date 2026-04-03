"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LifecycleManager = void 0;
const node_child_process_1 = require("node:child_process");
const node_path_1 = require("node:path");
const node_readline_1 = require("node:readline");
const shared_1 = require("@cvi-python/shared");
class LifecycleManager {
    constructor(options) {
        this.backendProcess = null;
        this.backendReady = false;
        this.started = false;
        this.outboundQueue = [];
        this.subscriptions = [];
        this.resolveReady = null;
        this.readyPromise = new Promise((resolve) => {
            this.resolveReady = resolve;
        });
        this.eventBus = options.eventBus;
        this.extensionId = options.extensionId;
    }
    async start() {
        if (this.started) {
            await this.readyPromise;
            return;
        }
        this.started = true;
        this.registerSubscriptions();
        this.startBackendProcess();
        await this.readyPromise;
    }
    isBackendReady() {
        return this.backendReady;
    }
    dispose() {
        for (const unsubscribe of this.subscriptions) {
            unsubscribe();
        }
        this.subscriptions.length = 0;
        if (this.backendProcess) {
            this.backendProcess.kill();
            this.backendProcess = null;
        }
    }
    registerSubscriptions() {
        this.subscriptions.push(this.eventBus.subscribe("system:ready", (event) => {
            (0, shared_1.validateEvent)(event);
            this.backendReady = true;
            this.log("backend ready received", event);
            this.flushOutboundQueue();
            if (this.resolveReady) {
                this.resolveReady();
                this.resolveReady = null;
            }
        }));
        this.subscriptions.push(this.eventBus.subscribe("session:start", (event) => {
            (0, shared_1.validateEvent)(event);
            if (event.type === 'session:start') {
                this.handleOutboundEvent(event);
            }
        }));
        this.subscriptions.push(this.eventBus.subscribe("ui:mount", (event) => {
            (0, shared_1.validateEvent)(event);
            if (event.type === 'ui:mount') {
                this.handleOutboundEvent(event);
            }
        }));
        this.subscriptions.push(this.eventBus.subscribe("ui:subscribe", (event) => {
            (0, shared_1.validateEvent)(event);
            if (event.type === 'ui:subscribe') {
                this.handleOutboundEvent(event);
            }
        }));
    }
    startBackendProcess() {
        const scriptPath = (0, node_path_1.resolve)(__dirname, "../../../python-backend/runtime.py");
        this.backendProcess = (0, node_child_process_1.spawn)("python3", [scriptPath], {
            stdio: ["pipe", "pipe", "pipe"]
        });
        this.log("starting backend process", {
            type: "system:ack",
            source: shared_1.EXTENSION_IDS.core,
            requestId: null,
            sessionId: null
        });
        const stdoutReader = (0, node_readline_1.createInterface)({
            input: this.backendProcess.stdout
        });
        stdoutReader.on("line", (line) => {
            this.handleBackendLine(line);
        });
        this.backendProcess.stderr.on("data", (chunk) => {
            const message = chunk.toString().trim();
            if (message.length > 0) {
                console.error(`${shared_1.LOG_PREFIX} backend stderr`, {
                    requestId: null,
                    sessionId: null,
                    message
                });
            }
        });
        this.backendProcess.on("exit", (code, signal) => {
            console.debug(`${shared_1.LOG_PREFIX} backend exited`, {
                requestId: null,
                sessionId: null,
                code,
                signal
            });
        });
    }
    handleBackendLine(line) {
        const result = (0, shared_1.validateBackendMessage)(line);
        if (!result.success || !result.event) {
            // Invalid message discarded (error already logged by validator)
            return;
        }
        this.log("publishing backend event", result.event);
        this.eventBus.publish(result.event);
    }
    handleOutboundEvent(event) {
        if (!this.backendReady) {
            this.outboundQueue.push(event);
            this.log("queueing outbound event", event);
            return;
        }
        this.sendToBackend(event);
    }
    flushOutboundQueue() {
        while (this.outboundQueue.length > 0) {
            const nextEvent = this.outboundQueue.shift();
            if (nextEvent) {
                this.sendToBackend(nextEvent);
            }
        }
    }
    sendToBackend(event) {
        if (!this.backendProcess) {
            throw new Error("Backend process is not available.");
        }
        (0, shared_1.validateEvent)(event);
        this.backendProcess.stdin.write(`${JSON.stringify(event)}\n`);
        this.log("sent event to backend", event);
    }
    log(message, event) {
        console.debug(`${shared_1.LOG_PREFIX} ${message}`, {
            type: event.type,
            source: event.source,
            requestId: event.requestId,
            sessionId: event.sessionId,
            backendReady: this.backendReady,
            queuedEvents: this.outboundQueue.length
        });
    }
}
exports.LifecycleManager = LifecycleManager;
