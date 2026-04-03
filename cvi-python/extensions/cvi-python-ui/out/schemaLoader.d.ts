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
import { type PageSchema } from "@cvi-python/shared";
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
export declare function loadSchemaFromFile(schemaPath: string): PageSchema;
export declare function saveSchemaToFile(schema: PageSchema, schemaPath: string): void;
export declare function loadLayoutSchema(workspacePath: string): {
    schema: PageSchema;
    schemaPath: string;
};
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
export declare function loadDefaultSchema(): PageSchema;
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
export declare function findSchemaFile(workspacePath: string): string | null;
/**
 * Load schema with fallback
 * Tries to load from file, falls back to default if not found
 * @param workspacePath Root workspace path
 * @returns Loaded PageSchema
 */
export declare function loadSchemaWithFallback(workspacePath: string): PageSchema;
/**
 * Schema File Watcher
 * Monitors schema file for changes and notifies listeners
 * Allows UI to reload dynamically when configuration changes
 */
declare class SchemaFileWatcher {
    private watchers;
    private listeners;
    private debounceTimers;
    private currentSchema;
    private currentSchemaPath;
    constructor(initialSchema: PageSchema, schemaPath: string | null);
    /**
     * Start watching the schema file for changes
     * @param schemaPath Absolute path to schema file to watch
     */
    watch(schemaPath: string): void;
    /**
     * Stop watching schema file
     * @param schemaPath Absolute path to schema file to stop watching
     */
    unwatch(schemaPath: string): void;
    /**
     * Subscribe to schema change events
     * @param listener Called when schema file changes and reloads successfully
     * @returns Unsubscribe function
     */
    subscribe(listener: SchemaChangeListener): () => void;
    /**
     * Stop all watchers and clear listeners
     */
    dispose(): void;
    /**
     * Handle schema file change
     * Reload schema and notify listeners
     */
    private handleSchemaFileChange;
    /**
     * Notify all listeners of schema change
     */
    private notifyListeners;
    /**
     * Get current schema
     */
    getSchema(): PageSchema;
    /**
     * Get current schema file path
     */
    getSchemaPath(): string | null;
}
/**
 * Create and configure a schema file watcher
 * @param workspacePath Root workspace path
 * @returns Configured SchemaFileWatcher instance
 */
export declare function createSchemaWatcher(workspacePath: string): SchemaFileWatcher;
export { SchemaFileWatcher };
