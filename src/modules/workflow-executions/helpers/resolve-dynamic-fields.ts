import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import { IoType } from 'src/common/constants/workflow';
import { PrismaService } from 'src/prisma/prisma.service';
import { Logger } from '@nestjs/common';

const logger = new Logger('resolveDynamicFields');

// A path segment: a key, array indexes, or both - `results`, `[0]`, `results[0][1]`
const PATH_SEGMENT = /^([^[\]]*)((?:\[\d+\])*)$/;

function readPathSegment(params: { source: any; segment: string }): {
  ok: boolean;
  value: any;
} {
  const { source, segment } = params;

  const match = segment.match(PATH_SEGMENT);
  if (!match) return { ok: false, value: undefined };

  const [, key, indexes] = match;
  let value = source;

  if (key) {
    if (typeof value !== 'object' || value === null || !(key in value)) {
      return { ok: false, value: undefined };
    }
    value = value[key];
  }

  for (const index of indexes.match(/\d+/g) ?? []) {
    if (!Array.isArray(value)) return { ok: false, value: undefined };
    value = value[Number(index)];
  }

  return { ok: true, value };
}

async function crossesSubProcessBoundary(
  service: { prisma: PrismaService },
  params: {
    token: WorkflowInstanceTokenWithInclude;
    bpmnStepId: string;
  },
): Promise<boolean> {
  const { token, bpmnStepId } = params;

  const currentScope =
    (token.workflowInstanceStep?.data as any)?.subProcessId ?? null;

  const targetStep = await service.prisma.workflowInstanceStep.findFirst({
    where: {
      workflowInstanceId: token.workflowInstanceId,
      workflowVersionStep: { bpmnStepId },
    },
    select: { data: true },
  });

  if (!targetStep) return false;

  const targetScope = (targetStep.data as any)?.subProcessId ?? null;

  return currentScope !== targetScope;
}

async function findLoopContextStepId(
  service: { prisma: PrismaService },
  params: { token: WorkflowInstanceTokenWithInclude },
): Promise<number | null> {
  const { token } = params;
  const ownStepId = token.workflowInstanceStepId ?? null;
  let stepData = token.workflowInstanceStep?.data as any;

  if (stepData?.multiInstance) return ownStepId;

  //guard against a malformed diagram pointing a sub-process chain at itself
  const seen = new Set<string>();

  while (stepData?.subProcessId && !seen.has(stepData.subProcessId)) {
    seen.add(stepData.subProcessId);

    const containerStep = await service.prisma.workflowInstanceStep.findFirst({
      where: {
        workflowInstanceId: token.workflowInstanceId,
        workflowVersionStep: { bpmnStepId: stepData.subProcessId },
      },
      select: { id: true, data: true },
    });

    if (!containerStep) break;

    const containerData = containerStep.data as any;
    if (containerData?.multiInstance) return containerStep.id;

    stepData = containerData;
  }

  return ownStepId;
}

export async function resolveDynamicFields(
  service: { prisma: PrismaService },
  params: {
    fields: Record<string, any>;
    token: WorkflowInstanceTokenWithInclude;
  },
) {
  const { fields, token } = params;
  const resolvedProperties = { ...fields };

  for (const key in resolvedProperties) {
    const value = resolvedProperties[key];

    if (typeof value === 'string' && value.includes('$')) {
      resolvedProperties[key] = await resolveStringWithPlaceholders(service, {
        value: value,
        token: token,
      });
    } else if (Array.isArray(value)) {
      resolvedProperties[key] = await Promise.all(
        value.map((item) =>
          typeof item === 'object' && item !== null
            ? resolveDynamicFields(service, {
                fields: item,
                token: token,
              })
            : item,
        ),
      );
    } else if (typeof value === 'object' && value !== null) {
      resolvedProperties[key] = await resolveDynamicFields(service, {
        fields: value,
        token: token,
      });
    }
  }

  const unresolved = collectUnresolvedPlaceholders({
    fields: resolvedProperties,
  });
  if (unresolved.length > 0) {
    throw new Error(`Unresolved fields: ${unresolved.join(', ')}`);
  }

  return resolvedProperties;
}

function collectUnresolvedPlaceholders(params: {
  fields: Record<string, any>;
  prefix?: string;
}): string[] {
  const { fields, prefix = '' } = params;

  const unresolved: string[] = [];
  for (const key in fields) {
    const value = fields[key];
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string' && value.includes('$')) {
      unresolved.push(fullKey);
    } else if (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value)
    ) {
      unresolved.push(
        ...collectUnresolvedPlaceholders({ fields: value, prefix: fullKey }),
      );
    }
  }
  return unresolved;
}

