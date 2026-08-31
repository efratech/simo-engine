import {
  IsArray,
  IsNotEmpty,
  IsString,
  IsObject,
  IsOptional,
} from 'class-validator';

export class CreateToolDto {
  @IsOptional()
  id?: number;

  @IsNotEmpty()
  @IsString()
  name!: string;

  @IsNotEmpty()
  @IsString()
  module!: string;

  @IsOptional()
  @IsArray()
  aliases?: string[];

  @IsOptional()
  @IsArray()
  moduleAliases?: string[];

  @IsNotEmpty()
  @IsString()
  description!: string;

  @IsNotEmpty()
  @IsObject()
  parameters!: Record<
    string,
    {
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
  >;

  /** The API route to call, e.g. "/api/documents" or "/api/documents/:id" */
  @IsNotEmpty()
  @IsString()
  route!: string;

  /** HTTP method: GET, POST, PUT, DELETE (default: GET for get_, POST for create_, etc.) */
  @IsOptional()
  @IsString()
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';

  /**
   * Optional: the parameter name that holds the resource ID.
   * If set, its value will replace ":id" in the route and be removed from the body/query.
   * e.g. idParam: "documentId" → route "/api/documents/:id" becomes "/api/documents/5"
   */
  @IsOptional()
  @IsString()
  idParam?: string;

  /**
   * Optional: default parameters to always include in the request (merged before user params).
   * User-provided params override these defaults.
   * e.g. { "page": 1, "rowsPerPage": 10, "paginated": false }
   */
  @IsOptional()
  @IsObject()
  defaultParams?: Record<string, any>;

  /**
   * Optional: request body format for POST/PUT tools.
   * Defaults to JSON.
   */
  @IsOptional()
  @IsString()
  requestFormat?: 'json' | 'form-url-encoded';

  /**
   * Optional: URL pattern for frontend navigation links in AI responses.
   * Use {id} as placeholder for the item ID.
   * e.g. "/projects/{id}" → "/projects/5"
   *      "/tasks?taskId={id}" → "/tasks?taskId=5"
   */
  @IsOptional()
  @IsString()
  linkPattern?: string;
}

export class DeleteToolDto {
  @IsNotEmpty()
  @IsString()
  name!: string;
}
