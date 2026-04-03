import { AppEvent, EventType, EventHandler, EventMap } from "./index";
export declare class EventBus {
    private subscriptions;
    private subscriptionId;
    private readonly anySubscriptions;
    subscribe<TType extends EventType>(eventType: TType, handler: EventHandler<EventMap[TType]>): () => void;
    subscribeAll(handler: EventHandler<AppEvent>): () => void;
    publish<TEvent extends AppEvent>(event: TEvent): void;
    private log;
}
export declare const eventBus: EventBus;
