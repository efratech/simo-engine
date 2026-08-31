import { Injectable } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import { sanitizeParams } from 'src/common/helpers/datetime.helper';
import { ToolDefinition, ToolResult } from 'src/common/types/mcp.types';

@Injectable()
export class ToolService {
  private client: AxiosInstance = axios.create();

  private authHeaders(token: string) {
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  }

  async executeTool(
    tool: ToolDefinition,
    params: any,
    token: string,
  ): Promise<ToolResult> {
    try {
      const cleanParams = sanitizeParams(params);
      const result = await tool.handler(cleanParams, token);
      return {
        status: 'success',
        data: result,
      };
    } catch (error: any) {
      return {
        status: 'error',
        error: error.message || 'Tool execution failed',
      };
    }
  }

  async makeAuthenticatedRequest(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    data: any = null,
    token: string,
  ) {
    try {
      const config = {
        method,
        url,
        headers: this.authHeaders(token),
        data,
      };
      const response = await this.client(config);
      return response.data;
    } catch (error: any) {
      throw new Error(`API call failed: ${error.message}`);
    }
  }
}
