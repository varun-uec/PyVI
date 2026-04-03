from __future__ import annotations

import asyncio
import importlib.util
import inspect
import json
import logging
import os
import sys
import threading
import time
import traceback
from concurrent.futures import CancelledError as FutureCancelledError, Future
from dataclasses import asdict, dataclass
from typing import Any, Awaitable, Dict, Optional, Set

from action_registry import ActionContext, action_registry, reset_action_registry
from instrument_manager import InstrumentRegistry
from project_store import get_project_config, set_project_config
from state_store import configure_emitter, reset_state, set_value

# Configure structured logging to stderr
logging.basicConfig(
    level=logging.DEBUG,
    format="%(levelname)s: %(message)s",
    stream=sys.stderr
)
logger = logging.getLogger(__name__)

# Event schema constants
EVENT_VERSION = 1
BACKEND_SOURCE = "CVI_BACKEND"
DATA_SOURCE = "CVI_DATA"
VALID_EVENT_TYPES = {
    "system:ready",
    "system:ack",
    "system:error",
    "session:start",
    "session:stop",
    "ui:mount",
    "ui:subscribe",
    "ui:click",
    "data:update",
    "instrument:load",
    "instrument:status",
}
VALID_EVENT_SOURCES = {"CVI_CORE", "CVI_UI", "CVI_DATA", "CVI_BACKEND"}
running = False
current_session_id: Optional[str] = None
background_loop: Optional[asyncio.AbstractEventLoop] = None
background_loop_thread: Optional[threading.Thread] = None
emit_lock = threading.Lock()


@dataclass(frozen=True)
class RuntimeEvent:
    type: str
    source: str
    sessionId: Optional[str]
    requestId: Optional[str]
    timestamp: int
    version: int
    payload: Dict[str, object]


class TaskRegistry:
    def __init__(self) -> None:
        self._tasks: Dict[str, Set[Future[Any]]] = {}
        self._lock = threading.Lock()

    def register(self, session_id: Optional[str], future: Future[Any]) -> None:
        key = session_id or "<unknown>"
        with self._lock:
            self._tasks.setdefault(key, set()).add(future)
        future.add_done_callback(lambda _, sid=key, fut=future: self._unregister(sid, fut))

    def _unregister(self, session_id: str, future: Future[Any]) -> None:
        with self._lock:
            sessions = self._tasks.get(session_id)
            if not sessions:
                return
            sessions.discard(future)
            if not sessions:
                self._tasks.pop(session_id, None)

    def cancel_all(self, session_id: Optional[str]) -> None:
        key = session_id or "<unknown>"
        with self._lock:
            futures = list(self._tasks.pop(key, []))
        for future in futures:
            future.cancel()
        for future in futures:
            try:
                future.result(timeout=1)
            except (asyncio.CancelledError, FutureCancelledError):
                continue
            except Exception as exc:
                logger.debug(
                    "Background task did not finish during shutdown",
                    exc_info=exc
                )


task_registry = TaskRegistry()
instrument_registry = InstrumentRegistry()
loaded_script_module_name: Optional[str] = None


def emit(event: RuntimeEvent) -> None:
    """Emit an event to stdout as JSON line."""
    try:
        with emit_lock:
            sys.stdout.write(json.dumps(asdict(event)) + "\n")
            sys.stdout.flush()
        logger.debug(
            f"Emitted event: type={event.type} request_id={event.requestId} session_id={event.sessionId}"
        )
    except Exception as e:
        logger.error(f"Failed to emit event: {e}")


def emit_raw_event(event_data: Dict[str, Any]) -> None:
    emit(
        RuntimeEvent(
            type=str(event_data["type"]),
            source=str(event_data["source"]),
            sessionId=event_data.get("sessionId"),
            requestId=event_data.get("requestId"),
            timestamp=int(event_data["timestamp"]),
            version=int(event_data["version"]),
            payload=dict(event_data["payload"]),
        )
    )


def create_event(
    event_type: str,
    payload: Dict[str, object],
    request_id: Optional[str] = None,
    session_id: Optional[str] = None,
    source: str = BACKEND_SOURCE,
) -> RuntimeEvent:
    """Create a validated event."""
    return RuntimeEvent(
        type=event_type,
        source=source,
        sessionId=session_id,
        requestId=request_id,
        timestamp=int(time.time() * 1000),
        version=EVENT_VERSION,
        payload=payload,
    )


