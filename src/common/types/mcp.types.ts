/**
 * Tool Registry Interface
 */
export interface ToolParameter {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'file';
  required: boolean;
  description: string;
  allowedValues?: Array<string | number | boolean>;
  valueAliases?: Record<string, string | number | boolean>;
  lookup?: {
    tool?: string;
    queryParam?: string;
    resultPath?: string;
    labelPath?: string;
    label?: string;
    queryValue?: string;
    paginated?: boolean;
  };
}

export interface ToolDefinition {
  name: string;
  module: string | null;
  aliases?: string[];
  moduleAliases?: string[];
  description: string;
  parameters: Record<string, ToolParameter>;
  handler: (params: any, token: string) => Promise<any>;
  route?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  idParam?: string;
  defaultParams?: Record<string, any>;
  requestFormat?: 'json' | 'form-url-encoded';
  /** Frontend link pattern for AI response links. Use {id} as placeholder. e.g. "/projects/{id}" or "/tasks?taskId={id}" */
  linkPattern?: string;
}

export interface ToolResult {
  status: 'success' | 'error';
  data?: any;
  error?: string;
  message?: string;
}

export interface ToolRegistryEntry {
  tool: ToolDefinition;
  enabled: boolean;
  createdAt: Date;
}

/**
 * API Response Types
 */
export interface ApiResponse<T = any> {
  statusCode: number;
  message: string;
  data?: T;
  error?: any;
  timestamp?: string;
}

/**
 * Pagination
 */
export interface PaginationParams {
  page?: number;
  rowsPerPage?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  totalCount: number;
  page: number;
  rowsPerPage: number;
  totalPages: number;
}

/**
 * Request/Response decorator types
 */
export interface IRequest extends Request {
  token?: string;
  decoded?: any;
}
