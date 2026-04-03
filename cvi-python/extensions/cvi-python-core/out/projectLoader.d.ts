import { type SessionStartPayload } from "@cvi-python/shared";
export declare const DEFAULT_PROJECT_CONFIG: SessionStartPayload;
export declare function loadProjectConfig(workspacePath: string | null | undefined): SessionStartPayload;
