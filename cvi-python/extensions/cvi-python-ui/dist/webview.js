"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWebviewHtml = getWebviewHtml;
const DASHBOARD_CONFIG = {
    title: "CVI Dashboard",
    controls: [
        {
            controlId: "read-voltage-btn",
            component: "button",
            label: "Read Voltage"
        },
        {
            controlId: "start-stream-btn",
            component: "button",
            label: "Start Stream",
            activeLabel: "Streaming"
        },
        {
            controlId: "voltage-display",
            component: "numericDisplay",
            label: "Voltage",
            unit: "V",
            valueKey: "voltage"
        },
        {
            controlId: "status-indicator",
            component: "statusIndicator",
            statusKey: "statusIndicator",
            labelKey: "statusLabel"
        }
    ]
};
function getStyles() {
    return `
    :root {
      color-scheme: light dark;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      font-family: var(--vscode-font-family, "Segoe UI", sans-serif);
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
    }

    button,
    input,
    output {
      font: inherit;
    }

    .dashboard {
      min-height: 100vh;
      padding: 24px;
      display: grid;
      gap: 20px;
      align-content: start;
    }

    .panel {
      background: var(--vscode-sideBar-background);
      border: 1px solid var(--vscode-widget-border);
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.12);
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 20px;
    }

    .title {
      margin: 0;
      font-size: 18px;
      font-weight: 600;
    }

    .session {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }

    .controls {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 20px;
    }

    .button {
      min-width: 140px;
      padding: 10px 16px;
      border: 1px solid transparent;
      border-radius: 10px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      cursor: pointer;
      transition: transform 120ms ease, background 120ms ease, border-color 120ms ease;
    }

    .button:hover {
      background: var(--vscode-button-hoverBackground);
      transform: translateY(-1px);
    }

    .button.streaming {
      border-color: var(--vscode-testing-iconPassed, #2ea043);
    }

    .readout {
      display: grid;
      gap: 8px;
      margin-bottom: 20px;
    }

    .label {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--vscode-descriptionForeground);
    }

    .value {
      display: inline-flex;
      align-items: baseline;
      gap: 8px;
      padding: 16px 18px;
      border-radius: 12px;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-widget-border);
    }

    .value-number {
      font-size: 32px;
      font-weight: 700;
      line-height: 1;
    }

    .value-unit {
      font-size: 14px;
      color: var(--vscode-descriptionForeground);
    }

    .status {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 12px 14px;
      border-radius: 999px;
      width: fit-content;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-widget-border);
    }

    .status-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--vscode-descriptionForeground);
      box-shadow: 0 0 0 4px color-mix(in srgb, currentColor 18%, transparent);
    }

    .status-idle .status-dot {
      color: var(--vscode-descriptionForeground);
      background: var(--vscode-descriptionForeground);
    }

    .status-streaming .status-dot {
      color: var(--vscode-testing-iconPassed, #2ea043);
      background: var(--vscode-testing-iconPassed, #2ea043);
    }

    .status-error .status-dot {
      color: var(--vscode-testing-iconErrored, #f85149);
      background: var(--vscode-testing-iconErrored, #f85149);
    }

    .status-text {
      font-size: 13px;
      font-weight: 500;
    }

    @media (max-width: 640px) {
      .dashboard {
        padding: 16px;
      }

      .header {
        flex-direction: column;
        align-items: flex-start;
      }

      .controls {
        flex-direction: column;
      }

      .button {
        width: 100%;
      }
    }
  `;
}
function getScript(config) {
    return `
    const vscode = acquireVsCodeApi();
    const initialState = vscode.getState() || {};
    const app = document.getElementById('app');
    const config = ${JSON.stringify(config)};
    const componentByControlId = new Map(
      config.controls.map(function (control) {
        return [control.controlId, control];
      })
    );

    const state = {
      sessionId: initialState.sessionId || null,
      voltage: typeof initialState.voltage === 'number' ? initialState.voltage : null,
      statusIndicator: initialState.statusIndicator || 'idle',
      statusLabel: initialState.statusLabel || 'Idle',
      isStreaming: Boolean(initialState.isStreaming)
    };

    function persistState() {
      vscode.setState(state);
    }

    function formatVoltage(value) {
      return typeof value === 'number' ? value.toFixed(2) : '--.--';
    }

    function createRequestId(prefix) {
      return prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    }

    function emitClick(controlId) {
      vscode.postMessage({
        type: 'ui:click',
        sessionId: state.sessionId,
        requestId: createRequestId(controlId),
        payload: { elementId: controlId }
      });
    }

    function renderButton(control) {
      const isStreamingButton = control.controlId === 'start-stream-btn';
      const isActive = isStreamingButton && state.isStreaming;
      const label = isActive && control.activeLabel ? control.activeLabel : control.label;
      const buttonClass = isActive ? 'button streaming' : 'button';

      return '<button id="' + control.controlId + '" class="' + buttonClass + '" type="button">' + label + '</button>';
    }

    function renderNumericDisplay(control) {
      return (
        '<div id="' + control.controlId + '" class="readout">' +
          '<span class="label">' + control.label + '</span>' +
          '<div class="value">' +
            '<output class="value-number">' + formatVoltage(state[control.valueKey]) + '</output>' +
            '<span class="value-unit">' + control.unit + '</span>' +
          '</div>' +
        '</div>'
      );
    }

    function renderStatusIndicator(control) {
      const statusClass = 'status-' + state[control.statusKey];

      return (
        '<div id="' + control.controlId + '" class="status ' + statusClass + '">' +
          '<span class="status-dot" aria-hidden="true"></span>' +
          '<span class="status-text">' + state[control.labelKey] + '</span>' +
        '</div>'
      );
    }

    const componentRenderers = {
      button: renderButton,
      numericDisplay: renderNumericDisplay,
      statusIndicator: renderStatusIndicator
    };

    function renderControl(control) {
      return componentRenderers[control.component](control);
    }

    function render() {
      const buttonControls = config.controls.filter(function (control) {
        return control.component === 'button';
      });
      const displayControls = config.controls.filter(function (control) {
        return control.component === 'numericDisplay';
      });
      const statusControls = config.controls.filter(function (control) {
        return control.component === 'statusIndicator';
      });

      app.innerHTML =
        '<main class="dashboard">' +
          '<section class="panel">' +
            '<div class="header">' +
              '<h1 class="title">' + config.title + '</h1>' +
              '<span class="session">Session: ' + (state.sessionId || 'Not connected') + '</span>' +
            '</div>' +
            '<div class="controls">' + buttonControls.map(renderControl).join('') + '</div>' +
            displayControls.map(renderControl).join('') +
            statusControls.map(renderControl).join('') +
          '</section>' +
        '</main>';

      buttonControls.forEach(function (control) {
        const component = componentByControlId.get(control.controlId);
        const element = document.getElementById(control.controlId);

        if (component && element) {
          element.addEventListener('click', function () {
            emitClick(component.controlId);
          });
        }
      });
    }

    function applyDataUpdate(message) {
      const payload = message && message.payload ? message.payload : {};
      const data = payload && payload.data ? payload.data : {};

      if (typeof data.voltage === 'number') {
        state.voltage = data.voltage;
      }

      if (typeof data.statusLabel === 'string' && data.statusLabel.length > 0) {
        state.statusLabel = data.statusLabel;
      }

      if (typeof data.statusIndicator === 'string' && data.statusIndicator.length > 0) {
        state.statusIndicator = data.statusIndicator;
      }

      if (typeof data.isStreaming === 'boolean') {
        state.isStreaming = data.isStreaming;
      }

      persistState();
      render();
    }

    function applySessionStart(message) {
      if (message && typeof message.sessionId === 'string' && message.sessionId.length > 0) {
        state.sessionId = message.sessionId;
        persistState();
        render();
      }
    }

    window.addEventListener('message', function (event) {
      const message = event.data || {};

      if (message.type === 'data:update') {
        applyDataUpdate(message);
        return;
      }

      if (message.type === 'session:start') {
        applySessionStart(message);
      }
    });

    render();
  `;
}
function getWebviewHtml(webview, nonce) {
    return `<!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta
        http-equiv="Content-Security-Policy"
        content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';"
      />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>CVI Dashboard</title>
      <style nonce="${nonce}">${getStyles()}</style>
    </head>
    <body>
      <div id="app"></div>
      <script nonce="${nonce}">${getScript(DASHBOARD_CONFIG)}</script>
    </body>
  </html>`;
}
