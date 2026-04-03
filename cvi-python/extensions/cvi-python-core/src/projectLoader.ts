import * as fs from "node:fs";
import * as path from "node:path";
import { createLogger, type SessionStartPayload } from "@cvi-python/shared";

const logger = createLogger("PROJECT_LOADER");

export const DEFAULT_PROJECT_CONFIG: SessionStartPayload = {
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

function createDefaultScript(): string {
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

function createDefaultLayout(): Record<string, unknown> {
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

function writeFileIfMissing(filePath: string, content: string): void {
  if (fs.existsSync(filePath)) {
    return;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function resolveWorkspacePath(workspacePath: string, filePath: string): string {
  if (path.isAbsolute(filePath)) {
    return filePath;
  }

  return path.join(workspacePath, filePath);
}

function ensureProjectAssets(workspacePath: string, projectConfig: SessionStartPayload): void {
  try {
    writeFileIfMissing(
      resolveWorkspacePath(workspacePath, projectConfig.entry),
      createDefaultScript()
    );
  } catch (error) {
    logger.info("failed to create default entry script", {
      workspacePath,
      entry: projectConfig.entry,
      error: error instanceof Error ? error.message : String(error)
    });
  }

  try {
    writeFileIfMissing(
      resolveWorkspacePath(workspacePath, projectConfig.ui),
      `${JSON.stringify(createDefaultLayout(), null, 2)}\n`
    );
  } catch (error) {
    logger.info("failed to create default UI layout", {
      workspacePath,
      ui: projectConfig.ui,
      error: error instanceof Error ? error.message : String(error)
    });
  }
}

function scaffoldDefaultProject(workspacePath: string, projectFilePath: string): SessionStartPayload {
  const projectConfig: SessionStartPayload = {
    ...DEFAULT_PROJECT_CONFIG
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
  } catch (error) {
    logger.info("project file not found, using defaults", {
      workspacePath,
      projectFilePath,
      error: error instanceof Error ? error.message : String(error)
    });
  }

  return projectConfig;
}

function isProjectConfig(value: unknown): value is SessionStartPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { ui?: unknown }).ui === "string" &&
    typeof (value as { entry?: unknown }).entry === "string" &&
    Array.isArray((value as { instruments?: unknown }).instruments)
  );
}

function parseLegacyProjectFile(raw: string): SessionStartPayload {
  const projectConfig: SessionStartPayload = {
    ...DEFAULT_PROJECT_CONFIG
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
      projectConfig.entry = value || DEFAULT_PROJECT_CONFIG.entry;
    } else if (key === "ui") {
      projectConfig.ui = value || DEFAULT_PROJECT_CONFIG.ui;
    }
  }

  return projectConfig;
}

export function loadProjectConfig(workspacePath: string | null | undefined): SessionStartPayload {
  if (!workspacePath) {
    logger.info("workspace folder unavailable, using defaults");
    return {
      ...DEFAULT_PROJECT_CONFIG
    };
  }

  const projectFilePath = path.join(workspacePath, "project.cvipy");

  if (!fs.existsSync(projectFilePath)) {
    return scaffoldDefaultProject(workspacePath, projectFilePath);
  }

  const raw = fs.readFileSync(projectFilePath, "utf8");

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isProjectConfig(parsed)) {
      throw new Error("project.cvipy is not valid JSON project config");
    }

    const projectConfig: SessionStartPayload = {
      ui: parsed.ui,
      entry: parsed.entry,
      instruments: parsed.instruments,
      trigger: "user"
    };
    ensureProjectAssets(workspacePath, projectConfig);
    return projectConfig;
  } catch (error) {
    logger.info("project file is not JSON, using legacy parser", {
      projectFilePath,
      error: error instanceof Error ? error.message : String(error)
    });
    const projectConfig = parseLegacyProjectFile(raw);
    ensureProjectAssets(workspacePath, projectConfig);
    return projectConfig;
  }
}
