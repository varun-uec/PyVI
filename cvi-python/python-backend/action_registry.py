from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Dict, Optional, Union

from instrument_manager import InstrumentRegistry
from state_store import get_value, set_instrument_value, set_value


@dataclass
class ActionContext:
    requestId: Optional[str]
    sessionId: Optional[str]
    project: Dict[str, Any]
    payload: Dict[str, Any]
    instruments: InstrumentRegistry

    def __getitem__(self, key: str) -> Any:
        return getattr(self, key)


ActionExecution = Union[None, Awaitable[None]]
ActionHandler = Callable[[ActionContext], ActionExecution]
action_registry: Dict[str, ActionHandler] = {}


def register_action(action_name: str) -> Callable[[ActionHandler], ActionHandler]:
    def decorator(handler: ActionHandler) -> ActionHandler:
        action_registry[action_name] = handler
        return handler

    return decorator


def _get_action_name(context: ActionContext, fallback: str) -> str:
    payload = context["payload"]
    return str(payload.get("action") or fallback)


def _generate_voltage(base: float, spread: int) -> float:
    return round(base + ((time.time() * 100) % spread) / 100, 2)


def _capture_voltage(context: ActionContext, base: float, spread: int) -> Awaitable[float]:
    async def _read() -> float:
        try:
            instrument = context.instruments["dmm"]
        except KeyError:
            instrument = None

        if instrument:
            reading = await instrument.query("MEAS:VOLT:DC?")
            try:
                return float(reading)
            except ValueError:
                return _generate_voltage(base, spread)

        return _generate_voltage(base, spread)

    return _read()


DMM_ID = "dmm"
DMM_VOLTAGE_VARIABLE = "voltage"


@register_action("read_voltage")
async def read_voltage(context: ActionContext) -> None:
    request_id = context["requestId"]
    session_id = context["sessionId"]
    action_name = _get_action_name(context, "read_voltage")
    voltage = await _capture_voltage(context, 4.75, 60)
    set_value("last_action", action_name, request_id, session_id)
    set_instrument_value(DMM_ID, DMM_VOLTAGE_VARIABLE, voltage, request_id, session_id)
    set_value("statusLabel", "Voltage captured", request_id, session_id)
    set_value("statusIndicator", "idle", request_id, session_id)
    set_value("isStreaming", False, request_id, session_id)


@register_action("start_stream")
async def start_stream(context: ActionContext) -> None:
    request_id = context["requestId"]
    session_id = context["sessionId"]
    action_name = _get_action_name(context, "start_stream")
    set_value("last_action", action_name, request_id, session_id)
    set_value("statusLabel", "Streaming active", request_id, session_id)
    set_value("statusIndicator", "streaming", request_id, session_id)
    set_value("isStreaming", True, request_id, session_id)

    while bool(get_value("running")):
        voltage = await _capture_voltage(context, 5.1, 40)
        set_instrument_value(DMM_ID, DMM_VOLTAGE_VARIABLE, voltage, request_id, session_id)
        await asyncio.sleep(0.1)


@register_action("toggle_power")
async def toggle_power(context: ActionContext) -> None:
    request_id = context["requestId"]
    session_id = context["sessionId"]
    payload = context["payload"]
    action_name = str(payload.get("action") or "toggle_power")
    next_value = bool(payload.get("value"))
    set_value("last_action", action_name, request_id, session_id)
    set_value("power_enabled", next_value, request_id, session_id)
    set_value(
        "statusLabel",
        "Power enabled" if next_value else "Power disabled",
        request_id,
        session_id,
    )
    set_value("statusIndicator", "idle", request_id, session_id)
    set_value("isStreaming", False, request_id, session_id)


@register_action("set_measurement_range")
async def set_measurement_range(context: ActionContext) -> None:
    request_id = context["requestId"]
    session_id = context["sessionId"]
    payload = context["payload"]
    action_name = str(payload.get("action") or "set_measurement_range")
    selected_range = str(payload.get("value") or "10V")
    set_value("last_action", action_name, request_id, session_id)
    set_value("measurement_range", selected_range, request_id, session_id)
    set_value("statusLabel", f"Range set to {selected_range}", request_id, session_id)
    set_value("statusIndicator", "idle", request_id, session_id)
    set_value("isStreaming", False, request_id, session_id)


BUILTIN_ACTIONS: Dict[str, ActionHandler] = dict(action_registry)


def reset_action_registry() -> None:
    action_registry.clear()
    action_registry.update(BUILTIN_ACTIONS)
