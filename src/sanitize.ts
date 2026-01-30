const REDACTION = "***REDACTED***";

const SECRET_PATTERNS: RegExp[] = [
  /sk-[A-Za-z0-9\-_]+/g,
  /AKIA[0-9A-Z]{16}/g,
  /Bearer\s+[A-Za-z0-9\-\._~\+\/=]+/gi,
  /api_key\s*=\s*[^\s"']+/gi,
  /apikey\s*=\s*[^\s"']+/gi,
  /apiKey\s*=\s*[^\s"']+/g,
  /token\s*=\s*[^\s"']+/gi,
];

export function sanitize(text: string): string {
  let output = text;
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, REDACTION);
  }
  return output;
}
