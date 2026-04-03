/**
 * Schema Loader - Load and parse UI schema from JSON
 * 
 * Responsibilities:
 * - Load schema JSON files
 * - Validate schema structure
 * - Watch for schema file changes
 * - Provide type-safe schema access
 * - Notify listeners when schema reloads
 * 
 * NO UI LOGIC HERE - purely schema loading and validation
 */

import * as fs from "fs";
import * as path from "path";
import { validatePageSchema, type Control, type PageSchema } from "@cvi-python/shared";

/**
 * Type for schema change listeners
 */
export type SchemaChangeListener = (newSchema: PageSchema, schemaPath: string) => void;

/**
 * Load schema from JSON file
 * @param schemaPath Absolute path to schema JSON file
 * @returns Parsed and validated PageSchema
 * @throws Error if file not found, invalid JSON, or schema validation fails
 */
export function loadSchemaFromFile(schemaPath: string): PageSchema {
  try {
    // Read file
    const content = fs.readFileSync(schemaPath, "utf-8");
    
    // Parse JSON
    const parsed = JSON.parse(content);
    
    // Validate schema
    const error = validatePageSchema(parsed);
    if (error) {
      throw new Error(`Schema validation failed: ${error}`);
    }
    
    return parsed as PageSchema;
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new Error(`Invalid JSON in schema file: ${err.message}`);
    }
    throw err;
  }
}


function normalizeSchemaPanels(schema: PageSchema): void {
  if (Array.isArray(schema.panels) && schema.panels.length > 0) {
    if (!Array.isArray(schema.controls)) {
      schema.controls = schema.panels[0].controls;
    }
    return;
  }

  if (schema.panel && typeof schema.panel === "object") {
    schema.panels = [
      {
        id: schema.panel.id || "main_panel",
        title: schema.panel.title,
        controls: Array.isArray(schema.panel.controls) ? schema.panel.controls : []
      }
    ];
    schema.controls = schema.panels[0].controls;
    return;
  }

  if (Array.isArray(schema.controls)) {
    schema.panels = [
      {
        id: "main_panel",
        controls: schema.controls
      }
    ];
    return;
  }

  schema.panels = [
    {
      id: "main_panel",
      controls: []
    }
  ];
  schema.controls = schema.panels[0].controls;
}


