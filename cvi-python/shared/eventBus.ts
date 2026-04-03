import { AppEvent, EventType, EventHandler, EventMap, validateEvent } from "./index";
import { createLogger } from "./logger";

type Subscription<TType extends EventType = EventType> = {
  id: number;
  eventType: TType;
  handler: EventHandler<EventMap[TType]>;
};

const logger = createLogger("EVENT_BUS");

export class EventBus {
  private subscriptions: Subscription[] = [];
  private subscriptionId = 0;
  private readonly anySubscriptions: Set<EventHandler<AppEvent>> = new Set();

  public subscribe<TType extends EventType>(
    eventType: TType,
    handler: EventHandler<EventMap[TType]>
  ): () => void {
    const localId = this.subscriptionId++;

    this.subscriptions.push({
      id: localId,
      eventType,
      handler: handler as EventHandler
    });

    return () => {
      const index = this.subscriptions.findIndex((sub) => sub.id === localId);

      if (index !== -1) {
        this.subscriptions.splice(index, 1);
      }
    };
  }

  public subscribeAll(handler: EventHandler<AppEvent>): () => void {
    this.anySubscriptions.add(handler);

    return () => {
      this.anySubscriptions.delete(handler);
    };
  }

  public publish<TEvent extends AppEvent>(event: TEvent): void {
    // Validate event before publishing
    try {
      validateEvent(event);
    } catch (error) {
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
    const matchingSubscriptions = this.subscriptions.filter(
      (sub) => sub.eventType === event.type
    );

    if (matchingSubscriptions.length === 0 && this.anySubscriptions.size === 0) {
      this.log("no subscribers for event type", event);
      return;
    }

    // Execute handlers with Promise.allSettled for error isolation
    const handlerPromises = matchingSubscriptions.map((sub) =>
      Promise.resolve().then(() => {
        try {
          (sub.handler as EventHandler<AppEvent>)(event);
        } catch (error) {
          logger.event("error", event, "typed handler error", {
            subscriberType: sub.eventType,
            error: error instanceof Error ? error.message : "unknown error"
          });
          throw error;
        }
      })
    );

    for (const handler of this.anySubscriptions) {
      handlerPromises.push(
        Promise.resolve().then(() => {
          try {
            handler(event);
          } catch (error) {
            logger.event("error", event, "global handler error", {
              error: error instanceof Error ? error.message : "unknown error"
            });
            throw error;
          }
        })
      );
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

  private log(
    message: string,
    event: Pick<AppEvent, "type" | "requestId" | "sessionId" | "source">,
    details?: Record<string, unknown>
  ): void {
    logger.event("debug", event, message, {
      subscriberCount: this.subscriptions.filter((s) => s.eventType === event.type).length,
      ...(details ?? {})
    });
  }
}

export const eventBus = new EventBus();
