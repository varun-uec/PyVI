import { EVENT_VERSION, EXTENSION_IDS } from "./constants";

export type EventSource =
  | "CVI_UI"
  | "CVI_CORE"
  | "CVI_DATA"
  | "CVI_BACKEND";

export type EventPayload = Record<string, unknown>;
export type EmptyPayload = Record<string, never>;

export interface BaseEvent<
  TType extends string = string,
  TSource extends EventSource = EventSource,
  TPayload extends object = EventPayload
> {
  type: TType;
  source: TSource;
  sessionId: string | null;
  requestId: string | null;
  timestamp: number;
  version: number;
  payload: TPayload;
}

export interface SystemReadyPayload extends EmptyPayload {}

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

export interface SessionStopPayload extends EmptyPayload {}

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

export type SystemEvent =
  | BaseEvent<"system:ready", "CVI_BACKEND", SystemReadyPayload>
  | BaseEvent<"system:ack", "CVI_BACKEND", SystemAckPayload>
  | BaseEvent<"system:error", "CVI_BACKEND", SystemErrorPayload>;

export type SessionEvent =
  | BaseEvent<"session:start", "CVI_CORE", SessionStartPayload>
  | BaseEvent<"session:stop", "CVI_CORE", SessionStopPayload>;

export type UIEvent =
  | BaseEvent<"ui:mount", "CVI_UI", UiMountPayload>
  | BaseEvent<"ui:subscribe", "CVI_UI", UiSubscribePayload>
  | BaseEvent<"ui:click", "CVI_UI", UiClickPayload>;

export type DataEvent =
  | BaseEvent<"data:update", "CVI_DATA", DataUpdatePayload>;

export type InstrumentEvent =
  | BaseEvent<"instrument:load", "CVI_BACKEND", InstrumentLoadPayload>
  | BaseEvent<"instrument:status", "CVI_BACKEND", InstrumentStatusPayload>;

export type AppEvent =
  | SystemEvent
  | SessionEvent
  | UIEvent
  | DataEvent
  | InstrumentEvent;

export interface EventMap {
  "system:ready": Extract<SystemEvent, { type: "system:ready" }>;
  "system:ack": Extract<SystemEvent, { type: "system:ack" }>;
  "system:error": Extract<SystemEvent, { type: "system:error" }>;
  "session:start": Extract<SessionEvent, { type: "session:start" }>;
  "session:stop": Extract<SessionEvent, { type: "session:stop" }>;
  "ui:mount": Extract<UIEvent, { type: "ui:mount" }>;
  "ui:subscribe": Extract<UIEvent, { type: "ui:subscribe" }>;
  "ui:click": Extract<UIEvent, { type: "ui:click" }>;
  "data:update": Extract<DataEvent, { type: "data:update" }>;
  "instrument:load": Extract<InstrumentEvent, { type: "instrument:load" }>;
  "instrument:status": Extract<InstrumentEvent, { type: "instrument:status" }>;
}

export type EventType = keyof EventMap;
export type EventByType<TType extends EventType> = EventMap[TType];
export type EventPayloadByType = {
  [TType in EventType]: EventMap[TType]["payload"];
};
export type EventSourceByType = {
  [TType in EventType]: EventMap[TType]["source"];
};
export type EventHandler<TEvent extends AppEvent = AppEvent> = (
  event: TEvent
) => void;

export interface EventBus {
  publish<TEvent extends AppEvent>(event: TEvent): void;
  subscribe<TType extends EventType>(
    eventType: TType,
    handler: EventHandler<EventByType<TType>>
  ): () => void;
  subscribeAll(handler: EventHandler<AppEvent>): () => void;
}

export const UI_CLICK_EXAMPLE: EventMap["ui:click"] = {
  type: "ui:click",
  source: EXTENSION_IDS.ui,
  sessionId: "session-1",
  requestId: "request-1",
  timestamp: 1700000000000,
  version: EVENT_VERSION,
  payload: {
    action: "read_voltage"
  }
};

export const DATA_UPDATE_EXAMPLE: EventMap["data:update"] = {
  type: "data:update",
  source: EXTENSION_IDS.data,
  sessionId: "session-1",
  requestId: "request-1",
  timestamp: 1700000000001,
  version: EVENT_VERSION,
  payload: {
    topics: ["workspace.symbols"],
    binding: "statusLabel",
    value: "Idle",
    data: {
      statusLabel: "Idle",
      statusIndicator: "idle",
      isStreaming: false
    }
  }
};

