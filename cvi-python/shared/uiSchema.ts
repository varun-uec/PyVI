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
export function isControlType(value: unknown): value is ControlType {
  return (
    value === "button" ||
    value === "display" ||
    value === "toggle" ||
    value === "dropdown"
  );
}

/**
 * Type guard for button control
 */
export function isButtonControl(control: Control): control is ButtonControl {
  return control.type === "button";
}

/**
 * Type guard for display control
 */
export function isDisplayControl(control: Control): control is DisplayControl {
  return control.type === "display";
}

/**
 * Type guard for toggle control
 */
export function isToggleControl(control: Control): control is ToggleControl {
  return control.type === "toggle";
}

/**
 * Type guard for dropdown control
 */
export function isDropdownControl(control: Control): control is DropdownControl {
  return control.type === "dropdown";
}

/**
 * Validate control schema structure
 * Returns error message if invalid, empty string if valid
 */
export function validateControl(control: unknown): string {
  if (typeof control !== "object" || control === null) {
    return "Control must be an object";
  }

  const c = control as Record<string, unknown>;

  // Check required fields
  if (typeof c.id !== "string" || c.id.length === 0) {
    return "Control must have non-empty string id";
  }

  if (!isControlType(c.type)) {
    return `Control type must be one of: button, display, toggle, dropdown`;
  }

  if (typeof c.label !== "string" || c.label.length === 0) {
    return "Control must have non-empty string label";
  }

  // Check optional fields
  if (c.binding !== undefined && typeof c.binding !== "string") {
    return "Control binding must be string";
  }

  if (c.action !== undefined && typeof c.action !== "string") {
    return "Control action must be string";
  }

  if (c.props !== undefined && (typeof c.props !== "object" || c.props === null)) {
    return "Control props must be object";
  }

  if (c.layout !== undefined) {
    if (typeof c.layout !== "object" || c.layout === null) {
      return "Control layout must be object";
    }

    const layout = c.layout as Record<string, unknown>;
    const keys = ["x", "y", "width", "height"] as const;
    for (const key of keys) {
      const value = layout[key];
      if (!(typeof value === "number" || typeof value === "string")) {
        return `Control layout.${key} must be number or string`;
      }
    }
    if (
      typeof layout.zIndex !== "undefined" &&
      typeof layout.zIndex !== "number"
    ) {
      return "Control layout.zIndex must be a number";
    }
  }

  return "";
}

/**
 * Validate page schema structure
 * Returns error message if invalid, empty string if valid
 */
function isPanelShape(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizePanels(page: Record<string, unknown>): PanelSchema[] {
  const panels: PanelSchema[] = [];

  if (Array.isArray(page.panels)) {
    for (const panel of page.panels) {
      if (isPanelShape(panel)) {
        panels.push({
          id: typeof panel.id === "string" ? panel.id : "",
          title: typeof panel.title === "string" ? panel.title : undefined,
          controls: Array.isArray(panel.controls) ? (panel.controls as Control[]) : []
        });
      }
    }
  }

  if (page.panel && isPanelShape(page.panel)) {
    const panelValue = page.panel as Record<string, unknown>;
    panels.push({
      id: typeof panelValue.id === "string" ? panelValue.id : "",
      title: typeof panelValue.title === "string" ? panelValue.title : undefined,
      controls: Array.isArray(panelValue.controls) ? (panelValue.controls as Control[]) : []
    });
  }

  if (Array.isArray(page.controls)) {
    panels.push({
      id: "main_panel",
      controls: page.controls as Control[]
    });
  }

  return panels;
}

function validatePanel(panel: PanelSchema, index: number): string {
  if (typeof panel.id !== "string" || panel.id.length === 0) {
    return `Panel ${index} must have non-empty string id`;
  }

  if (!Array.isArray(panel.controls)) {
    return `Panel ${index} must define controls array`;
  }

  for (let i = 0; i < panel.controls.length; i++) {
    const error = validateControl(panel.controls[i]);
    if (error) {
      return `Panel ${index} control ${i}: ${error}`;
    }
  }

  return "";
}

export function validatePageSchema(page: unknown): string {
  if (typeof page !== "object" || page === null) {
    return "Page schema must be an object";
  }

  const p = page as Record<string, unknown>;

  if (typeof p.id !== "string" || p.id.length === 0) {
    return "Page must have non-empty string id";
  }

  const panels = normalizePanels(p);
  if (panels.length === 0) {
    return "Page must define at least one panel or controls array";
  }

  for (let i = 0; i < panels.length; i++) {
    const error = validatePanel(panels[i], i);
    if (error) {
      return error;
    }
  }

  if (p.metadata !== undefined && (typeof p.metadata !== "object" || p.metadata === null)) {
    return "Page metadata must be object";
  }

  return "";
}

/**
 * Create a strongly-typed button control
 */
export function createButtonControl(
  id: string,
  label: string,
  props?: ButtonControl["props"],
  action?: string
): ButtonControl {
  return {
    id,
    type: "button",
    label,
    action,
    props
  };
}

/**
 * Create a strongly-typed display control
 */
export function createDisplayControl(
  id: string,
  label: string,
  binding?: string,
  props?: DisplayControl["props"]
): DisplayControl {
  return {
    id,
    type: "display",
    label,
    binding,
    props
  };
}

/**
 * Create a strongly-typed toggle control
 */
export function createToggleControl(
  id: string,
  label: string,
  binding?: string,
  props?: ToggleControl["props"]
): ToggleControl {
  return {
    id,
    type: "toggle",
    label,
    binding,
    props
  };
}

/**
 * Create a strongly-typed dropdown control
 */
export function createDropdownControl(
  id: string,
  label: string,
  binding?: string,
  props?: DropdownControl["props"]
): DropdownControl {
  return {
    id,
    type: "dropdown",
    label,
    binding,
    props
  };
}

/**
 * Create a strongly-typed page schema
 */
export function createPageSchema(
  id: string,
  controls: Control[],
  title?: string,
  metadata?: PageSchema["metadata"]
): PageSchema {
  return {
    id,
    title,
    controls,
    panels: [
      {
        id: "main_panel",
        title: "Main Panel",
        controls
      }
    ],
    metadata
  };
}

/**
 * Find control by id in page
 */
function getPanelsFromSchema(page: PageSchema): PanelSchema[] {
  if (Array.isArray(page.panels) && page.panels.length > 0) {
    return page.panels;
  }

  if (page.panel) {
    return [page.panel];
  }

  if (Array.isArray(page.controls) && page.controls.length > 0) {
    return [
      {
        id: "main_panel",
        controls: page.controls
      }
    ];
  }

  return [];
}

export function getAllControls(page: PageSchema): Control[] {
  return getPanelsFromSchema(page).flatMap((panel) => panel.controls);
}

export function findControlById(page: PageSchema, id: string): Control | undefined {
  return getAllControls(page).find((c) => c.id === id);
}

export function filterControlsByType<T extends ControlType>(
  page: PageSchema,
  type: T
): Control[] {
  return getAllControls(page).filter((c) => c.type === type);
}

export function getControlsWithBinding(page: PageSchema): Control[] {
  return getAllControls(page).filter((c) => c.binding !== undefined);
}

export function getBindingsMap(page: PageSchema): Map<string, string> {
  const map = new Map<string, string>();
  for (const control of getAllControls(page)) {
    if (control.binding) {
      map.set(control.id, control.binding);
    }
  }
  return map;
}

export function getPagePanels(page: PageSchema): PanelSchema[] {
  return getPanelsFromSchema(page);
}
