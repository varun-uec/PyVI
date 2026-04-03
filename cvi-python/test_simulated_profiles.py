#!/usr/bin/env python3
import asyncio
import sys

sys.path.insert(0, "/Users/varunagarwal/Development/PyVI/cvi-python/python-backend")

from instrument_manager import InstrumentRegistry


async def main() -> None:
    registry = InstrumentRegistry()
    registry.refresh(
        [
            {
                "id": "dmm",
                "resource": "SIMULATED",
                "profile": "multimeter",
                "noise": 0.01,
                "randomness": 0.02,
                "nominalVoltage": 4.95,
            },
            {
                "id": "scope",
                "resource": "SIMULATED:oscilloscope",
                "noise": 0.03,
                "randomness": 0.04,
                "nominalVoltage": 3.3,
                "nominalFrequency": 2000,
                "waveformPoints": 8,
            },
        ]
    )

    dmm = registry["dmm"]
    scope = registry["scope"]

    print("DMM ID:", await dmm.query("*IDN?"))
    print("DMM Voltage:", await dmm.query("MEAS:VOLT:DC?"))
    print("DMM Current:", await dmm.query("MEAS:CURR:DC?"))
    print("Scope ID:", await scope.query("*IDN?"))
    print("Scope Frequency:", await scope.query("MEAS:FREQ?"))
    print("Scope VPP:", await scope.query("MEAS:VPP?"))
    print("Scope Waveform:", await scope.query("WAV:DATA?"))


asyncio.run(main())