export function saveSchemaToFile(schema: PageSchema, schemaPath: string): void {
  const validationError = validatePageSchema(schema);
  if (validationError) {
    throw new Error(`Schema validation failed: ${validationError}`);
  }

  normalizeSchemaPanels(schema);
  const dir = path.dirname(schemaPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(schemaPath, JSON.stringify(schema, null, 2), "utf-8");
}


export function loadLayoutSchema(workspacePath: string): {
  schema: PageSchema;
  schemaPath: string;
} {
  const schemaFile = findSchemaFile(workspacePath);

  if (schemaFile) {
    try {
      const schema = loadSchemaFromFile(schemaFile);
      normalizeSchemaPanels(schema);
      return { schema, schemaPath: schemaFile };
    } catch (err) {
      console.error(`Failed to load schema from ${schemaFile}, using default`, err);
    }
  }

  const defaultSchema = loadDefaultSchema();
  normalizeSchemaPanels(defaultSchema);
  const fallbackPath = path.join(workspacePath, "ui-layout.json");

  try {
    saveSchemaToFile(defaultSchema, fallbackPath);
  } catch (err) {
    console.error(`[SchemaLoader] Failed to create default schema at ${fallbackPath}`, err);
  }

  return {
    schema: defaultSchema,
    schemaPath: fallbackPath
  };
}

/**
 * Load default schema
 * Returns a comprehensive demo schema with all control types
 * and event system interactions
 * 
 * Event flow:
 * - read_voltage button → emits ui:click → backend reads voltage → data:update → voltage_display updates
 * - start_stream button → emits ui:click → backend streams measurements → data:update → status updates
 * - voltage_display → receives data:update with dmm.voltage binding
 * - status_indicator → receives data:update with status binding
 */
export function loadDefaultSchema(): PageSchema {
  const mainControls: Control[] = [
    {
      id: "run_session",
      type: "button",
      label: "Run",
      action: "session:start",
      layout: {
        x: 0,
        y: 0,
        width: 120,
        height: 48
      },
      props: {
        variant: "primary",
        icon: "play"
      }
    },
    {
      id: "stop_session",
      type: "button",
      label: "Stop",
      action: "session:stop",
      layout: {
        x: 140,
        y: 0,
        width: 120,
        height: 48
      },
      props: {
        variant: "danger",
        icon: "stop"
      }
    },

    // Action buttons
    {
      id: "read_voltage",
      type: "button",
      label: "Read Voltage",
      action: "read_voltage",
      layout: {
        x: 0,
        y: 72,
        width: 180,
        height: 48
      },
      props: {
        variant: "primary",
        icon: "zap"
      }
    },
    {
      id: "start_stream",
      type: "button",
      label: "Start Stream",
      action: "start_stream",
      layout: {
        x: 200,
        y: 72,
        width: 180,
        height: 48
      },
      props: {
        variant: "success",
        icon: "play"
      }
    },

    // Display controls
    {
      id: "voltage_display",
      type: "display",
      label: "Voltage",
      binding: "dmm.voltage",
      layout: {
        x: 0,
        y: 144,
        width: 220,
        height: 80
      },
      props: {
        unit: "V",
        precision: 3,
        placeholder: "--"
      }
    },
    {
      id: "status_indicator",
      type: "display",
      label: "Status",
      binding: "statusLabel",
      layout: {
        x: 240,
        y: 144,
        width: 220,
        height: 80
      },
      props: {
        placeholder: "idle"
      }
    },

    // Configuration controls
    {
      id: "power_toggle",
      type: "toggle",
      label: "Power",
      binding: "power_enabled",
      action: "toggle_power",
      layout: {
        x: 0,
        y: 248,
        width: 180,
        height: 40
      },
      props: {
        offLabel: "Off",
        onLabel: "On"
      }
    },
    {
      id: "range_select",
      type: "dropdown",
      label: "Measurement Range",
      binding: "measurement_range",
      action: "set_measurement_range",
      layout: {
        x: 200,
        y: 248,
        width: 220,
        height: 40
      },
      props: {
        options: [
          { value: "10V", label: "10V Range" },
          { value: "100V", label: "100V Range" },
          { value: "1000V", label: "1000V Range" }
        ],
        placeholder: "Select range..."
      }
    }
  ];

  return {
    id: "cvi-demo",
    title: "CVI Instrument Dashboard",
    controls: mainControls,
    panels: [
      {
        id: "main_panel",
        title: "Main Panel",
        controls: mainControls
      }
    ]
  };
}

/**
 * Find schema file in workspace
 * Searches in order:
 *   1. ui-layout.json (primary configuration file)
 *   2. .cvi/schema.json (legacy location)
 *   3. schema.json (legacy location)
 *   4. .cvipy/default.json (legacy location)
 * 
 * @param workspacePath Root workspace path
 * @returns Absolute path to schema file, or null if not found
 */
export function findSchemaFile(workspacePath: string): string | null {
  const possiblePaths = [
    path.join(workspacePath, "ui-layout.json"),
    path.join(workspacePath, ".cvi", "schema.json"),
    path.join(workspacePath, "schema.json"),
    path.join(workspacePath, ".cvipy", "default.json")
  ];

  for (const filePath of possiblePaths) {
    try {
      if (fs.existsSync(filePath)) {
        return filePath;
      }
    } catch {
      // Ignore errors, try next path
    }
  }

  return null;
}

/**
 * Load schema with fallback
 * Tries to load from file, falls back to default if not found
 * @param workspacePath Root workspace path
 * @returns Loaded PageSchema
 */
export function loadSchemaWithFallback(workspacePath: string): PageSchema {
  return loadLayoutSchema(workspacePath).schema;
}

/**
 * Schema File Watcher
 * Monitors schema file for changes and notifies listeners
 * Allows UI to reload dynamically when configuration changes
 */
class SchemaFileWatcher {
  private watchers: Map<string, fs.FSWatcher> = new Map();
  private listeners: Set<SchemaChangeListener> = new Set();
  private debounceTimers: Map<string, NodeJS.Timeout> = new Map();
  private currentSchema: PageSchema;
  private currentSchemaPath: string | null;

  constructor(initialSchema: PageSchema, schemaPath: string | null) {
    this.currentSchema = initialSchema;
    this.currentSchemaPath = schemaPath;
  }

  /**
   * Start watching the schema file for changes
   * @param schemaPath Absolute path to schema file to watch
   */
  watch(schemaPath: string): void {
    // Don't watch the same file twice
    if (this.watchers.has(schemaPath)) {
      return;
    }

    try {
      const watcher = fs.watch(schemaPath, (eventType, filename) => {
        // Debounce: only process after 500ms of inactivity
        // (prevents multiple events from rapid file saves)
        if (this.debounceTimers.has(schemaPath)) {
          clearTimeout(this.debounceTimers.get(schemaPath));
        }

        const timer = setTimeout(() => {
          this.handleSchemaFileChange(schemaPath);
          this.debounceTimers.delete(schemaPath);
        }, 500);

        this.debounceTimers.set(schemaPath, timer);
      });

      this.watchers.set(schemaPath, watcher);
      console.debug(`[SchemaWatcher] Watching ${schemaPath}`);
    } catch (err) {
      console.warn(`[SchemaWatcher] Failed to watch ${schemaPath}:`, err);
    }
  }

  /**
   * Stop watching schema file
   * @param schemaPath Absolute path to schema file to stop watching
   */
  unwatch(schemaPath: string): void {
    const watcher = this.watchers.get(schemaPath);
    if (watcher) {
      watcher.close();
      this.watchers.delete(schemaPath);
      console.debug(`[SchemaWatcher] Stopped watching ${schemaPath}`);
    }

    // Clean up debounce timer
    if (this.debounceTimers.has(schemaPath)) {
      clearTimeout(this.debounceTimers.get(schemaPath));
      this.debounceTimers.delete(schemaPath);
    }
  }

  /**
   * Subscribe to schema change events
   * @param listener Called when schema file changes and reloads successfully
   * @returns Unsubscribe function
   */
  subscribe(listener: SchemaChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Stop all watchers and clear listeners
   */
  dispose(): void {
    for (const [path] of this.watchers) {
      this.unwatch(path);
    }
    this.listeners.clear();
  }

  /**
   * Handle schema file change
   * Reload schema and notify listeners
   */
  private handleSchemaFileChange(schemaPath: string): void {
    try {
      const newSchema = loadSchemaFromFile(schemaPath);
      this.currentSchema = newSchema;
      this.currentSchemaPath = schemaPath;

      console.debug(`[SchemaWatcher] Schema reloaded from ${schemaPath}`);
      this.notifyListeners(schemaPath);
    } catch (err) {
      console.error(`[SchemaWatcher] Failed to reload schema from ${schemaPath}:`, err);
    }
  }

  /**
   * Notify all listeners of schema change
   */
  private notifyListeners(schemaPath: string): void {
    for (const listener of this.listeners) {
      try {
        listener(this.currentSchema, schemaPath);
      } catch (err) {
        console.error("[SchemaWatcher] Error in listener", err);
      }
    }
  }

  /**
   * Get current schema
   */
  getSchema(): PageSchema {
    return this.currentSchema;
  }

  /**
   * Get current schema file path
   */
  getSchemaPath(): string | null {
    return this.currentSchemaPath;
  }
}

/**
 * Create and configure a schema file watcher
 * @param workspacePath Root workspace path
 * @returns Configured SchemaFileWatcher instance
 */
export function createSchemaWatcher(workspacePath: string): SchemaFileWatcher {
  const { schema, schemaPath } = loadLayoutSchema(workspacePath);
  const watcher = new SchemaFileWatcher(schema, schemaPath);
  
  if (schemaPath) {
    watcher.watch(schemaPath);
  }
  
  return watcher;
}

export { SchemaFileWatcher };
