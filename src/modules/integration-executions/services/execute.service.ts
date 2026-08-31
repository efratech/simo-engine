import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ExecuteDto } from '../../integration-executions/dto/execute.dto';
import { transpileModule, ModuleKind, ScriptTarget } from 'typescript';
import { Script } from 'vm';
import { createRequire } from 'module';
import decrypt from 'src/common/helpers/decrypt';
import { getAccessTokenWithRefresh } from 'src/common/helpers/getAccessTokenWithRefresh';
import { join } from 'path';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';

const dynamicRequire = createRequire(
  join(process.cwd(), 'dynamic_modules/package.json'),
);
const ACTION_EXECUTION_TIMEOUT_MS = 300000;

@Injectable()
export class ExecuteService {
  constructor(
    private prisma: PrismaService,
    public apiJwt: ApiJwtService,
  ) {}

  async execute(dto: ExecuteDto, userId: number) {
    const { actionId, connectionUuid, parameters } = dto;

    if (!this.prisma) {
      throw new Error('Database connection not available');
    }

    const action = await this.prisma.integrationAction.findUnique({
      where: { id: parseInt(actionId) },
    });

    if (!action) throw new NotFoundException(`Action ${actionId} not found`);

    const connection = await this.prisma.integrationConnection.findUnique({
      where: { uuid: connectionUuid },
      include: { integration: true },
    });
    if (!connection) {
      throw new NotFoundException(`Connection ${connectionUuid} not found`);
    }

    const integration = connection.integration;

    if (!integration) {
      throw new NotFoundException(
        `Integration not found for ${connectionUuid}`,
      );
    }

    const sourceTs = action.script;
    if (!sourceTs) throw new BadRequestException('No script found in action');

    const transpiled = transpileModule(sourceTs, {
      compilerOptions: {
        target: ScriptTarget.ES2020,
        module: ModuleKind.CommonJS,
        esModuleInterop: true,
      },
      reportDiagnostics: true,
    });
    const jsCode = transpiled.outputText;

    const logs: string[] = [];
    const mockConsole = {
      log: (...a: any[]) => logs.push(a.map(String).join(' ')),
      error: (...a: any[]) => logs.push(`ERROR: ${a.map(String).join(' ')}`),
      warn: (...a: any[]) => logs.push(`WARN: ${a.map(String).join(' ')}`),
    };

    const moduleShim = { exports: {} as any };

    const prismaProxy = new Proxy(this.prisma, {
      get(target, prop) {
        const value = (target as any)[prop];
        if (typeof value === 'function') {
          return value.bind(target);
        }
        if (typeof value === 'object' && value !== null) {
          return new Proxy(value, {
            get(subTarget, subProp) {
              const subValue = (subTarget as any)[subProp];
              if (typeof subValue === 'function') {
                return subValue.bind(subTarget);
              }
              return subValue;
            },
          });
        }
        return value;
      },
    });

    const sandbox = {
      console: mockConsole,
      require: dynamicRequire,
      module: moduleShim,
      exports: moduleShim.exports,
      __dirname: '/',
      __filename: '/action.js',
      parameters: parameters || {},
      connectionUuid,

      prisma: prismaProxy,
      getAccessTokenWithRefresh: (uuid: string) =>
        getAccessTokenWithRefresh(this.prisma, uuid),
      decrypt,
      Buffer,
    };

    let execError = '';
    let returnValue: any = undefined;
    const startTime = new Date();

    try {
      const asyncWrapper = `
        (async function() {
          ${jsCode}
        })();
      `;
      const script = new Script(asyncWrapper, { filename: action.name });
      const execPromise = script.runInNewContext(sandbox, { timeout: 10000 });

      if (execPromise && typeof execPromise.then === 'function') {
        let timeoutId: ReturnType<typeof setTimeout>;
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () =>
              reject(
                new Error(
                  `Action execution timed out after ${ACTION_EXECUTION_TIMEOUT_MS}ms`,
                ),
              ),
            ACTION_EXECUTION_TIMEOUT_MS,
          );
        });

        try {
          returnValue = await Promise.race([execPromise, timeoutPromise]);
        } finally {
          clearTimeout(timeoutId!);
        }
      } else {
        returnValue = execPromise;
      }
    } catch (e: any) {
      execError = e?.message || String(e);
    }

    const endTime = new Date();
    const status = execError ? 0 : 1;
    const duration = Math.max(
      1,
      Math.round((endTime.getTime() - startTime.getTime()) / 1000),
    );

    const payload = {
      productCode: parameters?.productCode,
      batchNumber: parameters?.batchNumber,
      expiryDate: parameters?.expiryDate,
      serialNumber: parameters?.serialNumber,
    };

    await this.prisma.integrationHistory.create({
      data: {
        integrationName: integration.name,
        connectionName: connection.uuid,
        actionName: action.name,
        dateTime: startTime,
        duration,
        status,
        request: payload,
        data: returnValue || {},
        integrationId: integration.id,
        connectionId: connection.id,
        integrationActionId: action.id,
        createdAt: startTime,
        userId: parameters?.userId,
      } as any,
    });

    return {
      success: !execError,
      logs,
      error: execError,
      returnValue,
    };
  }
}
