"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.eventBus = exports.EventBus = void 0;
const index_1 = require("./index");
const logger_1 = require("./logger");
const logger = (0, logger_1.createLogger)("EVENT_BUS");
class EventBus {
    constructor() {
        this.subscriptions = [];
        this.subscriptionId = 0;
        this.anySubscriptions = new Set();
    }
    subscribe(eventType, handler) {
        const localId = this.subscriptionId++;
        this.subscriptions.push({
            id: localId,
            eventType,
            handler: handler
        });
        return () => {
            const index = this.subscriptions.findIndex((sub) => sub.id === localId);
            if (index !== -1) {
                this.subscriptions.splice(index, 1);
            }
        };
    }
    subscribeAll(handler) {
        this.anySubscriptions.add(handler);
        return () => {
            this.anySubscriptions.delete(handler);
        };
    }
    publish(event) {
        // Validate event before publishing
        try {
            (0, index_1.validateEvent)(event);
        }
        catch (error) {
            logger.error("failed to publish event - validation error", {
                error: error instanceof Error ? error.message : "unknown error",
                event
            });
            throw error;
        }
        this.log("publishing event", event, {
            anySubscriberCount: this.anySubscriptions.size
        });
        // Find all matching handlers for this event type
        const matchingSubscriptions = this.subscriptions.filter((sub) => sub.eventType === event.type);
        if (matchingSubscriptions.length === 0 && this.anySubscriptions.size === 0) {
            this.log("no subscribers for event type", event);
            return;
        }
        // Execute handlers with Promise.allSettled for error isolation
        const handlerPromises = matchingSubscriptions.map((sub) => Promise.resolve().then(() => {
            try {
                sub.handler(event);
            }
            catch (error) {
                logger.event("error", event, "typed handler error", {
                    subscriberType: sub.eventType,
                    error: error instanceof Error ? error.message : "unknown error"
                });
                throw error;
            }
        }));
        for (const handler of this.anySubscriptions) {
            handlerPromises.push(Promise.resolve().then(() => {
                try {
                    handler(event);
                }
                catch (error) {
                    logger.event("error", event, "global handler error", {
                        error: error instanceof Error ? error.message : "unknown error"
                    });
                    throw error;
                }
            }));
        }
        Promise.allSettled(handlerPromises).then((results) => {
            const failedCount = results.filter((r) => r.status === "rejected").length;
            if (failedCount > 0) {
                logger.event("error", event, "handler execution failures", {
                    failedCount,
                    totalHandlers: results.length
                });
            }
        });
    }
    log(message, event, details) {
        logger.event("debug", event, message, {
            subscriberCount: this.subscriptions.filter((s) => s.eventType === event.type).length,
            ...(details ?? {})
        });
    }
}
exports.EventBus = EventBus;
exports.eventBus = new EventBus();
