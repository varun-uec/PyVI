import { EventBus, EventSource } from "@cvi-python/shared";
export declare class LifecycleManager {
    private backendProcess;
    private backendReady;
    private started;
    private readonly outboundQueue;
    private readonly subscriptions;
    private readonly readyPromise;
    private resolveReady;
    private readonly eventBus;
    private readonly extensionId;
    constructor(options: {
        eventBus: EventBus;
        extensionId: EventSource;
    });
    start(): Promise<void>;
    isBackendReady(): boolean;
    dispose(): void;
    private registerSubscriptions;
    private startBackendProcess;
    private handleBackendLine;
    private handleOutboundEvent;
    private flushOutboundQueue;
    private sendToBackend;
    private log;
}
