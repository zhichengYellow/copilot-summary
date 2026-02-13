import * as vscode from "vscode";
import * as path from "path";
import * as os from "os";

export interface CopilotSummaryConfig {
  chatSessionGlobs: string[];
  hexoOutputDir: string;
  markdownOutputDir: string;
  outputTarget: "hexo" | "markdown";
  lastCheckpointPath: string;
  useCheckpoint: boolean;
  llmProvider: "none" | "openai";
  llmScope: "none" | "latest" | "all";
  llmEndpoint: string;
  llmModel: string;
  llmApiKey: string;
  llmApiKeyEnv: string;
}

const DEFAULT_CONFIG: CopilotSummaryConfig = {
  chatSessionGlobs: [
    "/Users/binyellow/Library/Application Support/Code/User/workspaceStorage/**/chatSessions/*.json",
    "/Users/binyellow/Library/Application Support/Code/User/globalStorage/emptyWindowChatSessions/*.json",
  ],
  hexoOutputDir: "/Users/binyellow/s/source/_posts/agent-summary/",
  markdownOutputDir: "~/Documents/copilot-summary/",
  outputTarget: "hexo",
  lastCheckpointPath: "~/.copilot-summary/checkpoint.json",
  useCheckpoint: true,
  llmProvider: "none",
  llmScope: "latest",
  llmEndpoint: "https://api.openai.com/v1/chat/completions",
  llmModel: "gpt-4o-mini",
  llmApiKey: "",
  llmApiKeyEnv: "",
};

export function getConfig(): CopilotSummaryConfig {
  const cfg = vscode.workspace.getConfiguration("copilotSummary");
  const chatSessionGlobs = cfg.get<string[]>("chatSessionGlobs", DEFAULT_CONFIG.chatSessionGlobs);
  const hexoOutputDir = cfg.get<string>("hexoOutputDir", DEFAULT_CONFIG.hexoOutputDir);
  const markdownOutputDir = cfg.get<string>("markdownOutputDir", DEFAULT_CONFIG.markdownOutputDir);
  const outputTarget = cfg.get<"hexo" | "markdown">("outputTarget", DEFAULT_CONFIG.outputTarget);
  const lastCheckpointPath = cfg.get<string>("lastCheckpointPath", DEFAULT_CONFIG.lastCheckpointPath);
  const useCheckpoint = cfg.get<boolean>("useCheckpoint", DEFAULT_CONFIG.useCheckpoint);
  const llmProvider = cfg.get<"none" | "openai">("llmProvider", DEFAULT_CONFIG.llmProvider);
  const llmScope = cfg.get<"none" | "latest" | "all">("llmScope", DEFAULT_CONFIG.llmScope);
  const llmEndpoint = cfg.get<string>("llmEndpoint", DEFAULT_CONFIG.llmEndpoint);
  const llmModel = cfg.get<string>("llmModel", DEFAULT_CONFIG.llmModel);
  const llmApiKey = cfg.get<string>("llmApiKey", DEFAULT_CONFIG.llmApiKey);
  const llmApiKeyEnv = cfg.get<string>("llmApiKeyEnv", DEFAULT_CONFIG.llmApiKeyEnv);
  return {
    chatSessionGlobs,
    hexoOutputDir: expandHome(hexoOutputDir),
    markdownOutputDir: expandHome(markdownOutputDir),
    outputTarget,
    lastCheckpointPath: expandHome(lastCheckpointPath),
    useCheckpoint,
    llmProvider,
    llmScope,
    llmEndpoint,
    llmModel,
    llmApiKey,
    llmApiKeyEnv,
  };
}

export function expandHome(inputPath: string): string {
  if (inputPath.startsWith("~")) {
    return path.join(os.homedir(), inputPath.slice(1));
  }
  return inputPath;
}
