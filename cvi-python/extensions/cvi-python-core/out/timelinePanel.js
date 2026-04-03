"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.TimelinePanel = void 0;
const vscode = __importStar(require("vscode"));
const eventTimeline_1 = require("./eventTimeline");
class TimelinePanel {
    constructor(maxEvents = 1000) {
        this.panel = null;
        this.failures = [];
        this.collector = new eventTimeline_1.EventTimelineCollector(maxEvents);
    }
    show() {
        if (this.panel) {
            this.panel.reveal(vscode.ViewColumn.Two);
            this.postState();
            return;
        }
        this.panel = vscode.window.createWebviewPanel("cviEventTimeline", "CVI Event Timeline", vscode.ViewColumn.Two, {
            enableScripts: true,
            retainContextWhenHidden: true
        });
        this.panel.webview.html = this.getHtml(this.panel.webview, this.createNonce());
        this.panel.onDidDispose(() => {
            this.panel = null;
        });
        this.postState();
    }
    recordEvent(event) {
        this.collector.recordEvent(event);
        this.postState();
    }
    recordFailure(failure) {
        this.failures.unshift(failure);
        if (this.failures.length > 100) {
            this.failures.pop();
        }
        this.postState();
    }
    dispose() {
        this.panel?.dispose();
        this.panel = null;
    }
    postState() {
        if (!this.panel) {
            return;
        }
        const exported = this.collector.export();
        this.panel.webview.postMessage({
            type: "timeline:update",
            payload: {
                entries: exported.entries,
                timelines: exported.timelines,
                statistics: exported.statistics,
                failures: this.failures
            }
        });
    }
    getHtml(webview, nonce) {
        return `<!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta
          http-equiv="Content-Security-Policy"
          content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';"
        />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>CVI Event Timeline</title>
        <style>
          body {
            margin: 0;
            padding: 16px;
            background: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
            font-family: var(--vscode-font-family);
          }

          .toolbar {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 8px;
            margin-bottom: 16px;
          }

          input {
            padding: 8px 10px;
            border: 1px solid var(--vscode-widget-border);
            border-radius: 6px;
            background: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
          }

          .group {
            border: 1px solid var(--vscode-widget-border);
            border-radius: 10px;
            padding: 12px;
            margin-bottom: 12px;
            background: var(--vscode-sideBar-background);
          }

          .group h3 {
            margin: 0 0 8px;
            font-size: 13px;
          }

          .event {
            display: grid;
            grid-template-columns: 160px 120px 1fr;
            gap: 12px;
            font-size: 12px;
            padding: 6px 0;
            border-top: 1px solid color-mix(in srgb, var(--vscode-widget-border) 70%, transparent);
          }

          .event:first-of-type {
            border-top: none;
          }

          .failure {
            margin-top: 16px;
            padding: 12px;
            border-radius: 10px;
            background: color-mix(in srgb, var(--vscode-inputValidation-errorBackground, #5a1d1d) 40%, transparent);
            border: 1px solid var(--vscode-inputValidation-errorBorder, #f14c4c);
          }

          .stats {
            background: color-mix(in srgb, var(--vscode-sideBar-background) 80%, var(--vscode-terminalCursor-background));
          }

          .stat-row {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 8px;
            font-size: 12px;
          }

          .stat-row span {
            padding: 4px 8px;
            background: var(--vscode-editor-background);
            border-radius: 4px;
            border: 1px solid var(--vscode-widget-border);
          }
        </style>
      </head>
      <body>
        <div class="toolbar">
          <input id="requestIdFilter" placeholder="Filter by requestId" />
          <input id="eventTypeFilter" placeholder="Filter by event type" />
          <input id="sessionIdFilter" placeholder="Filter by sessionId" />
        </div>
        <div id="statistics"></div>
        <div id="timeline"></div>
        <script nonce="${nonce}">
          const vscode = acquireVsCodeApi();
          const state = {
            entries: [],
            timelines: [],
            statistics: null,
            failures: [],
            filters: {
              requestId: '',
              eventType: '',
              sessionId: ''
            }
          };

          function formatTime(timestamp) {
            return new Date(timestamp).toLocaleTimeString();
          }

          function matchesFilters(entry) {
            const requestMatch = !state.filters.requestId || (entry.event.requestId || '').includes(state.filters.requestId);
            const typeMatch = !state.filters.eventType || entry.event.type.includes(state.filters.eventType);
            const sessionMatch = !state.filters.sessionId || (entry.event.sessionId || '').includes(state.filters.sessionId);
            return requestMatch && typeMatch && sessionMatch;
          }

          function renderStatistics() {
            if (!state.statistics) return;
            const stats = state.statistics;
            const container = document.getElementById('statistics');
            let html = '<section class="group stats">';
            html += '<h3>Timeline Statistics</h3>';
            html += '<div class="stat-row">';
            html += '<span>Total Events: ' + stats.totalEvents + '</span>';
            html += '<span>Total Requests: ' + stats.totalRequests + '</span>';
            html += '<span>Avg Duration: ' + stats.averageDuration.toFixed(2) + 'ms</span>';
            html += '<span>Failed: ' + stats.failedRequests + '</span>';
            html += '<span>Pending: ' + stats.pendingRequests + '</span>';
            html += '</div>';
            html += '</section>';
            container.innerHTML = html;
          }

          function render() {
            const container = document.getElementById('timeline');
            const grouped = new Map();
            const filteredEntries = state.entries.filter(matchesFilters);

            filteredEntries.forEach((entry) => {
              const key = entry.event.requestId || 'no-request';
              if (!grouped.has(key)) {
                grouped.set(key, []);
              }
              grouped.get(key).push(entry);
            });

            let html = '';
            grouped.forEach((entries, requestId) => {
              const timeline = state.timelines.find(t => t.requestId === requestId);
              const duration = timeline?.duration !== null ? timeline?.duration + 'ms' : 'pending';
              const status = timeline?.status || 'unknown';
              
              html += '<section class="group">';
              html += '<h3>' + requestId + ' · ' + status + ' · ' + duration + '</h3>';

              entries.forEach((entry, index) => {
                const latency = entry.latencyFromPrevious !== null ? entry.latencyFromPrevious + 'ms' : 'start';
                html += '<div class="event">';
                html += '<span>' + formatTime(entry.event.timestamp) + '</span>';
                html += '<span>' + latency + '</span>';
                html += '<span>' + entry.event.type + ' · ' + entry.event.source + ' · ' + (entry.event.sessionId || 'no-session') + '</span>';
                html += '</div>';
              });

              html += '</section>';
            });

            if (state.failures.length > 0) {
              state.failures.forEach((failure) => {
                html += '<section class="failure">';
                html += '<strong>Failure:</strong> ' + failure.requestId + ' · ' + failure.reason;
                html += '</section>';
              });
            }

            container.innerHTML = html || '<p>No events captured yet.</p>';
          }

          function bindFilters() {
            ['requestId', 'eventType', 'sessionId'].forEach((key) => {
              const input = document.getElementById(key + 'Filter');
              input.addEventListener('input', (event) => {
                state.filters[key] = event.target.value;
                render();
              });
            });
          }

          window.addEventListener('message', (event) => {
            const message = event.data || {};
            if (message.type !== 'timeline:update') {
              return;
            }

            state.entries = message.payload.entries || [];
            state.timelines = message.payload.timelines || [];
            state.statistics = message.payload.statistics || null;
            state.failures = message.payload.failures || [];
            renderStatistics();
            render();
          });

          bindFilters();
          render();
        </script>
      </body>
    </html>`;
    }
    createNonce() {
        return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    }
}
exports.TimelinePanel = TimelinePanel;
