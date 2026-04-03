import * as vscode from "vscode";

let outputChannel: vscode.OutputChannel | null = null;

export function getOutputChannel(): vscode.OutputChannel {
  if (!outputChannel) {
    outputChannel = vscode.window.createOutputChannel("CVI Extensions");
  }

  return outputChannel;
}

export function logStartup(module: string, message: string, error?: unknown): void {
  const payload: Record<string, unknown> = {
    module,
    message,
    timestamp: Date.now()
  };

  if (error) {
    payload.error = error instanceof Error ? error.message : String(error);
  }

  getOutputChannel().appendLine(JSON.stringify(payload));
}