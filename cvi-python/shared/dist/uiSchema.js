"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.isControlType = isControlType;
exports.isButtonControl = isButtonControl;
exports.isDisplayControl = isDisplayControl;
exports.isToggleControl = isToggleControl;
exports.isDropdownControl = isDropdownControl;
exports.validateControl = validateControl;
exports.validatePageSchema = validatePageSchema;
exports.createButtonControl = createButtonControl;
exports.createDisplayControl = createDisplayControl;
exports.createToggleControl = createToggleControl;
exports.createDropdownControl = createDropdownControl;
exports.createPageSchema = createPageSchema;
exports.getAllControls = getAllControls;
exports.findControlById = findControlById;
exports.filterControlsByType = filterControlsByType;
exports.getControlsWithBinding = getControlsWithBinding;
exports.getBindingsMap = getBindingsMap;
exports.getPagePanels = getPagePanels;
/**
 * Type guard for control types
 */
function isControlType(value) {
    return (value === "button" ||
        value === "display" ||
        value === "toggle" ||
        value === "dropdown");
}
/**
 * Type guard for button control
 */
function isButtonControl(control) {
    return control.type === "button";
}
/**
 * Type guard for display control
 */
function isDisplayControl(control) {
    return control.type === "display";
}
/**
 * Type guard for toggle control
 */
function isToggleControl(control) {
    return control.type === "toggle";
}
/**
 * Type guard for dropdown control
 */
function isDropdownControl(control) {
    return control.type === "dropdown";
}
/**
 * Validate control schema structure
 * Returns error message if invalid, empty string if valid
 */
function validateControl(control) {
    if (typeof control !== "object" || control === null) {
        return "Control must be an object";
    }
    const c = control;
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
        const layout = c.layout;
        const keys = ["x", "y", "width", "height"];
        for (const key of keys) {
            const value = layout[key];
            if (!(typeof value === "number" || typeof value === "string")) {
                return `Control layout.${key} must be number or string`;
            }
        }
        if (typeof layout.zIndex !== "undefined" &&
            typeof layout.zIndex !== "number") {
            return "Control layout.zIndex must be a number";
        }
    }
    return "";
}
/**
 * Validate page schema structure
 * Returns error message if invalid, empty string if valid
 */
function isPanelShape(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function normalizePanels(page) {
    const panels = [];
    if (Array.isArray(page.panels)) {
        for (const panel of page.panels) {
            if (isPanelShape(panel)) {
                panels.push({
                    id: typeof panel.id === "string" ? panel.id : "",
                    title: typeof panel.title === "string" ? panel.title : undefined,
                    controls: Array.isArray(panel.controls) ? panel.controls : []
                });
            }
        }
    }
    if (page.panel && isPanelShape(page.panel)) {
        const panelValue = page.panel;
        panels.push({
            id: typeof panelValue.id === "string" ? panelValue.id : "",
            title: typeof panelValue.title === "string" ? panelValue.title : undefined,
            controls: Array.isArray(panelValue.controls) ? panelValue.controls : []
        });
    }
    if (Array.isArray(page.controls)) {
        panels.push({
            id: "main_panel",
            controls: page.controls
        });
    }
    return panels;
}
function validatePanel(panel, index) {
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
function validatePageSchema(page) {
    if (typeof page !== "object" || page === null) {
        return "Page schema must be an object";
    }
    const p = page;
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
function createButtonControl(id, label, props, action) {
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
function createDisplayControl(id, label, binding, props) {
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
function createToggleControl(id, label, binding, props) {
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
function createDropdownControl(id, label, binding, props) {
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
function createPageSchema(id, controls, title, metadata) {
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
function getPanelsFromSchema(page) {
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
function getAllControls(page) {
    return getPanelsFromSchema(page).flatMap((panel) => panel.controls);
}
function findControlById(page, id) {
    return getAllControls(page).find((c) => c.id === id);
}
function filterControlsByType(page, type) {
    return getAllControls(page).filter((c) => c.type === type);
}
function getControlsWithBinding(page) {
    return getAllControls(page).filter((c) => c.binding !== undefined);
}
function getBindingsMap(page) {
    const map = new Map();
    for (const control of getAllControls(page)) {
        if (control.binding) {
            map.set(control.id, control.binding);
        }
    }
    return map;
}
function getPagePanels(page) {
    return getPanelsFromSchema(page);
}
