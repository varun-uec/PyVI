import * as vscode from "vscode";
import { PageSchema } from "@cvi-python/shared";
export declare function getWebviewHtml(webview: vscode.Webview, nonce: string, schema: PageSchema, options: {
    workspaceAvailable: boolean;
}): string;
