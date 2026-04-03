# CVI Python System - User Guide

## Overview

The **CVI Python System** is a VS Code extension framework that enables real-time instrumentation and data acquisition through a modern, event-driven architecture. It bridges the gap between Python-based measurement instruments and interactive VS Code webviews, allowing seamless integration of scientific and engineering tools into your development workflow.

**CVI** stands for **Configurable Virtual Instruments** — a framework for defining, controlling, and monitoring measurement instruments programmatically.

---

## System Architecture

The system consists of four integrated components working together through a centralized event bus:

### 1. **Core Extension** (`cvi-python-core`)
- **Role**: Central event coordinator and Python subprocess orchestrator
- **Responsibilities**:
  - Manages the lifecycle of the entire system
  - Routes events between UI, data services, and Python backend
  - Spawns and monitors the Python runtime process
  - Ensures no events are lost during startup

### 2. **UI Extension** (`cvi-python-ui`)
- **Role**: Interactive webview for user control and visualization
- **Responsibilities**:
  - Displays real-time instrument data
  - Provides buttons and controls for triggering measurements
  - Shows system status and health indicators
  - Bridges user interactions to the backend

### 3. **Data Extension** (`cvi-python-data`)
- **Role**: High-performance data streaming with backpressure management
- **Responsibilities**:
  - Buffers and queues measurement data from instruments
  - Implements flow control (backpressure) to prevent buffer overflow
  - Maintains separate streams for different instruments
  - Ensures ordered, reliable data delivery

### 4. **Python Backend** (`python-backend`)
- **Role**: Instrument control and measurement logic
- **Responsibilities**:
  - Connects to physical or virtual instruments
  - Executes measurement operations
  - Processes instrument responses
  - Sends data back through the event system

---

## How Users Interact with the System

### Step 1: Create a CVI Project

Create a `project.cvipy` file in your project root:

```yaml
name: my-instrument-project
runtime: python
entrypoint: main.py
```

### Step 2: Define Your Python Entry Point

In `main.py`, define your instruments and measurement logic:

```python
def main() -> dict[str, str]:
    """Entry point for CVI Python runtime."""
    return {
        "name": "my-instrument-project",
        "entrypoint": "main.py",
    }

if __name__ == "__main__":
    main()
```

### Step 3: Click "Read Voltage" (or equivalent control) in the UI

1. Open the VS Code extension
2. The system initializes and displays the UI dashboard
3. Click the "Read Voltage" button (or your custom control)

### Step 4: System Processes Your Request

```
┌─────────────────────────────────────────────┐
│ 1. USER CLICKS BUTTON                       │
│    → ui:click event generated               │
└─────────────────┬───────────────────────────┘
                  ↓
┌─────────────────────────────────────────────┐
│ 2. CORE ROUTES TO PYTHON BACKEND            │
│    → PythonRunner forwards to subprocess    │
└─────────────────┬───────────────────────────┘
                  ↓
┌─────────────────────────────────────────────┐
│ 3. BACKEND PROCESSES REQUEST                │
│    → Connects to instrument                 │
│    → Reads measurement value                │
│    → Formats response                       │
└─────────────────┬───────────────────────────┘
                  ↓
┌─────────────────────────────────────────────┐
│ 4. BACKEND SENDS ACK                        │
│    → system:ack event                       │
│    → UI knows request is being processed    │
└─────────────────┬───────────────────────────┘
                  ↓
┌─────────────────────────────────────────────┐
│ 5. BACKEND SENDS DATA                       │
│    → data:update event with measurement    │
│    → Data extension buffers safely          │
└─────────────────┬───────────────────────────┘
                  ↓
┌─────────────────────────────────────────────┐
│ 6. UI UPDATES WITH RESULT                   │
│    → Webview displays new voltage value     │
│    → Shows timestamp and status             │
└─────────────────────────────────────────────┘
```

### Step 5: Monitor Real-Time Updates

