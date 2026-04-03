/**
 * UI Schema - Type-safe control and page definitions
 *
 * Responsibilities:
 * - Define control types (button, display, toggle, dropdown)
 * - Define control schema with properties
 * - Define page schema as collection of controls
 * - Provide type-safe utilities for schema validation
 *
 * NO UI LOGIC HERE - purely data structure definitions.
 * All rendering and interaction logic belongs in UI extension.
 */
/**
 * Control type discriminator
 */
export type ControlType = "button" | "display" | "toggle" | "dropdown";
/**
 * Layout position and size for a control
 * Allows storing absolute positioning without requiring drag implementation
 */
export interface ControlLayout {
    /** Horizontal position in pixels or percentage */
    x: number | string;
    /** Vertical position in pixels or percentage */
    y: number | string;
    /** Width in pixels or percentage */
    width: number | string;
    /** Height in pixels or percentage */
    height: number | string;
    /** Optional stacking order */
    zIndex?: number;
}
/**
 * Base properties common to all controls
 */
export interface BaseControl {
    /** Unique identifier within page */
    id: string;
    /** Control type */
    type: ControlType;
    /** User-visible label */
    label: string;
    /** Optional backend action name for event emission */
    action?: string;
    /** Optional data binding (e.g., "dmm.voltage", "scope.channel1.peakToPeak") */
    binding?: string;
    /** Type-specific properties */
    props?: Record<string, unknown>;
    /** Optional layout positioning (x, y, width, height) */
    layout?: ControlLayout;
}
/**
 * Button control - Triggers an action
 */
export interface ButtonControl extends BaseControl {
    type: "button";
    props?: {
        /** Button color or variant (e.g., "primary", "secondary", "danger") */
        variant?: string;
        /** Whether button is currently disabled */
        disabled?: boolean;
        /** Icon name for button */
        icon?: string;
        /** Size of button */
        size?: "small" | "medium" | "large";
    };
}
/**
 * Display control - Shows read-only value
 */
export interface DisplayControl extends BaseControl {
    type: "display";
    props?: {
        /** Format string for display value */
        format?: string;
        /** Unit to display after value (e.g., "V", "A", "°C") */
        unit?: string;
        /** Number of decimal places */
        precision?: number;
        /** Placeholder when no value */
        placeholder?: string;
    };
}
/**
 * Toggle control - Boolean on/off switch
 */
export interface ToggleControl extends BaseControl {
    type: "toggle";
    props?: {
        /** Label for "off" state */
        offLabel?: string;
        /** Label for "on" state */
        onLabel?: string;
        /** Whether toggle is currently disabled */
        disabled?: boolean;
        /** Size of toggle */
        size?: "small" | "medium" | "large";
    };
}
/**
 * Dropdown control - Selection from options
 */
export interface DropdownControl extends BaseControl {
    type: "dropdown";
    props?: {
        /** Available options */
        options?: Array<{
            /** Option value */
            value: string;
            /** Option display label */
            label: string;
            /** Whether option is disabled */
            disabled?: boolean;
        }>;
        /** Whether multiple selections allowed */
        multiple?: boolean;
        /** Whether dropdown is disabled */
        disabled?: boolean;
        /** Placeholder text */
        placeholder?: string;
    };
}
/**
 * Union type for all controls
 */
export type Control = ButtonControl | DisplayControl | ToggleControl | DropdownControl;
/**
 * Panel schema - groups controls into a logical section
 */
export interface PanelSchema {
    /** Unique identifier */
    id: string;
    /** Optional panel title */
    title?: string;
    /** Controls rendered inside the panel */
    controls: Control[];
}
/**
 * Page schema - Collection of controls
 */
export interface PageSchema {
    /** Unique page identifier */
    id: string;
    /** User-visible page title */
    title?: string;
    /** Primary panel (legacy) */
    panel?: PanelSchema;
    /** Array of panels */
    panels?: PanelSchema[];
    /** Legacy control list */
    controls?: Control[];
    /** Optional metadata */
    metadata?: {
        /** Creation timestamp */
        created?: number;
        /** Last modified timestamp */
        modified?: number;
        /** Version of schema */
        version?: number;
    };
}
/**
 * Type guard for control types
 */
export declare function isControlType(value: unknown): value is ControlType;
/**
 * Type guard for button control
 */
export declare function isButtonControl(control: Control): control is ButtonControl;
/**
 * Type guard for display control
 */
export declare function isDisplayControl(control: Control): control is DisplayControl;
/**
 * Type guard for toggle control
 */
export declare function isToggleControl(control: Control): control is ToggleControl;
/**
 * Type guard for dropdown control
 */
export declare function isDropdownControl(control: Control): control is DropdownControl;
/**
 * Validate control schema structure
 * Returns error message if invalid, empty string if valid
 */
export declare function validateControl(control: unknown): string;
export declare function validatePageSchema(page: unknown): string;
/**
 * Create a strongly-typed button control
 */
export declare function createButtonControl(id: string, label: string, props?: ButtonControl["props"], action?: string): ButtonControl;
/**
 * Create a strongly-typed display control
 */
export declare function createDisplayControl(id: string, label: string, binding?: string, props?: DisplayControl["props"]): DisplayControl;
/**
 * Create a strongly-typed toggle control
 */
export declare function createToggleControl(id: string, label: string, binding?: string, props?: ToggleControl["props"]): ToggleControl;
/**
 * Create a strongly-typed dropdown control
 */
export declare function createDropdownControl(id: string, label: string, binding?: string, props?: DropdownControl["props"]): DropdownControl;
/**
 * Create a strongly-typed page schema
 */
export declare function createPageSchema(id: string, controls: Control[], title?: string, metadata?: PageSchema["metadata"]): PageSchema;
export declare function getAllControls(page: PageSchema): Control[];
export declare function findControlById(page: PageSchema, id: string): Control | undefined;
export declare function filterControlsByType<T extends ControlType>(page: PageSchema, type: T): Control[];
export declare function getControlsWithBinding(page: PageSchema): Control[];
export declare function getBindingsMap(page: PageSchema): Map<string, string>;
export declare function getPagePanels(page: PageSchema): PanelSchema[];
