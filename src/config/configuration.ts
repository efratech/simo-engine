import * as dotenv from 'dotenv';

dotenv.config();

export function configuration() {
  return {
    port: process.env.PORT,
    jwt: {
      secret: process.env.simo_JWT_SECRET,
      publicSecret: process.env.PUBLIC_JWT_SECRET,
    },
    ollama: {
      url: process.env.OLLAMA_URL || 'http://localhost:11434/api/chat',
      apiKey: process.env.OLLAMA_API_KEY,
      model: process.env.OLLAMA_MODEL,
    },
  };
}

export type Configuration = ReturnType<typeof configuration>;

export interface ToolRegistryEntry {
  tool: any;
  enabled: boolean;
  createdAt: Date;
}

declare global {
  namespace Express {
    interface Request {
      token?: string;
      decoded?: any;
    }
  }
}
