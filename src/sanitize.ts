import * as crypto from "crypto";

const REDACTION = "[REDACTED]";

const SECRET_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: "openai_key", pattern: /sk-[A-Za-z0-9\-_]+/g },
  { label: "aws_access_key", pattern: /AKIA[0-9A-Z]{16}/g },
  { label: "bearer", pattern: /Bearer\s+[A-Za-z0-9\-\._~\+\/=]+/gi },
];

const KEY_VALUE_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: "api_key", pattern: /(api[_-]?key\s*=\s*)([^\s"']+)/gi },
  { label: "token", pattern: /(token\s*=\s*)([^\s"']+)/gi },
  { label: "secret", pattern: /(secret\s*=\s*)([^\s"']+)/gi },
  { label: "password", pattern: /(password\s*=\s*)([^\s"']+)/gi },
  { label: "access_key", pattern: /(access[_-]?key\s*=\s*)([^\s"']+)/gi },
  { label: "refresh_token", pattern: /(refresh[_-]?token\s*=\s*)([^\s"']+)/gi },
];

const PII_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: "email", pattern: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
  { label: "phone_cn", pattern: /\b1[3-9]\d{9}\b/g },
  { label: "ipv4", pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
];

export function sanitize(text: string): string {
  let output = text;
  output = maskUrlParams(output);
  output = applyKeyValueMasks(output);
  for (const entry of SECRET_PATTERNS) {
    output = output.replace(entry.pattern, (match) => maskToken(match, entry.label));
  }
  for (const entry of PII_PATTERNS) {
    output = output.replace(entry.pattern, (match) => maskToken(match, entry.label));
  }
  return output;
}

function applyKeyValueMasks(text: string): string {
  let output = text;
  for (const entry of KEY_VALUE_PATTERNS) {
    output = output.replace(entry.pattern, (_match, prefix: string, value: string) => {
      return `${prefix}${maskToken(value, entry.label)}`;
    });
  }
  return output;
}

function maskUrlParams(text: string): string {
  return text.replace(/([?&](?:key|token|access_token|api_key|apikey|password)=)([^&#\s]+)/gi, (_m, prefix, value) => {
    return `${prefix}${maskToken(String(value), "url_param")}`;
  });
}

function maskToken(value: string, label: string): string {
  const hash = crypto.createHash("sha256").update(value).digest("hex").slice(0, 10);
  return `${REDACTION}:${label}:${hash}`;
}