The dashboard displays:
- **Event Stream**: Live log of all system events
- **Metrics**: Event count, latency measurements, request IDs
- **Status Indicators**: System state (idle, loading, processing)
- **Measurement Display**: Current instrument readings

---

## Key Concepts

### Request IDs

Every user action generates a unique `requestId` that flows through the entire system:

```
User clicks → requestId: test-1774754174956-qi2fsi86u
            → system:ack carries same requestId
            → data:update carries same requestId
            → UI updates with correct result
```

**Why?** Ensures that responses from concurrent operations don't get mixed up.

### Sessions

A `sessionId` identifies a complete user session, allowing the system to:
- Track related measurements across time
- Organize data by logical groupings
- Clean up resources when sessions end

### Events

The system uses 8 event types to coordinate all activity:

| Event | Source | Purpose | Example |
|-------|--------|---------|---------|
| `system:ready` | Python Backend | Backend is initialized and ready | `{"instrument_count": 3}` |
| `system:ack` | Python Backend | Acknowledges a user request | `{"acknowledgedType": "ui:click"}` |
| `session:start` | Core | New user session begins | `{"trigger": "user"}` |
| `ui:mount` | UI Extension | Webview is loaded | `{"viewId": "main-view"}` |
| `ui:subscribe` | UI Extension | Webview subscribing to topics | `{"topics": ["voltage", "current"]}` |
| `ui:click` | UI Extension | User clicked a button | `{"elementId": "read-voltage-btn"}` |
| `data:update` | Data Extension | New measurement data available | `{"topics": ["voltage"]}` |
| `instrument:load` | Python Backend | Instrument connected and ready | `{"instrumentId": "multimeter-1"}` |

### Event Flow Guarantees

The system guarantees:

1. **No Lost Events**: Events are queued until the backend is ready
2. **Ordered Processing**: Events within a stream are processed in FIFO order
3. **Request Traceability**: Every event carries requestId for debugging
4. **Error Isolation**: One handler's failure doesn't crash other handlers
5. **Backpressure Management**: Data is buffered safely without overflow

---

## Relationship to CVI (Configurable Virtual Instruments)

### CVI Foundation

**Traditional CVI** (National Instruments) is an industry-standard framework for:
- Defining instrument interfaces programmatically
- Creating virtual representations of physical instruments
- Automating measurement and test operations
- Building reusable instrument drivers

### CVI Python Innovation

This **CVI Python System** brings CVI principles to the VS Code ecosystem with modern enhancements:

| Aspect | Traditional CVI | CVI Python |
|--------|-----------------|-----------|
| **Platform** | Standalone software | VS Code Extension |
| **Language** | LabVIEW (visual) | Python (text-based) |
| **UI** | Custom Windows UI | VS Code Webview |
| **Architecture** | Callback-based | Event-driven (async) |
| **Scaling** | Single-machine | Extensions architecture |
| **Development** | Specialized tooling | Standard IDE (VS Code) |
| **Integration** | Plugin system | npm workspace packages |

### Key Similarities

✅ **Instrument Abstraction**: Both systems abstract physical instruments into programmable interfaces

```python
# CVI Python Example
class Multimeter:
    def read_voltage(self) -> float:
        # Queues ui:click → system:ack → data:update
        # Returns voltage measurement
```

✅ **Session Management**: Both track measurement sessions for organization and cleanup

```python
# Both systems track session lifecycle
sessionId: "session-1774754174956"
```

✅ **Event-Based Coordination**: Both use events to coordinate complex operations

```
Traditional CVI: Event-loop with callbacks
CVI Python:    Event bus with async handlers
```

✅ **Request Tracking**: Both propagate request IDs for debugging and correlation

```json
{
  "type": "data:update",
  "requestId": "test-1774754174956-qi2fsi86u",
  "sessionId": "session-1774754174956"
}
```

✅ **Measurement Streaming**: Both support continuous data streaming from instruments