async function resolveStringWithPlaceholders(
  service: { prisma: PrismaService },
  params: {
    value: string;
    token: WorkflowInstanceTokenWithInclude;
  },
): Promise<any> {
  const { value, token } = params;
  //segments may carry array indexes: $Step.output.results[0].name
  const placeholderRegex =
    /\$([a-zA-Z_][a-zA-Z0-9_-]*(?:\[\d+\])*(?:\.[a-zA-Z_][a-zA-Z0-9_-]*(?:\[\d+\])*)*)/g;
  let resolvedString = value;
  const matches = [...value.matchAll(placeholderRegex)];

  // If the entire string is just one placeholder (to preserve non-string types like objects/booleans)
  if (matches.length === 1 && matches[0][0] === value) {
    return await resolveDynamicValue(service, {
      value: matches[0][0],
      token: token,
    });
  }

  for (const match of matches) {
    const fullPlaceholder = match[0];
    const resolvedValue = await resolveDynamicValue(service, {
      value: fullPlaceholder,
      token: token,
    });

    const replacement =
      resolvedValue === null
        ? 'null'
        : resolvedValue === undefined
          ? ''
          : String(resolvedValue);

    resolvedString = resolvedString.replace(fullPlaceholder, replacement);
  }

  return resolvedString;
}

export async function resolveDynamicValue(
  service: { prisma: PrismaService },
  params: {
    value: string;
    token: WorkflowInstanceTokenWithInclude;
  },
): Promise<any> {
  const { value, token } = params;
  try {
    const path = value.substring(1).split('.');
    const bpmnStepId = path[0];
    const ioRaw = path[1]?.toLowerCase();

    // ==========================================
    // MULTI-INSTANCE LOOP VARIABLE ($loop.<inputElement> / $loop.index)
    // ==========================================
    // The current iteration's context (the element item + index) is written on
    // the token's latest INPUT activity at the step it's parked at, under
    // `data.loop`, by the multi-instance service.
    if (bpmnStepId === 'loop') {
      const loopStepId = await findLoopContextStepId(service, { token });

      const isOwnStep = loopStepId === token.workflowInstanceStepId;

      const loopActivity =
        await service.prisma.workflowInstanceActivity.findFirst({
          where: {
            workflowInstanceId: token.workflowInstanceId,
            workflowInstanceStepId: loopStepId ?? undefined,
            ...(isOwnStep && { workflowInstanceTokenId: token.id }),
            io: IoType.INPUT,
          },
          orderBy: { createdAt: 'desc' },
        });

      let result: any = (loopActivity?.data as any)?.loop;
      for (const segment of path.slice(1)) {
        const read = readPathSegment({ source: result, segment });
        if (!read.ok) return undefined;
        result = read.value;
      }
      return result;
    }

    // ==========================================
    // ATTEMPT RESOLUTION VIA WORKFLOW ACTIVITY (IO)
    // ==========================================
    let hasResolvedFromActivity = false;
    let activityResult: any = undefined;

    if (ioRaw === 'input' || ioRaw === 'output') {
      const ioType = ioRaw === 'input' ? IoType.INPUT : IoType.OUTPUT;
      const activityPropertyPath = path.slice(2);

      const crossesSubProcess = await crossesSubProcessBoundary(service, {
        token,
        bpmnStepId,
      });

      try {
        const activity =
          await service.prisma.workflowInstanceActivity.findFirst({
            where: {
              workflowInstanceId: token.workflowInstanceId,
              io: ioType,
              ...(token.code &&
                !crossesSubProcess && {
                  workflowInstanceToken: { code: token.code },
                }),
              workflowInstanceStep: {
                workflowVersionStep: { bpmnStepId },
              },
            },
            orderBy: { createdAt: 'desc' },
          });

        if (activity && activity.data) {
          let tempResult = activity.data;
          let canTraverse = true;

          for (const segment of activityPropertyPath) {
            const read = readPathSegment({ source: tempResult, segment });

            if (!read.ok) {
              canTraverse = false;
              break;
            }

            tempResult = read.value;
          }

          if (canTraverse) {
            hasResolvedFromActivity = true;
            activityResult = tempResult;
          }
        }
      } catch (activityError: any) {
        logger.error(
          ` Failed to resolve activity for placeholder "${value}": ${activityError.message}`,
        );
      }
    }

    if (hasResolvedFromActivity) {
      if (activityResult === null || activityResult === 'null') return null;
      if (activityResult === undefined || activityResult === 'undefined')
        return undefined;
      return activityResult;
    }

    // ==========================================
    // FALLBACK TO STEP EXECUTIONS ARRAY
    // ==========================================
    const executionPropertyPath = path.slice(1);
    const bpmnStep = await service.prisma.workflowInstanceStep.findMany({
      where: {
        workflowInstanceId: token.workflowInstanceId,
        workflowVersionStep: { bpmnStepId },
      },
      include: {
        workflowVersionStep: {
          select: { bpmnStepId: true },
        },
      },
    });

    //@ts-ignore
    const lastExecution = bpmnStep?.[0]?.data?.executions?.slice(-1)?.[0];

    if (!lastExecution) return value;

    // Traverse the executions property path
    let result = lastExecution;
    for (const segment of executionPropertyPath) {
      const read = readPathSegment({ source: result, segment });
      if (!read.ok) return undefined;
      result = read.value;
    }

    if (result === null || result === 'null') return null;
    if (result === undefined || result === 'undefined') return undefined;

    return result;
  } catch (error: any) {
    logger.error(
      `Failed to resolve dynamic value "${value}": ${error.message}`,
    );
    return value;
  }
}
