"""
Instrument connection management.

Provides:
- Connection map tracking open instruments
- Async read/write simulation for instrument operations
- Connection lifecycle (connect/disconnect)
- Thread-safe connection state management
- Request ID propagation for structured logging
"""

from __future__ import annotations

import asyncio
import logging
import threading
import time
from dataclasses import dataclass
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Instrument:
    name: str
    version: str


DEFAULT_INSTRUMENT = Instrument(name="cvi-python-runtime", version="0.1.0")


@dataclass
class Connection:
    """Represents an active instrument connection."""
    instrument_id: str
    connected_at: int  # milliseconds
    request_id: Optional[str] = None


class InstrumentManager:
    """
    Manages instrument connections and simulated I/O operations.
    
    Responsibilities:
    - Track active connections in a thread-safe map
    - Simulate async read/write operations
    - Handle connection lifecycle (connect/disconnect)
    - Propagate requestId through operations for tracing
    """

    def __init__(self):
        """Initialize the instrument manager."""
        self._connections: Dict[str, Connection] = {}
        self._lock = threading.RLock()
        self._sem = asyncio.Semaphore(5)  # Limit concurrent operations
        self.logger = logging.getLogger(__name__)

    def connect(self, instrument_id: str, request_id: Optional[str] = None) -> bool:
        """
        Connect to an instrument.
        
        Args:
            instrument_id: Unique identifier for the instrument
            request_id: Request ID for tracing
            
        Returns:
            True if connection established, False if already connected
        """
        with self._lock:
            if instrument_id in self._connections:
                self.logger.warning(
                    f"Instrument already connected: instrument_id={instrument_id} request_id={request_id}"
                )
                return False

            connection = Connection(
                instrument_id=instrument_id,
                connected_at=int(time.time() * 1000),
                request_id=request_id
            )
            self._connections[instrument_id] = connection

            self.logger.debug(
                f"Instrument connected: instrument_id={instrument_id} request_id={request_id}"
            )
            return True

    def disconnect(self, instrument_id: str, request_id: Optional[str] = None) -> bool:
        """
        Disconnect from an instrument.
        
        Args:
            instrument_id: Unique identifier for the instrument
            request_id: Request ID for tracing
            
        Returns:
            True if disconnected, False if not connected
        """
        with self._lock:
            if instrument_id not in self._connections:
                self.logger.warning(
                    f"Instrument not connected: instrument_id={instrument_id} request_id={request_id}"
                )
                return False

            del self._connections[instrument_id]

            self.logger.debug(
                f"Instrument disconnected: instrument_id={instrument_id} request_id={request_id}"
            )
            return True

    def is_connected(self, instrument_id: str) -> bool:
        """Check if an instrument is connected."""
        with self._lock:
            return instrument_id in self._connections

    def get_connection(self, instrument_id: str) -> Optional[Connection]:
        """Get connection info for an instrument."""
        with self._lock:
            return self._connections.get(instrument_id)

    def get_all_connections(self) -> Dict[str, Connection]:
        """Get all active connections."""
        with self._lock:
            return dict(self._connections)

    async def read_async(
        self,
        instrument_id: str,
        address: str,
        request_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Simulate an async read from an instrument.
        
        Args:
            instrument_id: Target instrument
            address: Memory address to read from
            request_id: Request ID for tracing
            
        Returns:
            Simulated read result with metadata
            
        Raises:
            ValueError: If instrument not connected
        """
        if not self.is_connected(instrument_id):
            raise ValueError(f"Instrument not connected: {instrument_id}")

        async with self._sem:
            # Simulate network latency
            await asyncio.sleep(0.01)

            self.logger.debug(
                f"Read from instrument: instrument_id={instrument_id} address={address} request_id={request_id}"
            )

            return {
                "instrument_id": instrument_id,
                "address": address,
                "value": 42,  # Mock value
                "request_id": request_id,
                "timestamp": int(time.time() * 1000)
            }

    async def write_async(
        self,
        instrument_id: str,
        address: str,
        value: Any,
        request_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Simulate an async write to an instrument.
        
        Args:
            instrument_id: Target instrument
            address: Memory address to write to
            value: Value to write
            request_id: Request ID for tracing
            
        Returns:
            Write operation metadata
            
        Raises:
            ValueError: If instrument not connected
        """
        if not self.is_connected(instrument_id):
            raise ValueError(f"Instrument not connected: {instrument_id}")

        async with self._sem:
            # Simulate network latency
            await asyncio.sleep(0.01)

            self.logger.debug(
                f"Write to instrument: instrument_id={instrument_id} address={address} value={value} request_id={request_id}"
            )

            return {
                "instrument_id": instrument_id,
                "address": address,
                "value": value,
                "request_id": request_id,
                "success": True,
                "timestamp": int(time.time() * 1000)
            }

    def disconnect_all(self) -> int:
        """
        Disconnect all instruments.
        
        Returns:
            Number of disconnected instruments
        """
        with self._lock:
            count = len(self._connections)
            self._connections.clear()
            self.logger.debug(f"Disconnected all instruments: count={count}")
            return count


# Global instance
_manager: Optional[InstrumentManager] = None


def get_manager() -> InstrumentManager:
    """Get or create the global instrument manager."""
    global _manager
    if _manager is None:
        _manager = InstrumentManager()
    return _manager
