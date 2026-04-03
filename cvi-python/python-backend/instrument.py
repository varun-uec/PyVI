from __future__ import annotations

import abc
import asyncio
import math
import random
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional


@dataclass(frozen=True)
class SimulationSettings:
    profile: str
    noise: float = 0.02
    randomness: float = 0.05
    nominal_voltage: float = 5.0
    nominal_current: float = 0.12
    nominal_resistance: float = 1000.0
    nominal_frequency: float = 1000.0
    waveform_points: int = 64
    waveform_phase: float = 0.0


class Instrument(abc.ABC):
    """
    Base class for hardware instruments.
    """

    def __init__(self, instrument_id: str, resource: str) -> None:
        self.id = instrument_id
        self.resource = resource

    @abc.abstractmethod
    async def read(self, command: str) -> str:
        raise NotImplementedError()

    @abc.abstractmethod
    async def write(self, command: str) -> str:
        raise NotImplementedError()

    async def query(self, command: str) -> str:
        return await self.read(command)


class SimulatedInstrument(Instrument):
    def __init__(
        self,
        instrument_id: str,
        resource: str,
        settings: SimulationSettings,
    ) -> None:
        super().__init__(instrument_id, resource)
        self.settings = settings
        self._rng = random.Random(f"{instrument_id}:{settings.profile}:{resource}")
        self._waveform_index = 0

    async def write(self, command: str) -> str:
        await asyncio.sleep(0)
        return f"ok:{command}"

    def _jitter(self, span: float) -> float:
        gaussian = self._rng.gauss(0.0, max(self.settings.noise, 0.0001) * span)
        uniform = self._rng.uniform(-1.0, 1.0) * self.settings.randomness * span
        return gaussian + uniform

    def _format_scalar(self, value: float, precision: int = 6) -> str:
        return f"{value:.{precision}f}"

    def _idn(self, model: str) -> str:
        return f"CVI,SIM-{model},{self.id},1.0"

    def _timestamp(self) -> float:
        return time.time()


class SimulatedMultimeter(SimulatedInstrument):
    async def read(self, command: str) -> str:
        await asyncio.sleep(0)
        normalized = command.strip().upper()

        if normalized in {"*IDN?", "IDN?"}:
            return self._idn("DMM")

        if "CURR" in normalized:
            value = max(0.0, self.settings.nominal_current + self._jitter(0.02))
            return self._format_scalar(value)

        if "RES" in normalized:
            value = max(0.1, self.settings.nominal_resistance + self._jitter(25.0))
            return self._format_scalar(value, precision=3)

        if "FREQ" in normalized:
            value = max(1.0, self.settings.nominal_frequency + self._jitter(2.5))
            return self._format_scalar(value, precision=2)

        value = max(0.0, self.settings.nominal_voltage + self._jitter(0.08))
        return self._format_scalar(value)


class SimulatedOscilloscope(SimulatedInstrument):
    def _waveform_samples(self) -> List[str]:
        amplitude = max(self.settings.nominal_voltage / 2.0, 0.1)
        points = max(self.settings.waveform_points, 16)
        phase = self.settings.waveform_phase + self._waveform_index * 0.07
        samples: List[str] = []

        for index in range(points):
            angle = phase + ((2 * math.pi) * index / points)
            sample = amplitude * math.sin(angle) + self._jitter(amplitude * 0.1)
            samples.append(self._format_scalar(sample, precision=4))

        self._waveform_index += 1
        return samples

    async def read(self, command: str) -> str:
        await asyncio.sleep(0)
        normalized = command.strip().upper()
        amplitude = max(self.settings.nominal_voltage / 2.0, 0.1)

        if normalized in {"*IDN?", "IDN?"}:
            return self._idn("SCOPE")

        if "WAV:DATA?" in normalized or "CURV?" in normalized:
            return ",".join(self._waveform_samples())

        if "VPP" in normalized:
            value = max(0.1, (amplitude * 2.0) + self._jitter(0.12))
            return self._format_scalar(value, precision=4)

        if "VRMS" in normalized:
            value = max(0.05, (amplitude / math.sqrt(2.0)) + self._jitter(0.05))
            return self._format_scalar(value, precision=4)

        if "FREQ" in normalized:
            value = max(1.0, self.settings.nominal_frequency + self._jitter(12.0))
            return self._format_scalar(value, precision=2)

        if "VAVG" in normalized or "MEAN" in normalized:
            value = self._jitter(0.02)
            return self._format_scalar(value, precision=4)

        return ",".join(self._waveform_samples())


class MockInstrument(SimulatedMultimeter):
    """
    Backwards-compatible default simulated instrument.
    """

    def __init__(
        self,
        instrument_id: str,
        resource: str,
        settings: Optional[SimulationSettings] = None,
    ) -> None:
        super().__init__(
            instrument_id,
            resource,
            settings or SimulationSettings(profile="multimeter"),
        )


def build_simulation_settings(config: Dict[str, Any], resource: str) -> SimulationSettings:
    profile = str(config.get("profile") or "").strip().lower()
    if not profile and resource.upper().startswith("SIMULATED:"):
        profile = resource.split(":", 1)[1].strip().lower()
    if profile not in {"multimeter", "oscilloscope"}:
        profile = "multimeter"

    def _float_value(key: str, default: float) -> float:
        raw = config.get(key)
        if raw is None:
            return default
        try:
            return float(raw)
        except (TypeError, ValueError):
            return default

    def _int_value(key: str, default: int) -> int:
        raw = config.get(key)
        if raw is None:
            return default
        try:
            return int(raw)
        except (TypeError, ValueError):
            return default

    return SimulationSettings(
        profile=profile,
        noise=max(0.0, _float_value("noise", 0.02)),
        randomness=max(0.0, _float_value("randomness", 0.05)),
        nominal_voltage=_float_value("nominalVoltage", 5.0),
        nominal_current=_float_value("nominalCurrent", 0.12),
        nominal_resistance=max(0.1, _float_value("nominalResistance", 1000.0)),
        nominal_frequency=max(1.0, _float_value("nominalFrequency", 1000.0)),
        waveform_points=max(16, _int_value("waveformPoints", 64)),
        waveform_phase=_float_value("waveformPhase", 0.0),
    )


def create_simulated_instrument(
    instrument_id: str,
    resource: str,
    config: Dict[str, Any],
) -> Instrument:
    settings = build_simulation_settings(config, resource)
    if settings.profile == "oscilloscope":
        return SimulatedOscilloscope(instrument_id, resource, settings)
    return MockInstrument(instrument_id, resource, settings)
