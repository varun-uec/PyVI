from __future__ import annotations

import threading
import time
from typing import Any, Callable, Dict, Optional

EVENT_VERSION = 1
DATA_SOURCE = "CVI_DATA"

state: Dict[str, Any] = {}
_emit_event: Optional[Callable[[Dict[str, Any]], None]] = None
_state_lock = threading.Lock()


def configure_emitter(emitter: Callable[[Dict[str, Any]], None]) -> None:
    global _emit_event
    _emit_event = emitter


def set_value(key: str, value: Any, requestId: Optional[str], sessionId: Optional[str]) -> None:
    if _emit_event is None:
        raise RuntimeError("State store emitter is not configured.")

    with _state_lock:
        state[key] = value

    payload = {
        "topics": [key],
        "binding": key,
        "value": value,
        "data": {
            key: value
        }
    }

    _emit_event(
        {
            "type": "data:update",
            "source": DATA_SOURCE,
            "sessionId": sessionId,
            "requestId": requestId,
            "timestamp": int(time.time() * 1000),
            "version": EVENT_VERSION,
            "payload": payload,
        }
    )


def instrument_binding(instrument_id: str, variable: str) -> str:
    normalized_instrument_id = instrument_id.strip()
    normalized_variable = variable.strip()
    if not normalized_instrument_id or not normalized_variable:
        raise ValueError("instrument_id and variable must be non-empty.")
    return f"{normalized_instrument_id}.{normalized_variable}"


def set_instrument_value(
    instrument_id: str,
    variable: str,
    value: Any,
    requestId: Optional[str],
    sessionId: Optional[str],
) -> None:
    set_value(instrument_binding(instrument_id, variable), value, requestId, sessionId)


def get_value(key: str) -> Any:
    with _state_lock:
        return state.get(key)


def reset_state() -> None:
    with _state_lock:
        state.clear()
