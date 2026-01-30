# Copilot Summary

将本地 Copilot Chat 会话增量导出为 Hexo Markdown。

## 1.0 版本范围
- 读取本地 chatSessions JSON（workspaceStorage）
- checkpoint 增量处理
- 脱敏（常见密钥模式）
- 关键词分类与标签
- 输出 Hexo Front Matter + Markdown
- 文件名基于关键词 slug

## 已知局限性（1.0）
1. **解析依赖当前 JSON 结构**：仅覆盖已观察到的 `requests/message/response` 结构；若 VS Code 内部格式变更，可能解析失败。
2. **摘要质量为启发式**：基于行拆分 + 关键词过滤，无法保证“真正语义摘要”。
3. **分类规则固定**：关键词映射写死在代码中，不支持自定义分类策略与权重。
4. **脱敏规则有限**：仅覆盖常见 token/密钥格式；非常规格式可能漏检。
5. **仅支持本机路径**：默认路径是本机硬编码；跨机器使用需手动改配置。
6. **缺少错误诊断面板**：失败时仅提示信息，尚未提供日志与 UI 状态页。
7. **不处理附件/引用**：代码块、引用链接仅按纯文本处理。
8. **不做内容去重与聚合**：同会话多次导出可能产生语义重复的文章。
9. **无发布流程**：未集成 VS Code Marketplace 发布或 CI。

## 配置项
- `copilotSummary.chatSessionGlobs`
- `copilotSummary.hexoOutputDir`
- `copilotSummary.lastCheckpointPath`

## 命令
- `Copilot Summary: Export to Hexo`
