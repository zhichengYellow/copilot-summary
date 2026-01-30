import { ClassificationResult } from "./types";

const KEYWORD_MAP: Array<{
  keywords: RegExp;
  tags: string[];
  categories: string[];
}> = [
  { keywords: /Java|JVM|SpringCloud|SpringBoot|Spring/i, tags: ["Backend", "Java"], categories: ["Backend", "Java"] },
  { keywords: /MySQL|PostgreSQL|Redis|MongoDB/i, tags: ["Backend", "Database"], categories: ["Backend", "Database"] },
  { keywords: /Docker|Kubernetes|K8s|Helm/i, tags: ["DevOps", "Container"], categories: ["DevOps", "Container"] },
  { keywords: /CI\/CD|GitHub Actions|Jenkins/i, tags: ["DevOps", "CI-CD"], categories: ["DevOps", "CI-CD"] },
  { keywords: /API|REST|GraphQL/i, tags: ["Backend", "API"], categories: ["Backend", "API"] },
  { keywords: /VSCode|插件|Extension/i, tags: ["Tools", "VSCode"], categories: ["Tools", "VSCode"] },
  { keywords: /Copilot|Agent|LLM|RAG|Embedding/i, tags: ["AI", "Agent"], categories: ["AI", "Agent"] },
  { keywords: /Linux|Bash|Shell/i, tags: ["DevOps", "Linux"], categories: ["DevOps", "Linux"] },
  { keywords: /Python|FastAPI/i, tags: ["Backend", "Python"], categories: ["Backend", "Python"] },
  { keywords: /监控|Prometheus|Grafana|ELK/i, tags: ["DevOps", "Observability"], categories: ["DevOps", "Observability"] },
];

export function classify(text: string): ClassificationResult {
  const tags: string[] = [];
  const categories: string[] = [];

  for (const rule of KEYWORD_MAP) {
    if (rule.keywords.test(text)) {
      for (const tag of rule.tags) {
        if (!tags.includes(tag)) {
          tags.push(tag);
        }
      }
      for (const category of rule.categories) {
        if (!categories.includes(category)) {
          categories.push(category);
        }
      }
    }
  }

  if (categories.length === 0) {
    categories.push("Agent", "Summary");
  }

  return {
    tags: tags.length ? tags : ["Agent", "Summary"],
    categories: categories.slice(0, 2),
  };
}
