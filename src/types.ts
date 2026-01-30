export interface ChatMessage {
  role?: string;
  content: string;
  createdAt?: string | number;
}

export interface ChatSession {
  id?: string;
  createdAt?: string | number;
  updatedAt?: string | number;
  messages: ChatMessage[];
  sourceFile: string;
}

export interface Checkpoint {
  lastProcessedAt: number;
}

export interface ClassificationResult {
  tags: string[];
  categories: string[];
}