- CVI: Data streams via TCP/network
- CVI Python: Data streams via event bus with backpressure

---

## Usage Workflow Example

### Scenario: Reading Multiple Sensors

**Project Structure:**
```
sensor-project/
├── project.cvipy
├── main.py
├── instruments/
│   ├── temperature_sensor.py
│   ├── humidity_sensor.py
│   └── pressure_sensor.py
└── measurements.log
```

**User Flow:**

1. **Launch VS Code**
   - CVI Python core extension activates
   - Event system initializes
   - Python backend spawns

2. **UI Appears**
   - Webview mounts (ui:mount event)
   - Dashboard displays with empty state
   - System awaits user interaction (idle status)

3. **Subscribe to Streams**
   - UI sends ui:subscribe with topics: `["temperature", "humidity", "pressure"]`
   - Data extension registers three separate buffers
   - Backpressure managers initialize for each

4. **Read Temperature**
   - Click "Read Temp" button
   - ui:click event generated with requestId
   - Backend receives request
   - Connects to temperature_sensor.py
   - Sends system:ack acknowledgment
   - Reads sensor value (e.g., 23.5°C)
   - Sends data:update with measurement
   - UI updates to show 23.5°C (latency: ~12ms)

5. **Continuous Monitoring**
   - Enable auto-refresh toggle
   - System sends ui:click every 1 second
   - Each generates new requestId
   - Data streams in continuously
   - Backpressure manager ensures no buffer overflow
   - Dashboard shows real-time graph

6. **Export Data**
   - Click "Export CSV"
   - Data extension flushes all buffered measurements
   - Writes to measurements.log
   - UI shows export confirmation

---

## Performance Characteristics

Measured from integration tests:

| Metric | Value | Notes |
|--------|-------|-------|
| **Event Latency (UI→Ack)** | ~12ms | From click to backend acknowledgment |
| **Processing Latency (Ack→Data)** | ~13ms | From ack to measurement data |
| **Total Roundtrip** | ~25ms | Full cycle from click to UI update |
| **Buffer Capacity** | Configurable | Default: 1000 items per stream |
| **Credit Limit** | 100 | Backpressure credit system |
| **Request Timeout** | 5 seconds | Auto-fail if no response |

---

## Advanced Features

### 1. Custom Instrument Drivers

Extend `python-backend/instruments.py` to implement your measurement logic:

```python
class VoltageReader:
    async def read(self, instrument_id: str) -> float:
        # Connect to hardware
        # Perform measurement
        # Return value
        value = await self._read_from_device()
        return value
```

### 2. Multi-Instrument Monitoring

Define multiple instruments in your project:

```python
# systems/instruments/__init__.py
INSTRUMENTS = {
    "multimeter-1": VoltageReader(),
    "multimeter-2": CurrentReader(),
    "thermometer-1": TemperatureReader(),
}
```

### 3. Backpressure-Aware Data Streaming

Configure buffer sizes and credit limits for high-speed data:

```typescript
// In data extension
const manager = new BackpressureManager({
  maxCredits: 500,    // Higher for fast streams
  creditThreshold: 250,
  requestQuantity: 100
});
```

### 4. Custom Event Handlers

Hook into event system from Python backend:

```python
# Listen for ui:subscribe events
if event["type"] == "ui:subscribe":
    topics = event["payload"]["topics"]
    # Initialize only requested instruments
```

---

## Troubleshooting

### Problem: Events Not Flowing

**Cause**: Subscriptions registered after backend starts

**Solution**: Core extension registers inbound subscriptions BEFORE spawning backend (already handled in EventRouter)

### Problem: Data Buffer Overflow

**Cause**: Measurement speed exceeds consumption

**Solution**: System automatically drops oldest items (FIFO) or adjust BackpressureManager credits

### Problem: RequestID Mismatch

**Cause**: Response belongs to different request

**Solution**: System validates requestId on every event; check integration test logs for ID propagation

### Problem: webview Not Updating