def validate_event_structure(data: Any) -> bool:
    """
    Validate event structure.
    Returns True if valid, False otherwise.
    """
    if not isinstance(data, dict):
        return False

    # Check required fields
    required_fields = {"type", "source", "sessionId", "requestId", "timestamp", "version", "payload"}
    if not all(field in data for field in required_fields):
        return False

    # Validate types
    if not isinstance(data.get("type"), str) or not data["type"]:
        return False
    if not isinstance(data.get("source"), str):
        return False
    if not isinstance(data.get("sessionId"), (str, type(None))):
        return False
    if not isinstance(data.get("requestId"), (str, type(None))):
        return False
    if not isinstance(data.get("timestamp"), int):
        return False
    if not isinstance(data.get("version"), int):
        return False
    if not isinstance(data.get("payload"), dict):
        return False

    # Validate event type and source
    if data["type"] not in VALID_EVENT_TYPES:
        return False
    if data["source"] not in VALID_EVENT_SOURCES:
        return False

    return True


def parse_message(line: str) -> Optional[Dict[str, Any]]:
    """
    Parse a JSON message safely.
    Returns parsed dict if valid, None otherwise.
    """
    if not line or not line.strip():
        return None

    try:
        data = json.loads(line)
        
        # Validate structure
        if not validate_event_structure(data):
            request_id = data.get("requestId") if isinstance(data, dict) else None
            logger.error(f"Invalid event structure: request_id={request_id}")
            return None
        
        return data
    except json.JSONDecodeError as e:
        logger.error(f"JSON parse error: {e}")
        return None
    except Exception as e:
        logger.error(f"Unexpected parse error: {e}")
        return None


def emit_ack(acknowledged_type: str, request_id: Optional[str], session_id: Optional[str]) -> None:
    """Send system:ack for a received event."""
    event = create_event(
        "system:ack",
        {"acknowledgedType": acknowledged_type},
        request_id=request_id,
        session_id=session_id,
    )
    emit(event)


def emit_system_error(
    message: str,
    request_id: Optional[str],
    session_id: Optional[str],
    details: Optional[str] = None,
) -> None:
    payload: Dict[str, object] = {
        "error": message
    }

    if details is not None:
        payload["details"] = details

    emit(
        create_event(
            "system:error",
            payload,
            request_id=request_id,
            session_id=session_id,
            source=BACKEND_SOURCE,
        )
    )


def emit_instrument_status(
    instrument_id: str,
    status: str,
    request_id: Optional[str],
    session_id: Optional[str],
    details: Optional[str] = None,
) -> None:
    payload: Dict[str, object] = {
        "instrumentId": instrument_id,
        "status": status,
    }
    if details is not None:
        payload["details"] = details

    emit(
        create_event(
            "instrument:status",
            payload,
            request_id=request_id,
            session_id=session_id,
            source=BACKEND_SOURCE,
        )
    )


def refresh_instruments(
    configuration: Dict[str, Any],
    request_id: Optional[str],
    session_id: Optional[str],
) -> None:
    for status in instrument_registry.refresh(configuration.get("instruments")):
        instrument_id = status.get("instrumentId")
        instrument_status = status.get("status")
        if not isinstance(instrument_id, str) or not isinstance(instrument_status, str):
            continue
        details = status.get("details")
        emit_instrument_status(
            instrument_id,
            instrument_status,
            request_id,
            session_id,
            details if isinstance(details, str) else None,
        )
        if instrument_status == "error":
            emit_system_error(
                f"Instrument error: {instrument_id}",
                request_id,
                session_id,
                details if isinstance(details, str) else None,
            )


def load_entry_script(
    configuration: Dict[str, Any],
    request_id: Optional[str],
    session_id: Optional[str],
) -> None:
    global loaded_script_module_name

    reset_action_registry()

    raw_entry = configuration.get("entry")
    if not isinstance(raw_entry, str) or not raw_entry.strip():
        logger.info(
            "No entry script configured; using built-in actions only",
            extra={"request_id": request_id, "session_id": session_id},
        )
        return

    entry_path = os.path.abspath(raw_entry)
    if not os.path.exists(entry_path):
        logger.info(
            "Entry script not found; using built-in actions: path=%s request_id=%s session_id=%s",
            entry_path,
            request_id,
            session_id,
        )
        return

    if loaded_script_module_name:
        sys.modules.pop(loaded_script_module_name, None)

    script_directory = os.path.dirname(entry_path)
    if script_directory and script_directory not in sys.path:
        sys.path.insert(0, script_directory)

    module_name = f"cvi_user_script_{int(time.time() * 1000)}"
    spec = importlib.util.spec_from_file_location(module_name, entry_path)
    if spec is None or spec.loader is None:
        raise ImportError(f"Unable to load entry script: {entry_path}")

    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    loaded_script_module_name = module_name
    spec.loader.exec_module(module)
    logger.info(
        "Loaded entry script: path=%s request_id=%s session_id=%s",
        entry_path,
        request_id,
        session_id,
    )


