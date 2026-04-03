"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUndoRedoManagerScript = getUndoRedoManagerScript;
function getUndoRedoManagerScript(maxHistorySize = 20) {
    return `
    function createUndoRedoManager(initialSnapshot) {
      var manager = {
        history: [],
        pointer: -1
      };

      function cloneSnapshot(snapshot) {
        return JSON.parse(JSON.stringify(snapshot));
      }

      function seed(snapshot) {
        manager.history = [cloneSnapshot(snapshot)];
        manager.pointer = 0;
      }

      function push(snapshot) {
        var nextSnapshot = cloneSnapshot(snapshot);

        if (manager.pointer < manager.history.length - 1) {
          manager.history = manager.history.slice(0, manager.pointer + 1);
        }

        manager.history.push(nextSnapshot);
        if (manager.history.length > ${maxHistorySize}) {
          manager.history.shift();
        }
        manager.pointer = manager.history.length - 1;
        return cloneSnapshot(nextSnapshot);
      }

      function undo() {
        if (manager.pointer <= 0) {
          return null;
        }

        manager.pointer -= 1;
        return cloneSnapshot(manager.history[manager.pointer]);
      }

      function redo() {
        if (manager.pointer >= manager.history.length - 1) {
          return null;
        }

        manager.pointer += 1;
        return cloneSnapshot(manager.history[manager.pointer]);
      }

      function getState() {
        return {
          history: manager.history.map(cloneSnapshot),
          pointer: manager.pointer
        };
      }

      seed(initialSnapshot);

      return {
        push: push,
        undo: undo,
        redo: redo,
        getState: getState
      };
    }
  `;
}