**Cause**: UI extension not subscribed to data:update

**Solution**: Ensure ui:subscribe event is sent with correct topics

---

## Integration with CVI Ecosystem

### Bridge to National Instruments CVI

To integrate with existing NI CVI systems:

1. **Wrap CVI TCP Server** in Python using `socket` library
2. **Implement `CVI_Bridge` class** that translates CVI protocol to events
3. **Register in instruments.py** as a custom instrument type
4. **Route measurements** back through event system

```python
class NI_CVI_Bridge:
    def __init__(self, host: str, port: int):
        self.socket = socket.socket()
        self.socket.connect((host, port))
    
    async def read_measurement(self):
        # Query NI CVI server
        # Parse response
        # Return measurement as data:update event
```

### Custom Instrument Protocols

Support any measurement instrument:

- **SCPI** (Standard Commands for Programmable Instruments)
- **Modbus** (Industrial automation)
- **OPC UA** (Industrial IoT)
- **USB** (Direct hardware interface)
- **REST APIs** (Cloud-based sensors)

---

## Best Practices

### 1. Always Include RequestID in Logs

```python
# Good
logger.info(f"Reading voltage", extra={
    "requestId": event.get("requestId"),
    "sessionId": event.get("sessionId")
})

# Avoid
logger.info("Reading voltage")
```

### 2. Validate Event Schema Before Processing

```python
# Always validate
if not validate_event_structure(event):
    logger.error(f"Invalid event: {event}")
    return

# Then safely access
measurement = event["payload"]["value"]
```

### 3. Use SessionID for Data Organization

```python
# Group measurements by session
measurements[sessionId].append({
    "timestamp": event["timestamp"],
    "value": event["payload"]["value"]
})
```

### 4. Handle Backpressure Gracefully

```python
# If buffer full, tell client to slow down
if buffer.is_full():
    emit_event("backpressure:full", {
        "streamId": stream_id,
        "action": "wait"
    })
```

### 5. Cleanup on Session End

```python
# Listen for session:stop
if event["type"] == "session:stop":
    disconnect_instruments()
    flush_buffers()
    cleanup_resources()
```

---

## Quick Start

### 5-Minute Setup

```bash
# 1. Clone the system
git clone <repo> my-cvi-project
cd my-cvi-project

# 2. Install dependencies
npm install

# 3. Build all packages
npm run build

# 4. Open in VS Code
code .

# 5. Open the dashboard
# → http://localhost:3000

# 6. Click "Read Voltage" button
# → Watch events flow in real-time!
```

### First Custom Measurement (15 minutes)

1. **Create** `instruments/my_sensor.py`
2. **Implement** `async def read()` method
3. **Register** in `python-backend/instruments.py`
4. **Handle** `ui:click` event in `runtime.py`
5. **Emit** `data:update` with measurement
6. **Test** via dashboard button

---

## Summary

The **CVI Python System** brings the proven CVI instrument abstraction model into the modern VS Code ecosystem with:

- **Event-driven architecture** for responsive, scalable systems
- **Real-time data visualization** through interactive webviews
- **Backpressure management** for reliable high-speed streaming
- **Request traceability** for debugging and auditing
- **Python-first development** with standard tooling
- **Seamless integration** with existing instrument protocols

Whether you're building a measurement UI, automating tests, or monitoring sensors, CVI Python provides the architecture and tools to do it efficiently—all from within VS Code.

---

## Next Steps

- 📖 Review [Architecture Documentation](./ARCHITECTURE.md) for deep technical details
- 🔧 Explore [Python Backend Guide](./python-backend/README.md) for custom instruments
- 🎨 Check [UI Extension Guide](./extensions/cvi-python-ui/README.md) for webview customization
- 📊 See [Integration Test](./extensions/cvi-python-core/src/integration.test.ts) for full event flow
- 🚀 Try the [Demo Project](./examples/demo-project/) for hands-on experience

---

**Happy measuring! 🔬📈**
