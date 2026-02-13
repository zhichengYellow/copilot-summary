# Copilot Summary

将本地 Copilot Chat 会话增量导出为 Hexo 或通用 Markdown。

## 2.0 版本范围
- 读取本地 chatSessions JSON（workspaceStorage / emptyWindowChatSessions）
- checkpoint 增量处理（可关闭）
- **加密脱敏**：密钥/Token/PII 哈希化脱敏
- 关键词分类与标签
- 输出 Hexo Front Matter 或通用 Markdown
- 文件名基于关键词 slug
- 支持 OpenAI 兼容 API（如硅基流动）

## 已知局限性（2.0）
1. **解析依赖当前 JSON 结构**：仅覆盖已观察到的 `requests/message/response` 结构；若 VS Code 内部格式变更，可能解析失败。
2. **摘要质量为启发式**：基于行拆分 + 关键词过滤，无法保证“真正语义摘要”。
3. **分类规则固定**：关键词映射写死在代码中，不支持自定义分类策略与权重。
4. **脱敏规则有限**：覆盖常见密钥/PII 模式；非常规格式可能漏检。
5. **仅支持本机路径**：默认路径是本机硬编码；跨机器使用需手动改配置。
6. **缺少错误诊断面板**：失败时仅提示信息，尚未提供日志与 UI 状态页。
7. **不处理附件/引用**：代码块、引用链接仅按纯文本处理。
8. **不做内容去重与聚合**：同会话多次导出可能产生语义重复的文章。
9. **无发布流程**：未集成 VS Code Marketplace 发布或 CI。

## 使用说明（建议按顺序）
1. **安装扩展**
	- 通过 VSIX 安装后，执行 `Developer: Reload Window`。
2. **设置扫描范围**
	- `copilotSummary.chatSessionGlobs` 指向 chatSessions。
3. **设置输出目录**
	- `copilotSummary.hexoOutputDir` 指向 Hexo 的 `_posts` 目录。
	- `copilotSummary.outputTarget` 设为 `markdown` 时使用 `copilotSummary.markdownOutputDir`。
4. **配置硅基流动（OpenAI 兼容）**
	- `copilotSummary.llmProvider`: `openai`
	- `copilotSummary.llmEndpoint`: `https://api.siliconflow.cn/v1/chat/completions`
	- `copilotSummary.llmModel`: `deepseek-ai/DeepSeek-V3`
	- `copilotSummary.llmApiKey`: 你的 API Key
5. **选择输出方式**
	- `copilotSummary.outputTarget`: `hexo` 或 `markdown`
6. **控制 LLM 范围**
	- `copilotSummary.llmScope`: `latest`（仅最新）或 `all`（全部）。
7. **执行导出**
	- 命令：`Copilot Summary: Export to Hexo`
8. **验证效果**
	- 文章 front matter 中 `summary_source` 为 `openai` 表示已走 API。
	- 若为 `heuristic`，说明 LLM 失败，查看开发者工具 Console 中 `[copilot-summary]` 日志。

## 配置项
- `copilotSummary.chatSessionGlobs`
- `copilotSummary.hexoOutputDir`
- `copilotSummary.markdownOutputDir`
- `copilotSummary.outputTarget` (hexo | markdown)
- `copilotSummary.lastCheckpointPath`
- `copilotSummary.useCheckpoint`
- `copilotSummary.llmProvider` (none | openai)
- `copilotSummary.llmScope` (none | latest | all)
- `copilotSummary.llmEndpoint`
- `copilotSummary.llmModel`
- `copilotSummary.llmApiKey`
- `copilotSummary.llmApiKeyEnv`

## 命令
- `Copilot Summary: Export to Hexo`