def _background_loop_main(loop: asyncio.AbstractEventLoop) -> None:
    asyncio.set_event_loop(loop)
    loop.run_forever()


def start_background_loop() -> None:
    global background_loop, background_loop_thread

    if background_loop is not None:
        return

    background_loop = asyncio.new_event_loop()
    background_loop_thread = threading.Thread(
        target=_background_loop_main,
        args=(background_loop,),
        name="cvi-backend-loop",
        daemon=True,
    )
    background_loop_thread.start()


def schedule_background_action(
    action_name: str,
    action_coro: Awaitable[Any],
    request_id: Optional[str],
    session_id: Optional[str],
) -> None:
    if background_loop is None:
        raise RuntimeError("Background event loop is not running.")

    async def runner() -> None:
        try:
            await action_coro
        except asyncio.CancelledError:
            logger.debug(
                f"Background action cancelled: action={action_name} request_id={request_id}"
            )
            raise
        except Exception as exc:
            logger.exception(
                f"Background action failed: action={action_name} request_id={request_id}",
                exc_info=exc
            )

    future = asyncio.run_coroutine_threadsafe(runner(), background_loop)
    task_registry.register(session_id, future)


def stop_all_background_tasks(session_id: Optional[str]) -> None:
    task_registry.cancel_all(session_id)


async def _drain_background_loop_tasks() -> None:
    pending = [
        task for task in asyncio.all_tasks()
        if task is not asyncio.current_task()
    ]
    if not pending:
        return

    for task in pending:
        task.cancel()

    await asyncio.gather(*pending, return_exceptions=True)


def stop_background_loop() -> None:
    global background_loop, background_loop_thread

    stop_all_background_tasks(current_session_id)

    if background_loop is None:
        return

    try:
        asyncio.run_coroutine_threadsafe(
            _drain_background_loop_tasks(),
            background_loop
        ).result(timeout=1)
    except (asyncio.TimeoutError, FutureCancelledError):
        logger.debug("Timed out while draining background loop tasks")
    except Exception as exc:
        logger.debug("Failed to drain background loop tasks", exc_info=exc)

    background_loop.call_soon_threadsafe(background_loop.stop)

    if background_loop_thread is not None:
        background_loop_thread.join(timeout=1)

    background_loop.close()
    background_loop = None
    background_loop_thread = None


def _stop_active_session_state() -> None:
    global running, current_session_id
    if not running and current_session_id is None:
        return

    stop_all_background_tasks(current_session_id)
    for instrument_id in instrument_registry.clear():
        emit_instrument_status(
            instrument_id,
            "disconnected",
            None,
            current_session_id,
        )
    running = False
    current_session_id = None


def handle_session_start(event_data: Dict[str, Any]) -> None:
    """Handle session:start event."""
    global running, current_session_id
    request_id = event_data.get("requestId")
    session_id = event_data.get("sessionId")
    payload = event_data.get("payload", {})
    session_payload = payload if isinstance(payload, dict) else {}

    _stop_active_session_state()
    reset_state()
    set_project_config(session_payload)

    try:
        load_entry_script(session_payload, request_id, session_id)
        refresh_instruments(session_payload, request_id, session_id)
    except Exception as exc:
        traceback_text = "".join(
            traceback.format_exception(type(exc), exc, exc.__traceback__)
        ).strip()
        emit_system_error(
            "Session start failed",
            request_id,
            session_id,
            details=traceback_text or str(exc),
        )
        set_value("running", False, request_id, session_id)
        set_value("isStreaming", False, request_id, session_id)
        set_value("statusLabel", "Session start failed", request_id, session_id)
        set_value("statusIndicator", "error", request_id, session_id)
        logger.exception(
            "Session start failed: request_id=%s session_id=%s",
            request_id,
            session_id,
            exc_info=exc,
        )
        current_session_id = None
        running = False
        return

    running = True
    current_session_id = session_id

    set_value("running", True, request_id, session_id)
    set_value("isStreaming", False, request_id, session_id)
    set_value("statusLabel", "Session running", request_id, session_id)
    set_value("statusIndicator", "idle", request_id, session_id)
    emit_ack("session:start", request_id, session_id)
    logger.debug(f"Session started: request_id={request_id} session_id={session_id}")


def handle_session_stop(event_data: Dict[str, Any]) -> None:
    """Handle session:stop event."""
    global running
    request_id = event_data.get("requestId")
    session_id = event_data.get("sessionId")

    _stop_active_session_state()

    set_value("running", False, request_id, session_id)
    set_value("isStreaming", False, request_id, session_id)
    set_value("statusLabel", "Session stopped", request_id, session_id)
    set_value("statusIndicator", "idle", request_id, session_id)
    emit_ack("session:stop", request_id, session_id)
    logger.debug(f"Session stopped: request_id={request_id} session_id={session_id}")


