#!/usr/bin/env python3
import json
import subprocess

# Test input events
test_events = [
    {
        "type": "session:start",
        "source": "CVI_CORE",
        "sessionId": "test-session-1",
        "requestId": "test-request-1",
        "timestamp": 1700000000000,
        "version": 1,
        "payload": {
            "ui": "ui-layout.json",
            "entry": "main.py",
            "instruments": [],
            "trigger": "user"
        }
    },
    {
        "type": "ui:click",
        "source": "CVI_UI",
        "sessionId": "test-session-1",
        "requestId": "test-request-2",
        "timestamp": 1700000000001,
        "version": 1,
        "payload": {"action": "read_voltage"}
    }
]

test_input = "\n".join(json.dumps(e) for e in test_events) + "\n"

# Run runtime
try:
    result = subprocess.run(
        ["python3", "python-backend/runtime.py"],
        input=test_input,
        capture_output=True,
        text=True,
        timeout=2
    )
    
    # Parse output
    print("=== STDOUT (Events) ===")
    events_received = 0
    for line in result.stdout.strip().split('\n'):
        if line:
            try:
                event = json.loads(line)
                print(f"✓ Event: type={event['type']} request_id={event.get('requestId')}")
                events_received += 1
            except:
                print(f"✗ Invalid JSON: {line}")
    
    print(f"\n=== STDERR (Logs) ===")
    for line in result.stderr.strip().split('\n'):
        if line:
            print(f"  {line}")
    
    print(f"\n=== Summary ===")
    print(f"Events received: {events_received}")
    print(f"Return code: {result.returncode}")
    
except subprocess.TimeoutExpired:
    print("✗ Process timeout")
except Exception as e:
    print(f"✗ Error: {e}")
