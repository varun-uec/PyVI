from __future__ import annotations

from typing import Any, Dict, Iterable, List, Optional

from instrument import Instrument, MockInstrument, create_simulated_instrument


class InstrumentRegistry:
    """
    Holds active instruments and provides lookup helpers.

    All instruments are keyed by their configured id. Callers can refresh
    connections via `refresh()`, which replaces the live dictionary.
    """

    def __init__(self) -> None:
        self.instruments: Dict[str, Instrument] = {}

    def refresh(self, configs: Optional[Iterable[Dict[str, Any]]]) -> List[Dict[str, Optional[str]]]:
        statuses: List[Dict[str, Optional[str]]] = []
        self.instruments = {}
        if not configs:
            return statuses

        for config in configs:
            if not isinstance(config, dict):
                continue
            instrument_id = config.get("id")
            instrument_name = instrument_id if isinstance(instrument_id, str) else None
            try:
                instrument = self._build_instrument(config)
            except Exception as exc:
                if instrument_name:
                    statuses.append(
                        {
                            "instrumentId": instrument_name,
                            "status": "error",
                            "details": str(exc),
                        }
                    )
                continue
            if instrument:
                self.instruments[instrument.id] = instrument
                statuses.append(
                    {
                        "instrumentId": instrument.id,
                        "status": "connected",
                        "details": None,
                    }
                )

        return statuses

    def clear(self) -> List[str]:
        instrument_ids = list(self.instruments.keys())
        self.instruments.clear()
        return instrument_ids

    def get_instrument(self, instrument_id: str) -> Instrument:
        if instrument_id not in self.instruments:
            raise KeyError(f"Instrument not configured: {instrument_id}")
        return self.instruments[instrument_id]

    def __getitem__(self, instrument_id: str) -> Instrument:
        return self.get_instrument(instrument_id)

    def _build_instrument(self, config: Dict[str, Any]) -> Optional[Instrument]:
        instrument_id = config.get("id")
        resource = str(config.get("resource") or "").strip()
        if not isinstance(instrument_id, str) or not instrument_id:
            return None

        if resource.upper().startswith("SIMULATED") or resource == "":
            normalized_resource = resource or "SIMULATED"
            return create_simulated_instrument(instrument_id, normalized_resource, config)

        return MockInstrument(instrument_id, resource)
