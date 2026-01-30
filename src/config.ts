import * as vscode from "vscode";
import * as path from "path";
import * as os from "os";

export interface CopilotSummaryConfig {
  chatSessionGlobs: string[];
  hexoOutputDir: string;
  lastCheckpointPath: string;
}

const DEFAULT_CONFIG: CopilotSummaryConfig = {
  chatSessionGlobs: [
    "/Users/binyellow/Library/Application Support/Code/User/workspaceStorage/**/chatSessions/*.json",
    "/Users/binyellow/Library/Application Support/Code/User/globalStorage/emptyWindowChatSessions/*.json",
  ],
  hexoOutputDir: "/Users/binyellow/s/source/_posts/agent-summary/",
  lastCheckpointPath: "~/.copilot-summary/checkpoint.json",
};

export function getConfig(): CopilotSummaryConfig {
  const cfg = vscode.workspace.getConfiguration("copilotSummary");
  const chatSessionGlobs = cfg.get<string[]>("chatSessionGlobs", DEFAULT_CONFIG.chatSessionGlobs);
  const hexoOutputDir = cfg.get<string>("hexoOutputDir", DEFAULT_CONFIG.hexoOutputDir);
  const lastCheckpointPath = cfg.get<string>("lastCheckpointPath", DEFAULT_CONFIG.lastCheckpointPath);
  return {
    chatSessionGlobs,
    hexoOutputDir: expandHome(hexoOutputDir),
    lastCheckpointPath: expandHome(lastCheckpointPath),
  };
}

export function expandHome(inputPath: string): string {
  if (inputPath.startsWith("~")) {
    return path.join(os.homedir(), inputPath.slice(1));
  }
  return inputPath;
}
