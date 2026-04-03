import * as vscode from "vscode";
import { PageSchema } from "@cvi-python/shared";
import { getUndoRedoManagerScript } from "./uiUndoRedoManager";

function getStyles(): string {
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
    output,
    select {
      font: inherit;
    }

    .dashboard {
      min-height: 100vh;
      padding: 24px;
      display: grid;
      gap: 16px;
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
      margin-bottom: 16px;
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

    .instrument-status-list {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }

    .instrument-status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      border-radius: 999px;
      border: 1px solid var(--vscode-widget-border);
      background: var(--vscode-editor-background);
      font-size: 12px;
    }

    .instrument-status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--vscode-descriptionForeground);
    }

    .instrument-status.connected .instrument-status-dot {
      background: var(--vscode-testing-iconPassed, #2ea043);
    }

    .instrument-status.disconnected .instrument-status-dot {
      background: var(--vscode-descriptionForeground);
    }

    .instrument-status.error .instrument-status-dot {
      background: var(--vscode-testing-iconErrored, #f85149);
    }

    .instrument-status-label {
      color: var(--vscode-descriptionForeground);
      text-transform: capitalize;
    }

    .toolbar {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }

    .workspace-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 14px;
      margin-bottom: 16px;
      border: 1px solid var(--vscode-widget-border);
      border-radius: 10px;
      background: var(--vscode-editor-background);
    }

    .workspace-banner-copy {
      display: grid;
      gap: 4px;
    }

    .workspace-banner-title {
      font-weight: 600;
    }

    .workspace-banner-text {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }

    .panel-switcher {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }

    .panel-tab {
      font-size: 12px;
    }

    .panel-tab.active {
      border-color: var(--vscode-focusBorder);
      background: var(--vscode-button-background);
    }

    .toolbar-button {
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid var(--vscode-widget-border);
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      cursor: pointer;
    }

    .toolbar-button.active {
      border-color: var(--vscode-focusBorder);
    }

    .request-summary {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }

    .controls-container {
      display: grid;
      gap: 16px;
      position: relative;
      min-height: 220px;
    }

    .controls-container.absolute-layout {
      display: block;
      position: relative;
    }

    .alignment-guide {
      position: absolute;
      pointer-events: none;
      background: var(--vscode-focusBorder);
      opacity: 0.75;
      z-index: 9999;
    }

    .alignment-guide.vertical {
      top: 0;
      bottom: 0;
      width: 1px;
    }

    .alignment-guide.horizontal {
      left: 0;
      right: 0;
      height: 1px;
    }

    .control-shell {
      display: flex;
      flex-direction: column;
      gap: 8px;
      position: relative;
    }

    .control-shell.absolute {
      position: absolute;
    }

    .control-shell .control-resizer {
      display: none;
    }

    .control-shell.edit-mode .control-resizer {
      display: block;
      position: absolute;
      width: 16px;
      height: 16px;
      right: 6px;
      bottom: 6px;
      border-radius: 50%;
      background: var(--vscode-focusBorder);
      cursor: se-resize;
      opacity: 0.9;
      border: 2px solid var(--vscode-sideBar-background);
      box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.15);
    }

    .control-shell.edit-mode {
      cursor: pointer;
    }

    .control-shell.selected {
      outline: 2px solid var(--vscode-focusBorder);
      outline-offset: 4px;
      border-radius: 10px;
    }

    .control-shell.failed .control-label {
      color: var(--vscode-testing-iconErrored, #f85149);
    }

    .control-shell.pending {
      opacity: 0.88;
    }

    .control-label {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--vscode-descriptionForeground);
      font-weight: 500;
    }

    .button-control {
      min-width: 140px;
      padding: 10px 16px;
      border: 1px solid transparent;
      border-radius: 10px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      cursor: pointer;
      transition: transform 120ms ease, background 120ms ease;
      width: fit-content;
    }

    .button-control:hover {
      background: var(--vscode-button-hoverBackground);
      transform: translateY(-2px);
    }

    .button-control.pending {
      opacity: 0.7;
    }

    .button-control:disabled,
    .toggle-switch:disabled,
    .dropdown-control:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .display-control {
      display: inline-flex;
      align-items: baseline;
      gap: 8px;
      padding: 16px 18px;
      border-radius: 12px;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-widget-border);
      width: fit-content;
      min-width: 200px;
    }

    .display-value {
      font-size: 24px;
      font-weight: 700;
      line-height: 1;
      font-family: "Monaco", "Menlo", "Ubuntu Mono", monospace;
    }

    .display-unit {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }

    .toggle-control {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .toggle-switch {
      position: relative;
      width: 48px;
      height: 24px;
      background: var(--vscode-widget-border);
      border-radius: 12px;
      cursor: pointer;
      transition: background 120ms ease;
      border: none;
      padding: 0;
    }

    .toggle-switch.active {
      background: var(--vscode-testing-iconPassed, #2ea043);
    }

    .toggle-indicator {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 20px;
      height: 20px;
      background: white;
      border-radius: 10px;
      transition: left 120ms ease;
    }

    .toggle-switch.active .toggle-indicator {
      left: 26px;
    }

    .dropdown-control {
      padding: 8px 12px;
      border: 1px solid var(--vscode-widget-border);
      border-radius: 6px;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      cursor: pointer;
      width: fit-content;
      min-width: 160px;
    }

    .request-state {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }

    .edit-inspector {
      padding: 12px;
      border-radius: 10px;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-widget-border);
      font-size: 12px;
    }

    .edit-inspector pre {
      margin: 0;
      white-space: pre-wrap;
    }

    @media (max-width: 640px) {
      .dashboard {
        padding: 16px;
      }

      .header {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  `;
}

function getScript(schema: PageSchema, workspaceAvailable: boolean): string {
  const schemaJson = JSON.stringify(schema);
  const undoRedoManagerScript = getUndoRedoManagerScript();

  return `
    const vscode = acquireVsCodeApi();
    const schema = ${schemaJson};
    ${undoRedoManagerScript}
    const initialState = vscode.getState() || {};
    const app = document.getElementById('app');
    const initialSelectedControlIds = Array.isArray(initialState.selectedControlIds)
      ? initialState.selectedControlIds.filter(function (value) {
          return typeof value === 'string' && value.length > 0;
        })
      : (typeof initialState.selectedControlId === 'string' && initialState.selectedControlId.length > 0
          ? [initialState.selectedControlId]
          : []);

    const state = {
      sessionId: initialState.sessionId || null,
      values: initialState.values || {},
      requests: initialState.requests || {},
      instrumentStatuses: initialState.instrumentStatuses || {},
      instrumentOrder: Array.isArray(initialState.instrumentOrder) ? initialState.instrumentOrder : [],
      mode: initialState.mode === "edit" ? "edit" : "view",
      snapEnabled: initialState.snapEnabled === false ? false : true,
      selectedControlIds: initialSelectedControlIds,
      activePanelId: initialState.activePanelId || null,
      workspaceReady: initialState.workspaceReady === false ? false : ${workspaceAvailable ? "true" : "false"},
      runStatus: typeof initialState.runStatus === 'string'
        ? initialState.runStatus
        : (${workspaceAvailable ? "true" : "false"} ? 'Stopped' : 'Open a workspace folder')
    };

    const panels = resolvePanels(schema);
    if (panels.length && !state.activePanelId) {
      state.activePanelId = panels[0].id;
    } else if (
      state.activePanelId &&
      !panels.some(function (panel) {
        return panel.id === state.activePanelId;
      })
    ) {
      state.activePanelId = panels.length ? panels[0].id : null;
    }

    function resolvePanels(definition) {
      if (Array.isArray(definition.panels) && definition.panels.length > 0) {
        return definition.panels;
      }

      if (definition.panel) {
        return [definition.panel];
      }

      if (Array.isArray(definition.controls) && definition.controls.length > 0) {
        return [
          {
            id: "main_panel",
            controls: definition.controls
          }
        ];
      }

      return [];
    }

    function getActivePanel() {
      if (!panels.length) {
        return null;
      }

      return (
        panels.find(function (panel) {
          return panel.id === state.activePanelId;
        }) || panels[0]
      );
    }

    function getActivePanelControls() {
      var panel = getActivePanel();
      return panel ? panel.controls : [];
    }

    function getAllControls() {
      return panels.reduce(function (acc, panel) {
        return acc.concat(panel.controls);
      }, []);
    }

    function setActivePanel(panelId) {
      if (state.activePanelId === panelId) {
        return;
      }

      state.activePanelId = panelId;
      state.selectedControlIds = [];
      persistState();
      render();
    }

    function persistState() {
      vscode.setState(state);
    }

    function cloneValue(value) {
      return JSON.parse(JSON.stringify(value));
    }

    function captureLayoutSnapshot() {
      return {
        panels: cloneValue(panels)
      };
    }

    const layoutHistory = createUndoRedoManager(captureLayoutSnapshot());

    function syncLayoutSnapshot() {
      vscode.postMessage({
        type: 'schema:replacePanels',
        payload: {
          panels: cloneValue(panels)
        }
      });
    }

    function commitLayoutChange() {
      layoutHistory.push(captureLayoutSnapshot());
    }

    function applyLayoutSnapshot(snapshot) {
      var nextPanels = cloneValue(snapshot.panels || []);
      panels.splice(0, panels.length);
      nextPanels.forEach(function (panel) {
        panels.push(panel);
      });

      if (!panels.some(function (panel) { return panel.id === state.activePanelId; })) {
        state.activePanelId = panels.length ? panels[0].id : null;
      }

      setSelectedControlIds(getSelectedControlIds().filter(function (controlId) {
        return getAllControls().some(function (control) {
          return control.id === controlId;
        });
      }));

      syncLayoutSnapshot();
      persistState();
      render();
    }

    function undoLayoutChange() {
      var snapshot = layoutHistory.undo();
      if (snapshot) {
        applyLayoutSnapshot(snapshot);
      }
    }

    function redoLayoutChange() {
      var snapshot = layoutHistory.redo();
      if (snapshot) {
        applyLayoutSnapshot(snapshot);
      }
    }

    function createRequestId(action) {
      return action + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    }

    function ensureInstrumentRegistered(instrumentId) {
      if (typeof instrumentId !== 'string' || instrumentId.length === 0) {
        return;
      }
      if (state.instrumentOrder.indexOf(instrumentId) < 0) {
        state.instrumentOrder.push(instrumentId);
      }
      if (!state.instrumentStatuses[instrumentId]) {
        state.instrumentStatuses[instrumentId] = {
          status: 'disconnected',
          details: null
        };
      }
    }

    function getBindingKey(control) {
      return control.binding || control.id;
    }

    function applyBoundValue(binding, value) {
      var matched = false;

      getAllControls().forEach(function (control) {
        if (control.binding === binding) {
          state.values[control.binding] = value;
          matched = true;
        }
      });

      if (!matched) {
        getAllControls().forEach(function (control) {
          if (!control.binding && control.id === binding) {
            state.values[control.id] = value;
          }
        });
      }
    }

    function applyInstrumentStatus(message) {
      var payload = message && message.payload ? message.payload : {};
      if (typeof payload.instrumentId !== 'string' || payload.instrumentId.length === 0) {
        return;
      }

      ensureInstrumentRegistered(payload.instrumentId);
      state.instrumentStatuses[payload.instrumentId] = {
        status:
          payload.status === 'connected' || payload.status === 'disconnected' || payload.status === 'error'
            ? payload.status
            : 'disconnected',
        details: typeof payload.details === 'string' ? payload.details : null
      };

      persistState();
      render();
    }

    function getActionKey(control) {
      return typeof control.action === 'string' && control.action.length > 0
        ? control.action
        : null;
    }

    function getMessageType(control) {
      var action = getActionKey(control);
      if (action === 'session:start' || action === 'session:stop') {
        return action;
      }
      return 'ui:click';
    }

    function canDispatchControl(control) {
      var action = getActionKey(control);
      if (!action) {
        return false;
      }

       if (!state.workspaceReady) {
        return false;
      }

      if (action === 'session:start') {
        return !state.sessionId;
      }

      if (action === 'session:stop') {
        return Boolean(state.sessionId);
      }

      return Boolean(state.sessionId);
    }

    function toCssValue(value) {
      return typeof value === 'number' ? value + 'px' : value;
    }

    function toNumber(value) {
      if (typeof value === 'number') {
        return value;
      }
      var parsed = parseFloat(value);
      return Number.isFinite(parsed) ? parsed : 0;
    }

    var MIN_WIDTH = 50;
    var MIN_HEIGHT = 30;
    var GRID_SIZE = 10;
    var GUIDE_TOLERANCE = 5;

    function getMaxZIndex() {
      return getAllControls().reduce(function (max, control) {
        var zIndex = control.layout ? control.layout.zIndex : undefined;
        var numericZ = typeof zIndex === 'number' ? zIndex : 0;
        return Math.max(max, numericZ);
      }, 0);
    }

    function generateControlId() {
      var timestamp = Date.now();
      var randomSegment = ('0000' + Math.floor(Math.random() * 10000)).slice(-4);
      return 'control_' + timestamp + '_' + randomSegment;
    }

    function clamp(value, min, max) {
      if (value < min) {
        return min;
      }
      if (value > max) {
        return max;
      }
      return value;
    }

    function snapToGrid(value) {
      return Math.round(value / GRID_SIZE) * GRID_SIZE;
    }

    function clearAlignmentGuides() {
      if (pointerState) {
        pointerState.guides = null;
      }
    }

    function findAlignmentGuides(controlId, candidateLayout) {
      var controls = getActivePanelControls().filter(function (control) {
        return control.id !== controlId && control.layout;
      });
      var candidateVerticalEdges = [
        toNumber(candidateLayout.x),
        toNumber(candidateLayout.x) + toNumber(candidateLayout.width)
      ];
      var candidateHorizontalEdges = [
        toNumber(candidateLayout.y),
        toNumber(candidateLayout.y) + toNumber(candidateLayout.height)
      ];
      var guides = {
        vertical: null,
        horizontal: null
      };

      controls.some(function (control) {
        var layout = control.layout || {};
        var controlVerticalEdges = [
          toNumber(layout.x),
          toNumber(layout.x) + toNumber(layout.width)
        ];
        var controlHorizontalEdges = [
          toNumber(layout.y),
          toNumber(layout.y) + toNumber(layout.height)
        ];

        candidateVerticalEdges.some(function (edge) {
          return controlVerticalEdges.some(function (otherEdge) {
            if (Math.abs(edge - otherEdge) <= GUIDE_TOLERANCE) {
              guides.vertical = otherEdge;
              return true;
            }
            return false;
          });
        });

        candidateHorizontalEdges.some(function (edge) {
          return controlHorizontalEdges.some(function (otherEdge) {
            if (Math.abs(edge - otherEdge) <= GUIDE_TOLERANCE) {
              guides.horizontal = otherEdge;
              return true;
            }
            return false;
          });
        });

        return guides.vertical !== null && guides.horizontal !== null;
      });

      return guides;
    }

    function getLayoutStyle(control) {
      if (!control.layout) {
        return '';
      }

      return (
        'left:' + toCssValue(control.layout.x) + ';' +
        'top:' + toCssValue(control.layout.y) + ';' +
        'width:' + toCssValue(control.layout.width) + ';' +
        'height:' + toCssValue(control.layout.height) + ';' +
        'z-index:' +
        (typeof control.layout.zIndex === 'number' ? control.layout.zIndex : 0) +
        ';'
      );
    }

    function hasAbsoluteLayout() {
      return getActivePanelControls().some(function (control) {
        return Boolean(control.layout);
      });
    }

    function getLayoutBounds() {
      var maxY = 0;
      getActivePanelControls().forEach(function (control) {
        if (!control.layout) {
          return;
        }

        var y = typeof control.layout.y === 'number' ? control.layout.y : 0;
        var height = typeof control.layout.height === 'number' ? control.layout.height : 80;
        maxY = Math.max(maxY, y + height);
      });
      return Math.max(maxY + 32, 220);
    }

    function getControlsContainer() {
      return document.querySelector('.controls-container');
    }

    function getSelectedControlIds() {
      return Array.isArray(state.selectedControlIds) ? state.selectedControlIds : [];
    }

    function isControlSelected(controlId) {
      return getSelectedControlIds().indexOf(controlId) >= 0;
    }

    function setSelectedControlIds(controlIds) {
      state.selectedControlIds = controlIds.slice();
    }

    function nudgeSelectedControls(stepX, stepY) {
      if (state.mode !== 'edit') {
        return;
      }

      var selectedControlIds = getSelectedControlIds();
      if (selectedControlIds.length === 0) {
        return;
      }

      var container = getControlsContainer();
      if (!container) {
        return;
      }

      var rect = container.getBoundingClientRect();
      var selectedControls = selectedControlIds.map(function (controlId) {
        return getAllControls().find(function (item) {
          return item.id === controlId;
        });
      }).filter(function (control) {
        return Boolean(control && control.layout);
      });

      if (selectedControls.length === 0) {
        return;
      }

      var bounds = {
        minLeft: Math.min.apply(null, selectedControls.map(function (control) {
          return toNumber(control.layout.x);
        })),
        minTop: Math.min.apply(null, selectedControls.map(function (control) {
          return toNumber(control.layout.y);
        })),
        maxRight: Math.max.apply(null, selectedControls.map(function (control) {
          return toNumber(control.layout.x) + toNumber(control.layout.width);
        })),
        maxBottom: Math.max.apply(null, selectedControls.map(function (control) {
          return toNumber(control.layout.y) + toNumber(control.layout.height);
        }))
      };

      var clampedStepX = clamp(stepX, -bounds.minLeft, rect.width - bounds.maxRight);
      var clampedStepY = clamp(stepY, -bounds.minTop, rect.height - bounds.maxBottom);
      if (clampedStepX === 0 && clampedStepY === 0) {
        return;
      }

      selectedControls.forEach(function (control) {
        control.layout = {
          ...(control.layout || {}),
          x: toNumber(control.layout.x) + clampedStepX,
          y: toNumber(control.layout.y) + clampedStepY,
          width: toNumber(control.layout.width),
          height: toNumber(control.layout.height),
          zIndex: control.layout.zIndex || 0
        };
        persistLayout(control.id);
      });

      commitLayoutChange();
      persistState();
      render();
    }

    function removeSelectedControls() {
      if (state.mode !== 'edit') {
        return;
      }

      var selectedControlIds = getSelectedControlIds();
      if (selectedControlIds.length === 0) {
        return;
      }

      panels.forEach(function (panel) {
        panel.controls = (panel.controls || []).filter(function (control) {
          return selectedControlIds.indexOf(control.id) < 0;
        });
      });
      setSelectedControlIds([]);
      commitLayoutChange();
      syncLayoutSnapshot();
      persistState();
      render();
    }

    function persistLayout(controlId) {
      var control = getAllControls().find(function (item) {
        return item.id === controlId;
      });
      if (!control || !control.layout) {
        return;
      }

      var layout = control.layout;
      vscode.postMessage({
        type: 'schema:updateLayout',
        payload: {
          controlId: control.id,
          layout: {
            x: toNumber(layout.x),
            y: toNumber(layout.y),
            width: toNumber(layout.width),
            height: toNumber(layout.height),
            zIndex: typeof layout.zIndex === 'number' ? layout.zIndex : 0
          }
        }
      });
    }

    function createControl() {
      var activePanel = getActivePanel();
      var targetPanel = activePanel || panels[0];
      if (!targetPanel) {
        return;
      }

      var newControl = {
        id: generateControlId(),
        type: 'display',
        label: 'New Display',
        layout: {
          x: 20,
          y: 20,
          width: 120,
          height: 40,
          zIndex: getMaxZIndex() + 1
        },
        props: {
          placeholder: 'Bind value'
        }
      };

      targetPanel.controls.push(newControl);

      if (panels[0] === targetPanel) {
        state.activePanelId = targetPanel.id;
      }

      commitLayoutChange();
      persistState();
      render();
      syncLayoutSnapshot();
    }

    var pointerState = null;

    function startPointerInteraction(controlId, event, interactionType) {
      if (state.mode !== 'edit') {
        return;
      }

      var control = getAllControls().find(function (item) {
        return item.id === controlId;
      });

      if (!control) {
        return;
      }

      var selectedControlIds = getSelectedControlIds();
      var nextSelectedControlIds = selectedControlIds.slice();
      if (event.shiftKey) {
        if (nextSelectedControlIds.indexOf(controlId) < 0) {
          nextSelectedControlIds.push(controlId);
        }
      } else if (!(interactionType === 'move' && selectedControlIds.length > 1 && selectedControlIds.indexOf(controlId) >= 0)) {
        nextSelectedControlIds = [controlId];
      }

      if (nextSelectedControlIds.indexOf(controlId) < 0) {
        nextSelectedControlIds = [controlId];
      }

      setSelectedControlIds(nextSelectedControlIds);
      bringControlToFront(controlId);

      var layout = control.layout || { x: 0, y: 0, width: 120, height: 40, zIndex: 0 };
      var draggedControlIds = interactionType === 'move'
        ? nextSelectedControlIds.slice()
        : [controlId];
      var selectedLayouts = {};
      draggedControlIds.forEach(function (selectedControlId) {
        var selectedControl = getAllControls().find(function (item) {
          return item.id === selectedControlId;
        });
        if (!selectedControl || !selectedControl.layout) {
          return;
        }
        selectedLayouts[selectedControlId] = {
          x: toNumber(selectedControl.layout.x),
          y: toNumber(selectedControl.layout.y),
          width: Math.max(MIN_WIDTH, toNumber(selectedControl.layout.width)),
          height: Math.max(MIN_HEIGHT, toNumber(selectedControl.layout.height))
        };
      });

      pointerState = {
        controlId: controlId,
        draggedControlIds: draggedControlIds,
        type: interactionType,
        startX: event.clientX,
        startY: event.clientY,
        startLeft: toNumber(layout.x),
        startTop: toNumber(layout.y),
        startWidth: Math.max(MIN_WIDTH, toNumber(layout.width)),
        startHeight: Math.max(MIN_HEIGHT, toNumber(layout.height)),
        selectedLayouts: selectedLayouts,
        didMutate: false,
        guides: null
      };
      persistState();
      render();
    }

    function handlePointerMove(event) {
      if (!pointerState || state.mode !== 'edit') {
        return;
      }

      event.preventDefault();

      var container = getControlsContainer();
      if (!container) {
        return;
      }

      var rect = container.getBoundingClientRect();
      var control = getAllControls().find(function (item) {
        return item.id === pointerState.controlId;
      });

      if (!control || !control.layout) {
        return;
      }

      var deltaX = event.clientX - pointerState.startX;
      var deltaY = event.clientY - pointerState.startY;
      var newX = pointerState.startLeft;
      var newY = pointerState.startTop;
      var newWidth = pointerState.startWidth;
      var newHeight = pointerState.startHeight;

      if (pointerState.type === 'move') {
        var selectedLayouts = Object.values(pointerState.selectedLayouts);
        var minLeft = pointerState.startLeft;
        var minTop = pointerState.startTop;
        var maxRight = pointerState.startLeft + pointerState.startWidth;
        var maxBottom = pointerState.startTop + pointerState.startHeight;

        if (selectedLayouts.length > 0) {
          minLeft = Math.min.apply(null, selectedLayouts.map(function (layout) { return layout.x; }));
          minTop = Math.min.apply(null, selectedLayouts.map(function (layout) { return layout.y; }));
          maxRight = Math.max.apply(null, selectedLayouts.map(function (layout) {
            return layout.x + layout.width;
          }));
          maxBottom = Math.max.apply(null, selectedLayouts.map(function (layout) {
            return layout.y + layout.height;
          }));
        }

        var clampedDeltaX = clamp(deltaX, -minLeft, rect.width - maxRight);
        var clampedDeltaY = clamp(deltaY, -minTop, rect.height - maxBottom);
        newX = pointerState.startLeft + clampedDeltaX;
        newY = pointerState.startTop + clampedDeltaY;
        if (state.snapEnabled) {
          newX = clamp(snapToGrid(newX), 0, Math.max(0, rect.width - pointerState.startWidth));
          newY = clamp(snapToGrid(newY), 0, Math.max(0, rect.height - pointerState.startHeight));
        }
        clampedDeltaX = newX - pointerState.startLeft;
        clampedDeltaY = newY - pointerState.startTop;
        if (clampedDeltaX !== 0 || clampedDeltaY !== 0) {
          pointerState.didMutate = true;
        }
        pointerState.guides = findAlignmentGuides(pointerState.controlId, {
          x: newX,
          y: newY,
          width: pointerState.startWidth,
          height: pointerState.startHeight
        });

        pointerState.draggedControlIds.forEach(function (selectedControlId) {
          var selectedControl = getAllControls().find(function (item) {
            return item.id === selectedControlId;
          });
          var selectedLayout = pointerState.selectedLayouts[selectedControlId];
          if (!selectedControl || !selectedControl.layout || !selectedLayout) {
            return;
          }

          selectedControl.layout = {
            ...(selectedControl.layout || {}),
            x: selectedLayout.x + clampedDeltaX,
            y: selectedLayout.y + clampedDeltaY,
            width: selectedLayout.width,
            height: selectedLayout.height,
            zIndex: selectedControl.layout.zIndex || 0
          };
          persistLayout(selectedControl.id);
        });
      } else {
        var availableWidth = Math.max(MIN_WIDTH, rect.width - pointerState.startLeft);
        var availableHeight = Math.max(MIN_HEIGHT, rect.height - pointerState.startTop);
        newWidth = clamp(pointerState.startWidth + deltaX, MIN_WIDTH, availableWidth);
        newHeight = clamp(pointerState.startHeight + deltaY, MIN_HEIGHT, availableHeight);
        if (newWidth !== pointerState.startWidth || newHeight !== pointerState.startHeight) {
          pointerState.didMutate = true;
        }
        clearAlignmentGuides();
        control.layout = {
          ...(control.layout || {}),
          x: newX,
          y: newY,
          width: newWidth,
          height: newHeight,
          zIndex: control.layout.zIndex || 0
        };
        persistLayout(control.id);
      }

      render();
    }

    function handlePointerUp() {
      if (pointerState && pointerState.didMutate) {
        commitLayoutChange();
      }
      clearAlignmentGuides();
      pointerState = null;
      render();
    }

    function getRequestEntriesForControl(controlId) {
      return Object.entries(state.requests)
        .filter(function (entry) {
          return entry[1].controlId === controlId;
        })
        .sort(function (a, b) {
          return b[1].updatedAt - a[1].updatedAt;
        });
    }

    function getControlRequestState(controlId) {
      var entries = getRequestEntriesForControl(controlId);
      return entries.length > 0 ? entries[0][1] : null;
    }

    function getControlShellClass(controlId) {
      var requestState = getControlRequestState(controlId);
      var classes = ['control-shell'];

      if (hasAbsoluteLayout()) {
        classes.push('absolute');
      }
      if (state.mode === "edit") {
        classes.push('edit-mode');
      }
      if (isControlSelected(controlId)) {
        classes.push('selected');
      }
      if (requestState && (requestState.status === 'pending' || requestState.status === 'acknowledged')) {
        classes.push('pending');
      }
      if (requestState && requestState.status === 'failed') {
        classes.push('failed');
      }

      return classes.join(' ');
    }

    function formatDisplayValue(control, value) {
      if (typeof value === 'number') {
        return value.toFixed(control.props?.precision || 2);
      }
      if (typeof value === 'boolean') {
        return value ? 'On' : 'Off';
      }
      if (value === null || typeof value === 'undefined' || value === '') {
        return control.props?.placeholder || '--';
      }
      return String(value);
    }

    function registerPendingRequest(control, requestId, value) {
      state.requests[requestId] = {
        controlId: control.id,
        action: getActionKey(control),
        status: 'pending',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        value: value
      };
      persistState();
    }

    function emitRequest(control, value) {
      var action = getActionKey(control);
      if (!action) {
        console.warn('Control is missing action and cannot dispatch ui:click', {
          controlId: control.id
        });
        return;
      }

      if (!canDispatchControl(control)) {
        console.warn('Blocked control dispatch without active session', {
          controlId: control.id,
          action: action
        });
        return;
      }

      var requestId = createRequestId(action);
      registerPendingRequest(control, requestId, value);
      if (action === 'session:start') {
        state.runStatus = state.sessionId ? 'Restarting...' : 'Running...';
        persistState();
      } else if (action === 'session:stop') {
        state.runStatus = 'Stopped';
        persistState();
      }
      render();

      var payload = {
        action: action,
        value: value
      };

      if (state.activePanelId) {
        payload.panelId = state.activePanelId;
      }

      vscode.postMessage({
        type: getMessageType(control),
        sessionId: state.sessionId,
        requestId: requestId,
        payload: payload
      });
    }

    function bringControlToFront(controlId) {
      var control = getAllControls().find(function (item) {
        return item.id === controlId;
      });
      if (!control) {
        return;
      }
      var layout = control.layout || {};
      var nextZ = getMaxZIndex() + 1;
      control.layout = {
        ...layout,
        zIndex: nextZ
      };
      persistLayout(controlId);
    }

    function selectControl(controlId, additive) {
      var nextSelectedControlIds = additive ? getSelectedControlIds().slice() : [];
      if (nextSelectedControlIds.indexOf(controlId) < 0) {
        nextSelectedControlIds.push(controlId);
      }
      bringControlToFront(controlId);
      setSelectedControlIds(nextSelectedControlIds);
      persistState();
      render();
    }

    function scheduleRequestCleanup(requestId) {
      setTimeout(function () {
        if (!state.requests[requestId]) {
          return;
        }
        if (state.requests[requestId].status === 'completed') {
          delete state.requests[requestId];
          persistState();
          render();
        }
      }, 1200);
    }

    function attachPressHandler(element, handler) {
      element.addEventListener('pointerdown', function (event) {
        event.preventDefault();
        handler();
      });

      element.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') {
          return;
        }
        event.preventDefault();
        handler();
      });
    }

    function renderButton(control) {
      var requestState = getControlRequestState(control.id);
      var label = control.label;
      var disabled = !canDispatchControl(control);

      if (requestState && (requestState.status === 'pending' || requestState.status === 'acknowledged')) {
        label = control.label + '...';
      }

      return '<button id="' + control.id + '" class="button-control' +
        (requestState && requestState.status !== 'completed' ? ' pending' : '') +
        '" type="button"' + (disabled ? ' disabled' : '') + '>' + label + '</button>';
    }

    function renderDisplay(control) {
      var value = state.values[getBindingKey(control)];
      var displayValue = formatDisplayValue(control, value);
      var unit = control.props?.unit || '';

      return (
        '<span class="control-label">' + control.label + '</span>' +
        '<div class="display-control">' +
          '<output class="display-value">' + displayValue + '</output>' +
          (unit ? '<span class="display-unit">' + unit + '</span>' : '') +
        '</div>'
      );
    }

    function renderToggle(control) {
      var isActive = Boolean(state.values[getBindingKey(control)]);
      var disabled = !canDispatchControl(control);
      return (
        '<div class="toggle-control">' +
          '<span class="control-label">' + control.label + '</span>' +
          '<button id="' + control.id + '" class="toggle-switch' + (isActive ? ' active' : '') + '" type="button"' + (disabled ? ' disabled' : '') + '>' +
            '<span class="toggle-indicator"></span>' +
          '</button>' +
        '</div>'
      );
    }

    function renderDropdown(control) {
      var options = control.props?.options || [];
      var currentValue = state.values[getBindingKey(control)];
      var disabled = !canDispatchControl(control);
      var optionsHtml = options.map(function (option) {
        var selected = option.value === currentValue ? ' selected' : '';
        return '<option value="' + option.value + '"' + selected + '>' + option.label + '</option>';
      }).join('');

      return (
        '<label class="control-label" for="' + control.id + '">' + control.label + '</label>' +
        '<select id="' + control.id + '" class="dropdown-control"' + (disabled ? ' disabled' : '') + '>' +
          optionsHtml +
        '</select>'
      );
    }

    function renderRequestState(controlId) {
      var requestState = getControlRequestState(controlId);
      if (!requestState) {
        return '';
      }

      var label = requestState.status;
      if (requestState.error) {
        label += ': ' + requestState.error;
      }

      return '<div class="request-state">Request ' + label + '</div>';
    }

    function renderAlignmentGuides() {
      if (!pointerState || pointerState.type !== 'move' || !pointerState.guides) {
        return '';
      }

      var guidesHtml = '';
      if (typeof pointerState.guides.vertical === 'number') {
        guidesHtml += '<div class="alignment-guide vertical" style="left:' + toCssValue(pointerState.guides.vertical) + ';"></div>';
      }
      if (typeof pointerState.guides.horizontal === 'number') {
        guidesHtml += '<div class="alignment-guide horizontal" style="top:' + toCssValue(pointerState.guides.horizontal) + ';"></div>';
      }
      return guidesHtml;
    }

    function renderInstrumentStatuses() {
      if (!Array.isArray(state.instrumentOrder) || state.instrumentOrder.length === 0) {
        return '';
      }

      var items = state.instrumentOrder.map(function (instrumentId) {
        var instrumentState = state.instrumentStatuses[instrumentId] || {
          status: 'disconnected',
          details: null
        };
        var title = instrumentState.details
          ? ' title="' + String(instrumentState.details).replace(/"/g, '&quot;') + '"'
          : '';
        return (
          '<div class="instrument-status ' + instrumentState.status + '"' + title + '>' +
            '<span class="instrument-status-dot"></span>' +
            '<span>' + instrumentId + '</span>' +
            '<span class="instrument-status-label">' + instrumentState.status + '</span>' +
          '</div>'
        );
      }).join('');

      return '<div class="instrument-status-list">' + items + '</div>';
    }

    function renderControl(control) {
      var content = '';
      switch (control.type) {
        case 'button':
          content = renderButton(control);
          break;
        case 'display':
          content = renderDisplay(control);
          break;
        case 'toggle':
          content = renderToggle(control);
          break;
        case 'dropdown':
          content = renderDropdown(control);
          break;
        default:
          content = '<div>Unknown control type</div>';
      }

      var resizer = state.mode === 'edit' ? '<div class="control-resizer"></div>' : '';
      return (
        '<div class="' + getControlShellClass(control.id) + '" data-control-id="' + control.id + '" style="' + getLayoutStyle(control) + '">' +
          content +
          renderRequestState(control.id) +
          resizer +
        '</div>'
      );
    }

    function renderInspector() {
    if (state.mode !== "edit" || getSelectedControlIds().length === 0) {
        return '';
      }

      var selectedControl = getAllControls().find(function (control) {
        return control.id === getSelectedControlIds()[0];
      });

      if (!selectedControl) {
        return '';
      }

      return (
        '<section class="panel edit-inspector">' +
          '<strong>Edit Mode</strong>' +
          '<pre>' + JSON.stringify({
            selectedControlIds: getSelectedControlIds(),
            id: selectedControl.id,
            action: selectedControl.action || null,
            binding: selectedControl.binding || null,
            layout: selectedControl.layout || null
          }, null, 2) + '</pre>' +
        '</section>'
      );
    }

    function renderPanelSwitcher() {
      if (panels.length <= 1) {
        return '';
      }

      var buttons = panels.map(function (panel) {
        var activeClass = panel.id === state.activePanelId ? ' active' : '';
        var label = panel.title && panel.title.length > 0 ? panel.title : panel.id;
        return '<button data-panel-id="' + panel.id + '" class="toolbar-button panel-tab' + activeClass + '" type="button">' + label + '</button>';
      }).join('');

      return '<div class="panel-switcher">' + buttons + '</div>';
    }

    function renderWorkspaceBanner() {
      if (state.workspaceReady) {
        return '';
      }

      return (
        '<div class="workspace-banner">' +
          '<div class="workspace-banner-copy">' +
            '<span class="workspace-banner-title">Workspace required</span>' +
            '<span class="workspace-banner-text">Create a default CVI workspace to enable Run, script editing, and persistence.</span>' +
          '</div>' +
          '<button id="create-workspace" class="toolbar-button" type="button">Create Workspace</button>' +
        '</div>'
      );
    }

    function attachPanelSwitcherListeners() {
      document.querySelectorAll('[data-panel-id]').forEach(function (button) {
        button.addEventListener('click', function () {
          var panelId = button.getAttribute('data-panel-id');
          if (panelId) {
            setActivePanel(panelId);
          }
        });
      });
    }

    function render() {
      var activeControls = getActivePanelControls();
      var controlsHtml = activeControls.map(renderControl).join('');
      var containerClass = hasAbsoluteLayout() ? 'controls-container absolute-layout' : 'controls-container';
      var containerStyle = hasAbsoluteLayout() ? 'style="min-height:' + getLayoutBounds() + 'px"' : '';
      var activeRequests = Object.values(state.requests).filter(function (request) {
        return request.status === 'pending' || request.status === 'acknowledged';
      }).length;
      var activePanel = getActivePanel();
      var activePanelLabel = activePanel && activePanel.title ? activePanel.title : (activePanel ? activePanel.id : '');

      app.innerHTML =
        '<main class="dashboard">' +
          '<section class="panel">' +
            '<div class="header">' +
              '<h1 class="title">' + (schema.title || 'Dashboard') + '</h1>' +
              '<span class="session">Session: ' + (state.sessionId || 'Not connected') + '</span>' +
              (activePanelLabel ? '<span class="session">Panel: ' + activePanelLabel + '</span>' : '') +
            '</div>' +
            renderWorkspaceBanner() +
            renderInstrumentStatuses() +
            '<div class="toolbar">' +
              renderPanelSwitcher() +
              '<button id="open-script-editor" class="toolbar-button" type="button"' + (state.workspaceReady ? '' : ' disabled') + '>Open Script</button>' +
              '<button id="toggle-edit-mode" class="toolbar-button' + (state.mode === 'edit' ? ' active' : '') + '" type="button">' +
                (state.mode === 'edit' ? 'Exit Edit Mode' : 'Edit Mode') +
              '</button>' +
              (state.mode === 'edit'
                ? '<button id="toggle-snap" class="toolbar-button' + (state.snapEnabled ? ' active' : '') + '" type="button">Snap ' + (state.snapEnabled ? 'ON' : 'OFF') + '</button>' +
                  '<button id="add-control" class="toolbar-button" type="button">Add Control</button>'
                : '') +
              '<span class="request-summary">Status: ' + state.runStatus + '</span>' +
              '<span class="request-summary">Active requests: ' + activeRequests + '</span>' +
            '</div>' +
            '<div class="' + containerClass + '" ' + containerStyle + '>' + controlsHtml + renderAlignmentGuides() + '</div>' +
          '</section>' +
          renderInspector() +
        '</main>';

      document.getElementById('toggle-edit-mode')?.addEventListener('click', function () {
        const nextMode = state.mode === 'edit' ? 'view' : 'edit';
        state.mode = nextMode;
        if (nextMode !== 'edit') {
          setSelectedControlIds([]);
        }
        persistState();
        render();
      });

      document.getElementById('open-script-editor')?.addEventListener('click', function () {
        vscode.postMessage({
          type: 'script:open'
        });
      });

      document.getElementById('create-workspace')?.addEventListener('click', function () {
        vscode.postMessage({
          type: 'workspace:create'
        });
      });

      const addButton = document.getElementById('add-control');
      if (addButton) {
        addButton.addEventListener('click', function () {
          createControl();
        });
      }

      const snapButton = document.getElementById('toggle-snap');
      if (snapButton) {
        snapButton.addEventListener('click', function () {
          state.snapEnabled = !state.snapEnabled;
          persistState();
          render();
        });
      }

      attachPanelSwitcherListeners();

      activeControls.forEach(function (control) {
        var shell = document.querySelector('[data-control-id="' + control.id + '"]');
        var element = document.getElementById(control.id);

        if (shell) {
          shell.addEventListener('pointerdown', function (event) {
            if (state.mode !== 'edit') {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            var isResizer =
              event.target instanceof Element &&
              event.target.closest('.control-resizer');
            startPointerInteraction(control.id, event, isResizer ? 'resize' : 'move');
          });
          shell.addEventListener('click', function (event) {
            if (state.mode !== 'edit') {
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            selectControl(control.id, event.shiftKey);
          });
        }

        if (!element || state.mode === 'edit') {
          return;
        }

        switch (control.type) {
          case 'button':
            attachPressHandler(element, function () {
              emitRequest(control);
            });
            break;
          case 'toggle':
            attachPressHandler(element, function () {
              if (!canDispatchControl(control)) {
                return;
              }
              var nextValue = !Boolean(state.values[getBindingKey(control)]);
              state.values[getBindingKey(control)] = nextValue;
              persistState();
              emitRequest(control, nextValue);
            });
            break;
          case 'dropdown':
            element.addEventListener('change', function (event) {
              if (!canDispatchControl(control)) {
                return;
              }
              var nextValue = event.target.value;
              state.values[getBindingKey(control)] = nextValue;
              persistState();
              emitRequest(control, nextValue);
            });
            break;
        }
      });
    }

    function applySystemAck(message) {
      var acknowledgedType = message && message.payload ? message.payload.acknowledgedType : null;

      if (acknowledgedType === 'session:start' && typeof message.sessionId === 'string' && message.sessionId.length > 0) {
        state.sessionId = message.sessionId;
        state.runStatus = 'Running...';
      } else if (acknowledgedType === 'session:stop') {
        state.sessionId = null;
        state.runStatus = 'Stopped';
        state.instrumentOrder.forEach(function (instrumentId) {
          ensureInstrumentRegistered(instrumentId);
          state.instrumentStatuses[instrumentId] = {
            status: 'disconnected',
            details: null
          };
        });
      }

      if (message.requestId && state.requests[message.requestId]) {
        state.requests[message.requestId].status = 'acknowledged';
        state.requests[message.requestId].updatedAt = Date.now();
      }

      persistState();
      render();
    }

    function applyDataUpdate(message) {
      var payload = message && message.payload ? message.payload : {};
      if (typeof payload.binding === 'string') {
        applyBoundValue(payload.binding, payload.value);
      }

      if (message.requestId && state.requests[message.requestId]) {
        var action = state.requests[message.requestId].action;
        if (action !== 'session:start' && action !== 'session:stop') {
          state.requests[message.requestId].status = 'completed';
          state.requests[message.requestId].updatedAt = Date.now();
          scheduleRequestCleanup(message.requestId);
        }
      }

      persistState();
      render();
    }

    function applyRequestFailure(message) {
      if (!message.requestId || !state.requests[message.requestId]) {
        return;
      }

      state.requests[message.requestId].status = 'failed';
      state.requests[message.requestId].updatedAt = Date.now();
      state.requests[message.requestId].error = message.payload?.message || message.payload?.reason || 'failed';
      if (state.requests[message.requestId].action === 'session:start') {
        state.runStatus = 'Stopped';
      }
      persistState();
      render();
    }

    function applySessionStart(message) {
      if (message && typeof message.sessionId === 'string' && message.sessionId.length > 0) {
        if (state.sessionId && state.sessionId !== message.sessionId) {
          state.runStatus = 'Restarting...';
        } else if (!state.sessionId) {
          state.runStatus = 'Running...';
        }
        state.sessionId = message.sessionId;
        var payload = message.payload || {};
        var instruments = Array.isArray(payload.instruments) ? payload.instruments : [];
        state.instrumentOrder = [];
        state.instrumentStatuses = {};
        instruments.forEach(function (instrument) {
          if (!instrument || typeof instrument.id !== 'string') {
            return;
          }
          ensureInstrumentRegistered(instrument.id);
        });
        persistState();
        render();
      }
    }

    function applySessionStop() {
      state.sessionId = null;
      state.runStatus = 'Stopped';
      persistState();
      render();
    }

    function applyRunStatus(message) {
      if (message && typeof message.status === 'string' && message.status.length > 0) {
        state.runStatus = message.status;
      }
      persistState();
      render();
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    document.addEventListener('keydown', function(event) {
      if (state.mode !== 'edit') {
        return;
      }

      var modifier = event.ctrlKey || event.metaKey;
      if (modifier && (event.key === 'z' || event.key === 'Z')) {
        event.preventDefault();
        undoLayoutChange();
        return;
      }
      if (modifier && (event.key === 'y' || event.key === 'Y')) {
        event.preventDefault();
        redoLayoutChange();
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        removeSelectedControls();
        return;
      }

      var step = event.shiftKey ? 10 : 1;
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          nudgeSelectedControls(-step, 0);
          return;
        case 'ArrowRight':
          event.preventDefault();
          nudgeSelectedControls(step, 0);
          return;
        case 'ArrowUp':
          event.preventDefault();
          nudgeSelectedControls(0, -step);
          return;
        case 'ArrowDown':
          event.preventDefault();
          nudgeSelectedControls(0, step);
          return;
      }
    });
    document.addEventListener('click', function(event) {
      if (state.mode !== 'edit') {
        return;
      }
      var target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      if (target.closest('.control-shell')) {
        return;
      }
      if (getSelectedControlIds().length === 0) {
        return;
      }

      setSelectedControlIds([]);
      persistState();
      render();
    });

    window.addEventListener('message', function(event) {
      var message = event.data || {};

      if (message.type === 'system:ack') {
        applySystemAck(message);
        return;
      }

      if (message.type === 'data:update') {
        applyDataUpdate(message);
        return;
      }

      if (message.type === 'instrument:status') {
        applyInstrumentStatus(message);
        return;
      }

      if (message.type === 'session:start') {
        applySessionStart(message);
        return;
      }

      if (message.type === 'session:stop') {
        applySessionStop();
        return;
      }

      if (message.type === 'run:status') {
        applyRunStatus(message);
        return;
      }

      if (message.type === 'request:failure') {
        applyRequestFailure(message);
      }
    });

    render();
  `;
}

export function getWebviewHtml(
  webview: vscode.Webview,
  nonce: string,
  schema: PageSchema,
  options: { workspaceAvailable: boolean }
): string {
  return `<!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta
        http-equiv="Content-Security-Policy"
        content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';"
      />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${schema.title || "CVI Dashboard"}</title>
      <style nonce="${nonce}">${getStyles()}</style>
    </head>
    <body>
      <div id="app"></div>
      <script nonce="${nonce}">${getScript(schema, options.workspaceAvailable)}</script>
    </body>
  </html>`;
}
