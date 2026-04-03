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
exports.DEFAULT_PROJECT_CONFIG = void 0;
exports.loadProjectConfig = loadProjectConfig;
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const shared_1 = require("@cvi-python/shared");
const logger = (0, shared_1.createLogger)("PROJECT_LOADER");
exports.DEFAULT_PROJECT_CONFIG = {
    ui: "ui-layout.json",
    entry: "main.py",
    instruments: [
        {
            id: "dmm",
            resource: "SIMULATED"
        }
    ],
    trigger: "user"
};
function createDefaultScript() {
    return [
        'from action_registry import register_action',
        "from state_store import set_instrument_value, set_value",
        "",
        "",
        '@register_action("read_voltage")',
        "async def read_voltage(context):",
        '    instrument = context.instruments["dmm"]',
        '    reading = await instrument.query("MEAS:VOLT:DC?")',
        "    try:",
        "        voltage = float(reading)",
        "    except ValueError:",
        "        voltage = reading",
        "",
        '    set_value("last_action", "read_voltage", context.requestId, context.sessionId)',
        '    set_instrument_value("dmm", "voltage", voltage, context.requestId, context.sessionId)',
        '    set_value("statusLabel", "Voltage captured", context.requestId, context.sessionId)',
        '    set_value("statusIndicator", "idle", context.requestId, context.sessionId)',
        '    set_value("isStreaming", False, context.requestId, context.sessionId)',
        "",
    ].join("\n");
}
function createDefaultLayout() {
    const timestamp = Date.now();
    return {
        id: "default-cvi-project",
        title: "CVI Starter",
        panels: [
            {
                id: "main_panel",
                title: "Main Panel",
                controls: [
                    {
                        id: "run_session",
                        type: "button",
                        label: "Run",
                        action: "session:start",
                        layout: {
                            x: 20,
                            y: 20,
                            width: 120,
                            height: 40,
                            zIndex: 1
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
                            x: 160,
                            y: 20,
                            width: 120,
                            height: 40,
                            zIndex: 2
                        },
                        props: {
                            variant: "danger",
                            icon: "stop"
                        }
                    },
                    {
                        id: "read_voltage",
                        type: "button",
                        label: "Read Voltage",
                        action: "read_voltage",
                        layout: {
                            x: 20,
                            y: 80,
                            width: 160,
                            height: 40,
                            zIndex: 3
                        },
                        props: {
                            variant: "primary",
                            icon: "zap"
                        }
                    },
                    {
                        id: "voltage_display",
                        type: "display",
                        label: "Voltage",
                        binding: "dmm.voltage",
                        layout: {
                            x: 20,
                            y: 140,
                            width: 200,
                            height: 70,
                            zIndex: 4
                        },
                        props: {
                            unit: "V",
                            precision: 3,
                            placeholder: "--"
                        }
                    }
                ]
            }
        ],
        metadata: {
            created: timestamp,
            modified: timestamp,
            version: 1
        }
    };
}
function writeFileIfMissing(filePath, content) {
    if (fs.existsSync(filePath)) {
        return;
    }
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, "utf8");
}
function resolveWorkspacePath(workspacePath, filePath) {
    if (path.isAbsolute(filePath)) {
        return filePath;
    }
    return path.join(workspacePath, filePath);
}
function ensureProjectAssets(workspacePath, projectConfig) {
    try {
        writeFileIfMissing(resolveWorkspacePath(workspacePath, projectConfig.entry), createDefaultScript());
    }
    catch (error) {
        logger.info("failed to create default entry script", {
            workspacePath,
            entry: projectConfig.entry,
            error: error instanceof Error ? error.message : String(error)
        });
    }
    try {
        writeFileIfMissing(resolveWorkspacePath(workspacePath, projectConfig.ui), `${JSON.stringify(createDefaultLayout(), null, 2)}\n`);
    }
    catch (error) {
        logger.info("failed to create default UI layout", {
            workspacePath,
            ui: projectConfig.ui,
            error: error instanceof Error ? error.message : String(error)
        });
    }
}
function scaffoldDefaultProject(workspacePath, projectFilePath) {
    const projectConfig = {
        ...exports.DEFAULT_PROJECT_CONFIG
    };
    try {
        writeFileIfMissing(projectFilePath, `${JSON.stringify(projectConfig, null, 2)}\n`);
        ensureProjectAssets(workspacePath, projectConfig);
        logger.info("project file not found, created default project", {
            workspacePath,
            projectFilePath,
            entry: projectConfig.entry,
            ui: projectConfig.ui
        });
    }
    catch (error) {
        logger.info("project file not found, using defaults", {
            workspacePath,
            projectFilePath,
            error: error instanceof Error ? error.message : String(error)
        });
    }
    return projectConfig;
}
function isProjectConfig(value) {
    return (typeof value === "object" &&
        value !== null &&
        typeof value.ui === "string" &&
        typeof value.entry === "string" &&
        Array.isArray(value.instruments));
}
function parseLegacyProjectFile(raw) {
    const projectConfig = {
        ...exports.DEFAULT_PROJECT_CONFIG
    };
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) {
            continue;
        }
        const separatorIndex = trimmed.indexOf(":");
        if (separatorIndex === -1) {
            continue;
        }
        const key = trimmed.slice(0, separatorIndex).trim();
        const value = trimmed.slice(separatorIndex + 1).trim();
        if (key === "entrypoint" || key === "entry") {
            projectConfig.entry = value || exports.DEFAULT_PROJECT_CONFIG.entry;
        }
        else if (key === "ui") {
            projectConfig.ui = value || exports.DEFAULT_PROJECT_CONFIG.ui;
        }
    }
    return projectConfig;
}
function loadProjectConfig(workspacePath) {
    if (!workspacePath) {
        logger.info("workspace folder unavailable, using defaults");
        return {
            ...exports.DEFAULT_PROJECT_CONFIG
        };
    }
    const projectFilePath = path.join(workspacePath, "project.cvipy");
    if (!fs.existsSync(projectFilePath)) {
        return scaffoldDefaultProject(workspacePath, projectFilePath);
    }
    const raw = fs.readFileSync(projectFilePath, "utf8");
    try {
        const parsed = JSON.parse(raw);
        if (!isProjectConfig(parsed)) {
            throw new Error("project.cvipy is not valid JSON project config");
        }
        const projectConfig = {
            ui: parsed.ui,
            entry: parsed.entry,
            instruments: parsed.instruments,
            trigger: "user"
        };
        ensureProjectAssets(workspacePath, projectConfig);
        return projectConfig;
    }
    catch (error) {
        logger.info("project file is not JSON, using legacy parser", {
            projectFilePath,
            error: error instanceof Error ? error.message : String(error)
        });
        const projectConfig = parseLegacyProjectFile(raw);
        ensureProjectAssets(workspacePath, projectConfig);
        return projectConfig;
    }
}
