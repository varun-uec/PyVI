/**
 * Integration Test - Event Flow Verification
 *
 * Test: Simulate ui:click → backend → system:ack → data:update
 * Verify: requestId propagation across entire flow
 *
 * No external frameworks - pure Node.js event tracking
 */

import {
  AppEvent,
  createEvent,
  eventBus,
  EventBus,
  EventType,
  EXTENSION_IDS,
  LOG_PREFIX,
  validateEvent,
  EventByType,
} from "@cvi-python/shared";

interface TestResult {
  eventType: EventType;
  requestId: string | null;
  timestamp: number;
  received: boolean;
}

/**
 * Minimal integration test runner
 */
class IntegrationTest {
  private eventBus: EventBus;
  private testResults: TestResult[] = [];
  private testRequestId: string;
  private testSessionId: string;

  constructor(eventBus: EventBus) {
    this.eventBus = eventBus;
    this.testRequestId = `test-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.testSessionId = `session-${Date.now()}`;
  }

  /**
   * Setup event listeners for test verification
   */
  private setupListeners(): void {
    console.log(`\n${LOG_PREFIX} TEST: Setting up event listeners`);

    // Listen for system:ack
    this.eventBus.subscribe("system:ack", (event: EventByType<"system:ack">) => {
      this.logEventReceived("system:ack", event);
      this.recordResult("system:ack", event.requestId);
    });

    // Listen for data:update
    this.eventBus.subscribe("data:update", (event: EventByType<"data:update">) => {
      this.logEventReceived("data:update", event);
      this.recordResult("data:update", event.requestId);
    });

    console.log(`${LOG_PREFIX} TEST: Listeners registered`);
  }

  /**
   * Simulate ui:click event from webview
   */
  private simulateUIClick(): void {
    console.log(
      `\n${LOG_PREFIX} TEST: Simulating ui:click with requestId=${this.testRequestId}`
    );

    const uiClickEvent = createEvent(
      "ui:click",
      EXTENSION_IDS.ui,
      { action: "read_voltage" },
      this.testRequestId,
      this.testSessionId
    );

    this.logEventSent("ui:click", uiClickEvent);
    this.recordResult("ui:click", uiClickEvent.requestId);

    // Publish to event bus
    this.eventBus.publish(uiClickEvent);
  }

  /**
   * Simulate backend response - system:ack
   */
  private simulateBackendAck(): void {
    console.log(`${LOG_PREFIX} TEST: Simulating backend system:ack response`);

    const ackEvent = createEvent(
      "system:ack",
      EXTENSION_IDS.backend,
      { acknowledgedType: "ui:click" },
      this.testRequestId,
      this.testSessionId
    );

    this.logEventSent("system:ack (backend)", ackEvent);
    this.eventBus.publish(ackEvent);
  }

  /**
   * Simulate backend response - data:update
   */
  private simulateBackendUpdate(): void {
    console.log(`${LOG_PREFIX} TEST: Simulating backend data:update response`);

    const updateEvent = createEvent(
      "data:update",
      EXTENSION_IDS.data,
      {
        topics: ["test-voltage", "test-status"]
      },
      this.testRequestId,
      this.testSessionId
    );

    this.logEventSent("data:update (backend)", updateEvent);
    this.eventBus.publish(updateEvent);
  }

  /**
   * Record event result for verification
   */
  private recordResult(eventType: EventType, requestId: string | null): void {
    this.testResults.push({
      eventType,
      requestId,
      timestamp: Date.now(),
      received: true
    });
  }

  /**
   * Log event being sent to event bus
   */
  private logEventSent(label: string, event: AppEvent): void {
    console.log(`${LOG_PREFIX} TEST: SEND ${label}`, {
      type: event.type,
      source: event.source,
      requestId: event.requestId,
      sessionId: event.sessionId,
      timestamp: new Date(event.timestamp).toISOString()
    });
  }

  /**
   * Log event received from event bus
   */
  private logEventReceived(label: string, event: AppEvent): void {
    console.log(`${LOG_PREFIX} TEST: RECV ${label}`, {
      type: event.type,
      source: event.source,
      requestId: event.requestId,
      sessionId: event.sessionId,
      timestamp: new Date(event.timestamp).toISOString()
    });
  }

  /**
   * Verify test results
   */
  private verifyResults(): number {
    console.log(`\n${LOG_PREFIX} TEST: Verification Results`);
    console.log("=".repeat(80));

    // Extract results by event type
    const byEventType = new Map<EventType, TestResult[]>();

    for (const result of this.testResults) {
      if (!byEventType.has(result.eventType)) {
        byEventType.set(result.eventType, []);
      }
      byEventType.get(result.eventType)!.push(result);
    }

    // Verify each expected event type
    const expectedEvents: EventType[] = ["ui:click", "system:ack", "data:update"];
    let allPassed = true;

    for (const eventType of expectedEvents) {
      const results = byEventType.get(eventType) || [];
      const found = results.length > 0;
      const passFail = found ? "✓ PASS" : "✗ FAIL";

      console.log(`${passFail}: Event ${eventType}`);

      if (results.length > 0) {
        for (const result of results) {
          const requestIdMatch =
            result.requestId === this.testRequestId ? "✓" : "✗";
          console.log(
            `  - requestId: ${requestIdMatch} ${result.requestId === this.testRequestId ? result.requestId : "MISMATCH"}`
          );
          console.log(`  - timestamp: ${new Date(result.timestamp).toISOString()}`);

          if (result.requestId !== this.testRequestId) {
            allPassed = false;
          }
        }
      } else {
        allPassed = false;
      }
    }

    // RequestId propagation check
    console.log("\n" + "=".repeat(80));
    console.log(`${LOG_PREFIX} TEST: RequestId Propagation`);

    const allRequestIds = this.testResults.map((r) => r.requestId);
    const uniqueRequestIds = new Set(allRequestIds);
    const allMatch = uniqueRequestIds.size === 1 && allRequestIds[0] === this.testRequestId;

    if (allMatch) {
      console.log(`✓ PASS: All events have matching requestId: ${this.testRequestId}`);
    } else {
      console.log(`✗ FAIL: RequestId mismatch detected`);
      for (const [id, count] of Array.from(uniqueRequestIds).map((id) => [
        id,
        allRequestIds.filter((x) => x === id).length
      ])) {
        console.log(`  - ${id}: ${count} events`);
      }
      allPassed = false;
    }

    // Final result
    console.log("\n" + "=".repeat(80));
    console.log(`${LOG_PREFIX} TEST: Overall Result`);

    if (allPassed) {
      console.log("✓ ALL TESTS PASSED");
      return 0;
    } else {
      console.log("✗ SOME TESTS FAILED");
      return 1;
    }
  }

  /**
   * Log full event chain
   */
  private logEventChain(): void {
    console.log(`\n${LOG_PREFIX} TEST: Full Event Chain`);
    console.log("=".repeat(80));

    const sorted = [...this.testResults].sort((a, b) => a.timestamp - b.timestamp);

    for (let i = 0; i < sorted.length; i++) {
      const result = sorted[i];
      const arrow = i < sorted.length - 1 ? "↓" : "✓";

      console.log(`${arrow} ${i + 1}. ${result.eventType}`);
      console.log(`   requestId: ${result.requestId}`);
      console.log(`   timestamp: ${new Date(result.timestamp).toISOString()}`);

      if (i < sorted.length - 1) {
        const next = sorted[i + 1];
        const delta = next.timestamp - result.timestamp;
        console.log(`   delay: ${delta}ms`);
      }
    }

    console.log("=".repeat(80));
  }

  /**
   * Run the complete test suite
   */
  async run(): Promise<number> {
    console.log("\n" + "=".repeat(80));
    console.log(`${LOG_PREFIX} TEST: Starting Integration Test`);
    console.log(`Test ID: ${this.testRequestId}`);
    console.log(`Session ID: ${this.testSessionId}`);
    console.log("=".repeat(80));

    this.setupListeners();

    // Simulate the full event flow
    this.simulateUIClick();

    // Small delay to simulate backend processing
    await new Promise((resolve) => setTimeout(resolve, 10));

    this.simulateBackendAck();

    // Small delay between responses
    await new Promise((resolve) => setTimeout(resolve, 10));

    this.simulateBackendUpdate();

    // Small delay for all listeners to process
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Verify and report
    this.logEventChain();
    const result = this.verifyResults();

    console.log("\n" + "=".repeat(80) + "\n");

    return result;
  }
}

/**
 * Main entry point
 */
export async function run(): Promise<number> {
  try {
    const test = new IntegrationTest(eventBus);
    const result = await test.run();
    return result;
  } catch (error) {
    console.error(`${LOG_PREFIX} TEST: Fatal error`, {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    });
    return 1;
  }
}
