"use strict";
/**
 * Load Test - Moderate concurrent request verification
 *
 * Simulates 50+ requests/sec and verifies:
 * - requestIds remain consistent
 * - request lifecycle drains correctly
 * - no request stays active after completion
 */
Object.defineProperty(exports, "__esModule", { value: true });
const shared_1 = require("@cvi-python/shared");
class LoadTest {
    constructor(bus) {
        this.bus = bus;
        this.lifecycle = new shared_1.RequestLifecycleManager({
            module: "LOAD_TEST",
            defaultTimeoutMs: 5000
        });
    }
    async run() {
        const requestCount = 60;
        const sessionId = `load-session-${Date.now()}`;
        const requestIds = [];
        const unsubscribe = this.bus.subscribeAll((event) => {
            if (!event.requestId) {
                return;
            }
            switch (event.type) {
                case "ui:click":
                    this.lifecycle.registerRequest(event.requestId, {
                        eventType: event.type,
                        sessionId: event.sessionId,
                        source: event.source,
                        expectsResponse: true
                    });
                    break;
                case "system:ack":
                    this.lifecycle.markAcknowledged(event.requestId, event);
                    break;
                case "data:update":
                    this.lifecycle.markCompleted(event.requestId, event);
                    break;
            }
        });
        try {
            for (let index = 0; index < requestCount; index += 1) {
                const requestId = `load-${index}-${Date.now()}`;
                requestIds.push(requestId);
                this.bus.publish((0, shared_1.createEvent)("ui:click", shared_1.EXTENSION_IDS.ui, { action: "read_voltage" }, requestId, sessionId));
                this.bus.publish((0, shared_1.createEvent)("system:ack", shared_1.EXTENSION_IDS.backend, { acknowledgedType: "ui:click" }, requestId, sessionId));
                this.bus.publish((0, shared_1.createEvent)("data:update", shared_1.EXTENSION_IDS.data, {
                    topics: ["voltage"],
                    data: { voltage: 5 + index / 100 }
                }, requestId, sessionId));
            }
            await new Promise((resolve) => setTimeout(resolve, 50));
            const activeRequests = this.lifecycle.getActiveRequests();
            const failed = requestIds.filter((requestId) => {
                const request = this.lifecycle.getRequest(requestId);
                return !request || request.status !== "completed";
            });
            console.log("[LOAD TEST] request count:", requestCount);
            console.log("[LOAD TEST] active requests after drain:", activeRequests.length);
            console.log("[LOAD TEST] failed requests:", failed.length);
            if (activeRequests.length > 0 || failed.length > 0) {
                return 1;
            }
            return 0;
        }
        finally {
            unsubscribe();
            this.lifecycle.dispose();
        }
    }
}
async function main() {
    const test = new LoadTest(shared_1.eventBus);
    const exitCode = await test.run();
    process.exitCode = exitCode;
}
void main();
