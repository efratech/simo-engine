import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import { IoType, MultiInstanceDecision } from 'src/common/constants/workflow';
import { MultiInstanceConfig } from 'src/modules/workflow-definitions/types/bpmn-parser.types';
import { resolveDynamicValue } from '../helpers/resolve-dynamic-fields';
import { evaluateCondition } from '../helpers/evaluate-condition';
import { WorkflowStepService } from './workflow-step.service';

type MiStep = { id: number; data: any };

enum CollectionMode {
  Items = 'items',
  Entries = 'entries',
  Flatten = 'flatten',
}

@Injectable()
export class MultiInstanceService {
  private readonly logger = new Logger(MultiInstanceService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
  ) {}

  async startIteration(params: {
    token: WorkflowInstanceTokenWithInclude;
    step: MiStep;
  }): Promise<boolean> {
    const { token, step } = params;
    const config = step.data?.multiInstance as MultiInstanceConfig | undefined;
    if (!config) return true;

    const collection = await this.resolveCollection(config, token);
    const total = collection.length;
    const index = await this.countIterations(token, step.id);

    // Empty collection: execute the step by exiting immediately with an empty result
    if (total === 0) {
      const outputKey = config.outputCollection || 'results';
      await this.workflowStepService.exitStep({
        token,
        data: { output: { [outputKey]: [] } },
      });
      return false;
    }

    // finished all iterations is MOVING and gets routed through the workflow controller
    if (index >= total) return false;

    await this.injectLoopContext({
      token,
      stepId: step.id,
      item: collection[index],
      index,
      total,
      config,
      collection,
    });
    return true;
  }