export const SYSTEM_ACK_EXAMPLE: EventMap["system:ack"] = {
  type: "system:ack",
  source: EXTENSION_IDS.backend,
  sessionId: "session-1",
  requestId: "request-1",
  timestamp: 1700000000002,
  version: EVENT_VERSION,
  payload: {
    acknowledgedType: "session:start"
  }
};

export const SYSTEM_ERROR_EXAMPLE: EventMap["system:error"] = {
  type: "system:error",
  source: EXTENSION_IDS.backend,
  sessionId: "session-1",
  requestId: "request-1",
  timestamp: 1700000000003,
  version: EVENT_VERSION,
  payload: {
    error: "Action execution failed",
    details: "action=read_voltage"
  }
};

function isObject(value: unknown): value is EventPayload {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringOrNull(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isEventSource(value: unknown): value is EventSource {
  return (
    value === EXTENSION_IDS.ui ||
    value === EXTENSION_IDS.core ||
    value === EXTENSION_IDS.data ||
    value === EXTENSION_IDS.backend
  );
}

function isEventType(value: unknown): value is EventType {
  return (
    value === "system:ready" ||
    value === "system:ack" ||
    value === "system:error" ||
    value === "session:start" ||
    value === "session:stop" ||
    value === "ui:mount" ||
    value === "ui:subscribe" ||
    value === "ui:click" ||
    value === "data:update" ||
    value === "instrument:load" ||
    value === "instrument:status"
  );
}

function validateBaseEvent(event: unknown): asserts event is BaseEvent {
  if (!isObject(event)) {
    throw new Error("Invalid event: event must be an object.");
  }

  if (typeof event.type !== "string" || event.type.length === 0) {
    throw new Error("Invalid event: type must be a non-empty string.");
  }

  if (!isEventSource(event.source)) {
    throw new Error("Invalid event: source must be CVI_UI, CVI_CORE, CVI_DATA, or CVI_BACKEND.");
  }

  if (!isStringOrNull(event.sessionId)) {
    throw new Error("Invalid event: sessionId must be a string or null.");
  }

  if (!isStringOrNull(event.requestId)) {
    throw new Error("Invalid event: requestId must be a string or null.");
  }

  if (typeof event.timestamp !== "number" || !Number.isFinite(event.timestamp)) {
    throw new Error("Invalid event: timestamp must be a finite number.");
  }

  if (typeof event.version !== "number" || !Number.isInteger(event.version)) {
    throw new Error("Invalid event: version must be an integer.");
  }

  if (!isObject(event.payload)) {
    throw new Error("Invalid event: payload must be an object.");
  }
}

function validateTypedEvent(event: BaseEvent): void {
  if (!isEventType(event.type)) {
    throw new Error("Invalid event: unsupported type.");
  }

  switch (event.type) {
    case "system:ready":
      if (event.source !== EXTENSION_IDS.backend) {
        throw new Error("Invalid event: system:ready must come from CVI_BACKEND.");
      }
      return;
    case "system:ack":
      if (event.source !== EXTENSION_IDS.backend) {
        throw new Error("Invalid event: system:ack must come from CVI_BACKEND.");
      }
      if (!isEventType(event.payload.acknowledgedType)) {
        throw new Error("Invalid event: system:ack requires a valid acknowledgedType.");
      }
      return;
    case "system:error":
      if (event.source !== EXTENSION_IDS.backend) {
        throw new Error("Invalid event: system:error must come from CVI_BACKEND.");
      }
      if (typeof event.payload.error !== "string" || event.payload.error.length === 0) {
        throw new Error("Invalid event: system:error requires a non-empty error message.");
      }
      if (
        typeof event.payload.details !== "undefined" &&
        typeof event.payload.details !== "string"
      ) {
        throw new Error("Invalid event: system:error details must be a string.");
      }
      return;
    case "session:start":
      if (event.source !== EXTENSION_IDS.core) {
        throw new Error("Invalid event: session:start must come from CVI_CORE.");
      }
      if (typeof event.payload.ui !== "string" || event.payload.ui.length === 0) {
        throw new Error("Invalid event: session:start requires a non-empty ui path.");
      }
      if (typeof event.payload.entry !== "string" || event.payload.entry.length === 0) {
        throw new Error("Invalid event: session:start requires a non-empty entry path.");
      }
      if (
        !Array.isArray(event.payload.instruments) ||
        !event.payload.instruments.every(
          (instrument) =>
            isObject(instrument) &&
            typeof instrument.id === "string" &&
            instrument.id.length > 0 &&
            typeof instrument.resource === "string" &&
            instrument.resource.length > 0
        )
      ) {
        throw new Error("Invalid event: session:start requires instruments with id/resource.");
      }
      if (
        typeof event.payload.trigger !== "undefined" &&
        event.payload.trigger !== "user"
      ) {
        throw new Error("Invalid event: session:start trigger must be user when provided.");
      }
      return;
    case "session:stop":
      if (event.source !== EXTENSION_IDS.core) {
        throw new Error("Invalid event: session:stop must come from CVI_CORE.");
      }
      return;
    case "ui:mount":
      if (event.source !== EXTENSION_IDS.ui) {
        throw new Error("Invalid event: ui:mount must come from CVI_UI.");
      }
      if (typeof event.payload.viewId !== "string" || event.payload.viewId.length === 0) {
        throw new Error("Invalid event: ui:mount requires a non-empty viewId.");
      }
      return;
    case "ui:subscribe":
      if (event.source !== EXTENSION_IDS.ui) {
        throw new Error("Invalid event: ui:subscribe must come from CVI_UI.");
      }
      if (!isStringArray(event.payload.topics)) {
        throw new Error("Invalid event: ui:subscribe requires topics as string array.");
      }
      return;
    case "ui:click":
      if (event.source !== EXTENSION_IDS.ui) {
        throw new Error("Invalid event: ui:click must come from CVI_UI.");
      }
      if (typeof event.payload.action !== "string" || event.payload.action.length === 0) {
        throw new Error("Invalid event: ui:click requires a non-empty action.");
      }
      if (
        typeof event.payload.panelId !== "undefined" &&
        (typeof event.payload.panelId !== "string" || event.payload.panelId.length === 0)
      ) {
        throw new Error("Invalid event: ui:click panelId must be a non-empty string when provided.");
      }
      return;
    case "data:update":
      if (event.source !== EXTENSION_IDS.data) {
        throw new Error("Invalid event: data:update must come from CVI_DATA.");
      }
      if (!isStringArray(event.payload.topics)) {
        throw new Error("Invalid event: data:update requires topics as string array.");
      }
      if (
        typeof event.payload.binding !== "undefined" &&
        typeof event.payload.binding !== "string"
      ) {
        throw new Error("Invalid event: data:update binding must be a string when provided.");
      }
      if (typeof event.payload.data !== "undefined" && !isObject(event.payload.data)) {
        throw new Error("Invalid event: data:update data payload must be an object.");
      }
      return;
    case "instrument:load":
      if (event.source !== EXTENSION_IDS.backend) {
        throw new Error("Invalid event: instrument:load must come from CVI_BACKEND.");
      }
      if (
        typeof event.payload.instrumentId !== "string" ||
        event.payload.instrumentId.length === 0
      ) {
        throw new Error("Invalid event: instrument:load requires a non-empty instrumentId.");
      }
      return;
    case "instrument:status":
      if (event.source !== EXTENSION_IDS.backend) {
        throw new Error("Invalid event: instrument:status must come from CVI_BACKEND.");
      }
      if (
        typeof event.payload.instrumentId !== "string" ||
        event.payload.instrumentId.length === 0
      ) {
        throw new Error("Invalid event: instrument:status requires a non-empty instrumentId.");
      }
      if (
        event.payload.status !== "connected" &&
        event.payload.status !== "disconnected" &&
        event.payload.status !== "error"
      ) {
        throw new Error("Invalid event: instrument:status requires connected, disconnected, or error.");
      }
      if (
        typeof event.payload.details !== "undefined" &&
        typeof event.payload.details !== "string"
      ) {
        throw new Error("Invalid event: instrument:status details must be a string.");
      }
      return;
  }
}

export function validateEvent(event: unknown): asserts event is AppEvent {
  validateBaseEvent(event);
  validateTypedEvent(event);
}

export function createEvent<TType extends EventType>(
  type: TType,
  source: EventSourceByType[TType],
  payload: EventPayloadByType[TType],
  requestId: string | null = null,
  sessionId: string | null = null
): EventByType<TType> {
  const event = {
    type,
    source,
    sessionId,
    requestId,
    timestamp: Date.now(),
    version: EVENT_VERSION,
    payload
  } as EventByType<TType>;

  validateEvent(event);

  return event;
}
