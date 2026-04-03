"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
const shared_1 = require("@cvi-python/shared");
const eventRouter_1 = require("./eventRouter");
async function activate(context) {
    console.debug(`${shared_1.LOG_PREFIX} activating core extension`, {
        requestId: null,
        sessionId: null,
        source: shared_1.EXTENSION_IDS.core
    });
    const router = new eventRouter_1.EventRouter({ extensionId: shared_1.EXTENSION_IDS.core, eventBus: shared_1.eventBus });
    await router.start();
    const sessionId = `session-${Date.now()}`;
    const sessionStartEvent = (0, shared_1.createEvent)("session:start", shared_1.EXTENSION_IDS.core, { trigger: "user" }, `session-start-${Date.now()}`, sessionId);
    shared_1.eventBus.publish(sessionStartEvent);
    console.debug(`${shared_1.LOG_PREFIX} core extension ready`, {
        requestId: null,
        sessionId,
        source: shared_1.EXTENSION_IDS.core,
        diagnostics: router.getDiagnostics()
    });
}