async def execute_action(action_name: str, context: ActionContext) -> None:
    handler = action_registry.get(action_name)
    if handler is None:
        emit_system_error(
            f"Unknown action: {action_name}",
            context["requestId"],
            context["sessionId"],
            details=f"action={action_name}"
        )
        logger.error(f"Unknown action: {action_name} request_id={context['requestId']}")
        return

    try:
        logger.info(
            "Executing action: action=%s request_id=%s session_id=%s",
            action_name,
            context["requestId"],
            context["sessionId"],
        )
        result = handler(context)
        if inspect.isawaitable(result):
            await result
        logger.info(
            "Completed action: action=%s request_id=%s session_id=%s",
            action_name,
            context["requestId"],
            context["sessionId"],
        )
    except Exception as exc:
        traceback_text = "".join(
            traceback.format_exception(type(exc), exc, exc.__traceback__)
        ).strip()
        emit_system_error(
            str(exc),
            context["requestId"],
            context["sessionId"],
            details=traceback_text or str(exc)
        )
        logger.exception(
            f"Action execution failed: action={action_name} request_id={context['requestId']}",
            exc_info=exc
        )


def handle_ui_click(event_data: Dict[str, Any]) -> None:
    """Handle ui:click event by scheduling the target action."""
    request_id = event_data.get("requestId")
    session_id = event_data.get("sessionId")
    payload = event_data.get("payload", {})
    action_name = payload.get("action")

    emit_ack("ui:click", request_id, session_id)
    logger.debug(f"UI click: action={action_name} request_id={request_id}")

    if not running:
        emit_system_error(
            "Session is not running",
            request_id,
            session_id,
            details="session not active"
        )
        return

    if not isinstance(action_name, str) or not action_name:
        emit_system_error(
            "ui:click missing action",
            request_id,
            session_id,
            details="payload missing action name"
        )
        return

    prepared_payload = payload if isinstance(payload, dict) else {}
    context = ActionContext(
        requestId=request_id,
        sessionId=session_id,
        project=get_project_config(),
        payload=prepared_payload,
        instruments=instrument_registry,
    )

    schedule_background_action(
        action_name,
        execute_action(action_name, context),
        request_id,
        session_id,
    )


def handle_ui_mount(event_data: Dict[str, Any]) -> None:
    """Handle ui:mount event."""
    request_id = event_data.get("requestId")
    session_id = event_data.get("sessionId")

    emit_ack("ui:mount", request_id, session_id)
    logger.debug(f"UI mounted: request_id={request_id}")


def handle_ui_subscribe(event_data: Dict[str, Any]) -> None:
    """Handle ui:subscribe event."""
    request_id = event_data.get("requestId")
    session_id = event_data.get("sessionId")

    emit_ack("ui:subscribe", request_id, session_id)
    logger.debug(f"UI subscribed: request_id={request_id}")


def handle_event(event_data: Dict[str, Any]) -> None:
    """
    Route and handle an event.
    Never crashes - logs errors instead.
    Sends ack immediately for all events.
    """
    event_type = event_data.get("type")
    request_id = event_data.get("requestId")

    try:
        if event_type == "session:start":
            handle_session_start(event_data)
        elif event_type == "session:stop":
            handle_session_stop(event_data)
        elif event_type == "ui:click":
            handle_ui_click(event_data)
        elif event_type == "ui:mount":
            handle_ui_mount(event_data)
        elif event_type == "ui:subscribe":
            handle_ui_subscribe(event_data)
        else:
            emit_ack(event_type, request_id, event_data.get("sessionId"))
            logger.debug(f"Handled event: type={event_type} request_id={request_id}")
    except Exception as e:
        logger.error(f"Event handler error: type={event_type} request_id={request_id} error={e}")


def main() -> None:
    """Main runtime loop."""
    logger.debug("Backend runtime starting")
    configure_emitter(emit_raw_event)
    start_background_loop()
    
    # Emit system:ready to indicate startup complete
    emit(create_event("system:ready", {}))
    
    # Main event loop - read from stdin
    try:
        for line in sys.stdin:
            # Parse message
            event_data = parse_message(line)
            if event_data is None:
                # Invalid message discarded (error logged by validator)
                continue
            
            # Handle event
            handle_event(event_data)
    
    except KeyboardInterrupt:
        logger.debug("Backend runtime interrupted")
    except EOFError:
        logger.debug("Backend runtime EOF")
    except Exception as e:
        logger.error(f"Unexpected error in main loop: {e}")
    finally:
        stop_background_loop()
        logger.debug("Backend runtime shutting down")


if __name__ == "__main__":
    main()
