export type EventSource = "CVI_UI" | "CVI_CORE" | "CVI_DATA" | "CVI_BACKEND";
export type EventPayload = Record<string, unknown>;
export type EmptyPayload = Record<string, never>;
export interface BaseEvent<TType extends string = string, TSource extends EventSource = EventSource, TPayload extends object = EventPayload> {
    type: TType;
    source: TSource;
    sessionId: string | null;
    requestId: string | null;
    timestamp: number;
    version: number;
    payload: TPayload;
}
export interface SystemReadyPayload extends EmptyPayload {
}
export interface SystemAckPayload {
    acknowledgedType: EventType;
}
export interface SystemErrorPayload {
    error: string;
    details?: string;
}
export interface ProjectInstrumentConfig {
    id: string;
    resource: string;
}
export interface SessionStartPayload {
    ui: string;
    entry: string;
    instruments: readonly ProjectInstrumentConfig[];
    trigger?: "user";
}
export interface SessionStopPayload extends EmptyPayload {
}
export interface UiMountPayload {
    viewId: string;
}
export interface UiSubscribePayload {
    topics: readonly string[];
}
export interface UiClickPayload {
    action: string;
    value?: unknown;
    panelId?: string;
}
export interface DataUpdatePayload {
    topics: readonly string[];
    binding?: string;
    value?: unknown;
    data?: Record<string, unknown>;
}
export interface InstrumentLoadPayload {
    instrumentId: string;
}
export interface InstrumentStatusPayload {
    instrumentId: string;
    status: "connected" | "disconnected" | "error";
    details?: string;
}
export type SystemEvent = BaseEvent<"system:ready", "CVI_BACKEND", SystemReadyPayload> | BaseEvent<"system:ack", "CVI_BACKEND", SystemAckPayload> | BaseEvent<"system:error", "CVI_BACKEND", SystemErrorPayload>;
export type SessionEvent = BaseEvent<"session:start", "CVI_CORE", SessionStartPayload> | BaseEvent<"session:stop", "CVI_CORE", SessionStopPayload>;
export type UIEvent = BaseEvent<"ui:mount", "CVI_UI", UiMountPayload> | BaseEvent<"ui:subscribe", "CVI_UI", UiSubscribePayload> | BaseEvent<"ui:click", "CVI_UI", UiClickPayload>;
export type DataEvent = BaseEvent<"data:update", "CVI_DATA", DataUpdatePayload>;
export type InstrumentEvent = BaseEvent<"instrument:load", "CVI_BACKEND", InstrumentLoadPayload> | BaseEvent<"instrument:status", "CVI_BACKEND", InstrumentStatusPayload>;
export type AppEvent = SystemEvent | SessionEvent | UIEvent | DataEvent | InstrumentEvent;
export interface EventMap {
    "system:ready": Extract<SystemEvent, {
        type: "system:ready";
    }>;
    "system:ack": Extract<SystemEvent, {
        type: "system:ack";
    }>;
    "system:error": Extract<SystemEvent, {
        type: "system:error";
    }>;
    "session:start": Extract<SessionEvent, {
        type: "session:start";
    }>;
    "session:stop": Extract<SessionEvent, {
        type: "session:stop";
    }>;
    "ui:mount": Extract<UIEvent, {
        type: "ui:mount";
    }>;
    "ui:subscribe": Extract<UIEvent, {
        type: "ui:subscribe";
    }>;
    "ui:click": Extract<UIEvent, {
        type: "ui:click";
    }>;
    "data:update": Extract<DataEvent, {
        type: "data:update";
    }>;
    "instrument:load": Extract<InstrumentEvent, {
        type: "instrument:load";
    }>;
    "instrument:status": Extract<InstrumentEvent, {
        type: "instrument:status";
    }>;
}
export type EventType = keyof EventMap;
export type EventByType<TType extends EventType> = EventMap[TType];
export type EventPayloadByType = {
    [TType in EventType]: EventMap[TType]["payload"];
};
export type EventSourceByType = {
    [TType in EventType]: EventMap[TType]["source"];
};
export type EventHandler<TEvent extends AppEvent = AppEvent> = (event: TEvent) => void;
export interface EventBus {
    publish<TEvent extends AppEvent>(event: TEvent): void;
    subscribe<TType extends EventType>(eventType: TType, handler: EventHandler<EventByType<TType>>): () => void;
    subscribeAll(handler: EventHandler<AppEvent>): () => void;
}
export declare const UI_CLICK_EXAMPLE: EventMap["ui:click"];
export declare const DATA_UPDATE_EXAMPLE: EventMap["data:update"];
export declare const SYSTEM_ACK_EXAMPLE: EventMap["system:ack"];
export declare const SYSTEM_ERROR_EXAMPLE: EventMap["system:error"];
export declare function validateEvent(event: unknown): asserts event is AppEvent;
export declare function createEvent<TType extends EventType>(type: TType, source: EventSourceByType[TType], payload: EventPayloadByType[TType], requestId?: string | null, sessionId?: string | null): EventByType<TType>;