  async exitIteration(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<MultiInstanceDecision> {
    const { token } = params;
    const step = token.workflowInstanceStep;
    if (!step) return MultiInstanceDecision.Done;
    const config = (step.data as any)?.multiInstance as
      | MultiInstanceConfig
      | undefined;
    if (!config) return MultiInstanceDecision.Done;

    const collection = await this.resolveCollection(config, token);
    const total = collection.length;

    if (total === 0) return MultiInstanceDecision.Done;

    await this.captureIterationResult({
      token,
      stepId: step.id,
      config,
    });
    const index = await this.countIterations(token, step.id);

    const done =
      index >= total ||
      (!!config.completionCondition &&
        (await evaluateCondition(
          { prisma: this.prisma },
          { condition: config.completionCondition, token },
        )));

    return done
      ? MultiInstanceDecision.Done
      : MultiInstanceDecision.NextIteration;
  }

  private async resolveCollection(
    config: MultiInstanceConfig,
    token: WorkflowInstanceTokenWithInclude,
  ): Promise<any[]> {
    const raw = config.inputCollection;
    if (!raw) return [];

    //a literal array is already parsed at extraction
    if (Array.isArray(raw)) return raw;

    // Literal JSON array typed straight into the field
    const trimmed = typeof raw === 'string' ? raw.trim() : raw;
    if (typeof trimmed === 'string' && trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }

    const { ref, mode } = this.parseCollectionMarker(trimmed as string);

    const value = await resolveDynamicValue(
      { prisma: this.prisma },
      { value: ref, token },
    );

    return this.toCollection(value, mode);
  }

  // `[*]` iterates an object's entries, `[**]` flattens arrays at any depth.
  // No marker means the resolved value is taken as it comes.
  private parseCollectionMarker(raw: string): {
    ref: string;
    mode: CollectionMode;
  } {
    if (raw.endsWith('[**]')) {
      return { ref: raw.slice(0, -4), mode: CollectionMode.Flatten };
    }
    if (raw.endsWith('[*]')) {
      return { ref: raw.slice(0, -3), mode: CollectionMode.Entries };
    }
    return { ref: raw, mode: CollectionMode.Items };
  }

  private toCollection(value: any, mode: CollectionMode): any[] {
    // a reference that resolves nowhere runs no iterations, running the body
    if (value === null || value === undefined) return [];

    const isObject = typeof value === 'object' && !Array.isArray(value);

    if (mode === CollectionMode.Flatten) {
      return this.flattenDeep(isObject ? Object.values(value) : value);
    }

    if (Array.isArray(value)) return value;

    if (!isObject) return [value];

    if (mode === CollectionMode.Entries) {
      return Object.entries(value).map(([key, entry]) => ({
        key,
        value: entry,
      }));
    }

    // an object with no marker is a single item
    return [value];
  }

  private flattenDeep(value: any): any[] {
    if (Array.isArray(value)) {
      return value.flatMap((entry) => this.flattenDeep(entry));
    }
    if (value === null || value === undefined) return [];
    return [value];
  }

  //completed iterations = OUTPUT activities for this step + token.
  private async countIterations(
    token: WorkflowInstanceTokenWithInclude,
    stepId: number,
  ): Promise<number> {
    return this.prisma.workflowInstanceActivity.count({
      where: {
        workflowInstanceStepId: stepId,
        workflowInstanceTokenId: token.id,
        io: IoType.OUTPUT,
      },
    });
  }

  //Write the current item + index and the resolved loop config onto the
  //iteration's INPUT activity.
  private async injectLoopContext(params: {
    token: WorkflowInstanceTokenWithInclude;
    stepId: number;
    item: any;
    index: number;
    total: number;
    config: MultiInstanceConfig;
    collection: any[];
  }): Promise<void> {
    const { token, stepId, item, index, total, config, collection } = params;
    const input = await this.prisma.workflowInstanceActivity.findFirst({
      where: {
        workflowInstanceStepId: stepId,
        workflowInstanceTokenId: token.id,
        io: IoType.INPUT,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!input) return;

    const resolvedMultiInstance: Record<string, any> = {
      ...config,
      inputCollection: collection,
    };

    await this.prisma.workflowInstanceActivity.update({
      where: { id: input.id },
      data: {
        data: {
          ...((input.data as object) ?? {}),
          // `total` = collection size, so the view shows "index of total" and
          // conditions can use `$loop.total`
          //inputElement is optional: an unnamed loop item is reachable as $loop.item
          loop: { [config.inputElement || 'item']: item, index, total },
          multiInstance: resolvedMultiInstance,
        },
      },
    });
  }

  private buildOutputRef(config: MultiInstanceConfig): string | undefined {
    const { outputElement } = config;
    if (!outputElement) return undefined;
    if (outputElement.startsWith('$')) return outputElement;

    const item = config.inputElement || 'item';
    const alreadyRooted =
      outputElement === item || outputElement.startsWith(`${item}.`);

    return `$loop.${alreadyRooted ? outputElement : `${item}.${outputElement}`}`;
  }

  private async captureIterationResult(params: {
    token: WorkflowInstanceTokenWithInclude;
    stepId: number;
    config: MultiInstanceConfig;
  }): Promise<void> {
    const { token, stepId, config } = params;
    const outputs = await this.prisma.workflowInstanceActivity.findMany({
      where: {
        workflowInstanceStepId: stepId,
        workflowInstanceTokenId: token.id,
        io: IoType.OUTPUT,
      },
      orderBy: { createdAt: 'asc' },
    });
    if (outputs.length === 0) return;

    const current = outputs[outputs.length - 1];
    if ((current.data as any)?.loopResult !== undefined) return; // idempotent

    const outputRef = this.buildOutputRef(config);

    const loopResult = outputRef
      ? ((await resolveDynamicValue(
          { prisma: this.prisma },
          { value: outputRef, token },
        )) ?? null)
      : current.data;

    const outputKey = config.outputCollection || 'results';
    const prior = outputs
      .slice(0, -1)
      .map((o) => (o.data as any)?.loopResult ?? null);
    const collected = [...prior, loopResult];

    // completionCondition is a post-check, its evaluated result is an exit time
    const completionCondition = config.completionCondition
      ? await evaluateCondition(
          { prisma: this.prisma },
          { condition: config.completionCondition, token },
        )
      : undefined;

    // the OUTPUT carries this iteration's contribution + the running collection.
    await this.prisma.workflowInstanceActivity.update({
      where: { id: current.id },
      data: {
        data: {
          ...((current.data as object) ?? {}),
          loopResult,
          [outputKey]: collected,
          ...(completionCondition !== undefined && { completionCondition }),
        },
      },
    });
  }
}
