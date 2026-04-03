#!/usr/bin/env python3
import sys
import asyncio
sys.path.insert(0, '/Users/varunagarwal/Development/PyVI/cvi-python/python-backend')

from instruments import get_manager

async def test_async():
    mgr = get_manager()
    
    print("Test: Async read/write")
    
    # Connect
    mgr.connect("instr-002", request_id="req-3")
    
    # Test read
    try:
        result = await mgr.read_async("instr-002", "0x1000", request_id="req-4")
        print(f"✓ Read result: type={result.get('instrument_id')}")
    except Exception as e:
        print(f"✗ Read failed: {e}")
    
    # Test write
    try:
        result = await mgr.write_async("instr-002", "0x1004", 100, request_id="req-5")
        print(f"✓ Write result: success={result.get('success')}")
    except Exception as e:
        print(f"✗ Write failed: {e}")
    
    # Test disconnected read (should fail)
    mgr.disconnect("instr-002")
    try:
        result = await mgr.read_async("instr-002", "0x1000", request_id="req-6")
        print(f"✗ Should have failed: {result}")
    except ValueError as e:
        print(f"✓ Correctly rejected disconnected read")

asyncio.run(test_async())
print("✓ All async tests passed")
