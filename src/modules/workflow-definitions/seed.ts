import { PrismaClient } from '.prisma/client/default';
// import * as fs from 'fs';
// import * as path from 'path';
import { createBpmnModdle } from '../../common/bpmn/bpmn-moddle';
import {
  WorkflowInstanceTokenStatus,
  WorkflowEventType,
} from '../../common/constants/workflow';

const GROUP_CODE: Record<string, string> = {
  Task: '76a1bc1f',
  Approval: '69831a7f',
  Signature: '021af98a',
};

const ACTION_CODE: Record<string, string> = {
  Task: '1af60a0a',
  Approval: '13d5523f',
  Signature: '14e6634g',
};

const RESPONSIBLE_TYPE: Record<string, number> = {
  user: 3,
  department: 1,
  position: 2,
};

export async function migrateUserTask(prisma: PrismaClient) {
  // Builds correct version step data from a parsed moddle UserTask element.
  function buildStepDataFromElement(
    el: any,
    incoming: string[],
    outgoing: string[],
  ): any | null {
    const type: string | undefined = el['type']; // old: taskParameters:type

    if (type) {
      // OLD FORMAT
      const groupCode = GROUP_CODE[type];
      const actionCode = ACTION_CODE[type];
      if (!groupCode || !actionCode) return null;

      const responsibleTypeRaw: string | undefined = el['responsibleType'];
      const responsibleType = responsibleTypeRaw
        ? (RESPONSIBLE_TYPE[responsibleTypeRaw.toLowerCase()] ??
          parseInt(responsibleTypeRaw, 10))
        : undefined;

      const actionFields: Record<string, any> = {};
      if (responsibleType != null)
        actionFields.responsibleType = responsibleType;
      if (el['responsibleUserId'] != null)
        actionFields.responsibleUserId = Number(el['responsibleUserId']);
      if (el['responsibleDepartmentId'] != null)
        actionFields.responsibleDepartmentId = Number(
          el['responsibleDepartmentId'],
        );
      if (el['responsiblePositionId'] != null)
        actionFields.responsiblePositionId = Number(
          el['responsiblePositionId'],
        );

      const reference: Record<string, any> = {};
      if (el['defaultNotification'] != null)
        reference.defaultNotification =
          el['defaultNotification'] === 'true' ||
          el['defaultNotification'] === true;
      if (el['refCode'] != null) reference.refCode = el['refCode'];
      if (el['refUuid'] != null) reference.refUuid = el['refUuid'];

      return {
        groupCode,
        actionCode,
        actionFields,
        reference,
        incoming,
        outgoing,
      };
    }

    // // NEW FORMAT
    // const groupCode: string | undefined = el['groupCode']; // new: action:groupCode
    // if (!groupCode) return null;

    // const actionCode: string = el['actionCode'] ?? '';

    // const actionFieldsRaw = el['actionFields'];
    // let actionFields: Record<string, any> = {};
    // if (typeof actionFieldsRaw === 'string') {
    //   try { actionFields = JSON.parse(actionFieldsRaw); } catch {}
    // } else if (actionFieldsRaw && typeof actionFieldsRaw === 'object') {
    //   actionFields = actionFieldsRaw;
    // }

    // const referenceRaw = el['reference'];
    // let reference: Record<string, any> = {};
    // if (typeof referenceRaw === 'string') {
    //   try { reference = JSON.parse(referenceRaw); } catch {}
    // } else if (referenceRaw && typeof referenceRaw === 'object') {
    //   reference = referenceRaw;
    // }

    // return { data: actionFields, groupCode, actionCode, actionFields, reference, incoming, outgoing };
    return null;
  }

  const moddle = createBpmnModdle();

  async function migrateXml(xml: string): Promise<string> {
    // @ts-ignore
    const { rootElement } = await moddle.fromXML(xml);

    const process = rootElement.rootElements?.find(
      (el: any) => el.$type === 'bpmn:Process',
    );
    if (!process) return xml;

    const allElements: any[] = [];
    function collect(el: any) {
      if (!el || typeof el !== 'object') return;
      if (el.$type === 'bpmn:UserTask') allElements.push(el);
      for (const key of Object.keys(el)) {
        const val = el[key];
        if (Array.isArray(val)) val.forEach(collect);
      }
    }
    collect(process);

    let changed = false;
    for (const el of allElements) {
      const type: string | undefined = el['type']; // taskParameters:type
      if (!type) continue; // already migrated

      const groupCode = GROUP_CODE[type];
      const actionCode = ACTION_CODE[type];
      if (!groupCode || !actionCode) continue;

      const responsibleTypeRaw: string | undefined = el['responsibleType'];
      const responsibleType = responsibleTypeRaw
        ? (RESPONSIBLE_TYPE[responsibleTypeRaw.toLowerCase()] ??
          parseInt(responsibleTypeRaw, 10))
        : undefined;

      const actionFields: Record<string, any> = {};
      if (responsibleType != null)
        actionFields.responsibleType = responsibleType;
      if (el['responsibleUserId'] != null)
        actionFields.responsibleUserId = Number(el['responsibleUserId']);
      if (el['responsibleDepartmentId'] != null)
        actionFields.responsibleDepartmentId = Number(
          el['responsibleDepartmentId'],
        );
      if (el['responsiblePositionId'] != null)
        actionFields.responsiblePositionId = Number(
          el['responsiblePositionId'],
        );

      const reference: Record<string, any> = {};
      if (el['defaultNotification'] != null)
        reference.defaultNotification =
          el['defaultNotification'] === 'true' ||
          el['defaultNotification'] === true;
      if (el['refCode'] != null) reference.refCode = el['refCode'];
      if (el['refUuid'] != null) reference.refUuid = el['refUuid'];

      // Set new attributes
      el['groupCode'] = groupCode;
      el['actionCode'] = actionCode;
      el['actionFields'] = JSON.stringify(actionFields);
      el['reference'] = JSON.stringify(reference);

      // Clear old attributes
      delete el['type'];
      delete el['responsibleType'];
      delete el['responsibleUserId'];
      delete el['responsibleDepartmentId'];
      delete el['responsiblePositionId'];
      delete el['refCode'];
      delete el['refUuid'];
      delete el['defaultNotification'];

      changed = true;
    }

    if (!changed) return xml;

    // @ts-ignore
    const { xml: newXml } = await moddle.toXML(rootElement, { format: true });
    return newXml;
  }

  const report: {
    updatedFiles: {
      workflowFile: { id: number; name: string; version: number };
      workflow: { id: number; name: string };
    }[];
    migratedSteps: {
      workflowVersionStepId: number;
      bpmnStepId: string;
      instanceStepsUpdated: number;
      workflow: { id: number; name: string };
      version: number;
      versionStep: {
        dataBefore: any;
        dataAfter: any;
      };
      instanceSteps: {
        id: number;
        dataBefore: any;
        dataAfter: any;
      }[];
    }[];
  } = { updatedFiles: [], migratedSteps: [] };

  // Find all workflows
  const workflows = await prisma.workflow.findMany({
    select: { id: true, name: true },
  });

  for (const workflow of workflows) {
    // Migrate WorkflowFile XML — all versions
    const allVersions = await prisma.workflowVersion.findMany({
      where: { workflowId: workflow.id },
      include: { workflowFile: true },
      orderBy: { version: 'asc' },
    });

    for (const version of allVersions) {
      if (!version.workflowFile) continue;

      const migratedXml = await migrateXml(version.workflowFile.content);
      if (migratedXml !== version.workflowFile.content) {
        await prisma.workflowFile.update({
          where: { id: version.workflowFile.id },
          data: { content: migratedXml },
        });
        report.updatedFiles.push({
          workflowFile: {
            id: version.workflowFile.id,
            name: version.workflowFile.name,
            version: version.version,
          },
          workflow: { id: workflow.id, name: workflow.name },
        });
      }
    }

    //extract step data from XML for ALL versions (source of truth)
    for (const version of allVersions) {
      if (!version.workflowFile) continue;

      // @ts-ignore
      const { rootElement } = await moddle.fromXML(
        version.workflowFile.content,
      );
      const process = rootElement.rootElements?.find(
        (el: any) => el.$type === 'bpmn:Process',
      );
      if (!process) continue;

      const seqFlows = (process.flowElements ?? []).filter(
        (el: any) => el.$type === 'bpmn:SequenceFlow',
      );
      const incomingMap: Record<string, string[]> = {};
      const outgoingMap: Record<string, string[]> = {};
      for (const flow of seqFlows) {
        const src = flow.sourceRef?.id;
        const tgt = flow.targetRef?.id;
        if (tgt) {
          incomingMap[tgt] = incomingMap[tgt] ?? [];
          incomingMap[tgt].push(flow.id);
        }
        if (src) {
          outgoingMap[src] = outgoingMap[src] ?? [];
          outgoingMap[src].push(flow.id);
        }
      }

      const userTaskElements = (process.flowElements ?? []).filter(
        (el: any) => el.$type === 'bpmn:UserTask',
      );

      for (const el of userTaskElements) {
        const bpmnStepId: string = el.id;
        const incoming = incomingMap[bpmnStepId] ?? [];
        const outgoing = outgoingMap[bpmnStepId] ?? [];

        const newData = buildStepDataFromElement(el, incoming, outgoing);
        if (!newData) continue;

        const versionStep = await prisma.workflowVersionStep.findFirst({
          where: { workflowVersionId: version.id, bpmnStepId },
        });
        if (!versionStep) continue;

        const versionStepBefore = versionStep.data;

        await prisma.workflowVersionStep.update({
          where: { id: versionStep.id },
          data: { data: newData },
        });

        // Migrate all WorkflowInstanceStep rows linked to this version step
        // Skip steps where the token is already COMPLETED
        const instanceSteps = await prisma.workflowInstanceStep.findMany({
          where: {
            workflowVersionStepId: versionStep.id,
            workflowInstanceToken: {
              none: {
                status: {
                  in: [WorkflowInstanceTokenStatus.COMPLETED],
                },
              },
            },
          },
          select: { id: true, data: true },
        });

        const instanceStepChanges: {
          id: number;
          dataBefore: any;
          dataAfter: any;
        }[] = [];

        for (const instanceStep of instanceSteps) {
          const existing = (instanceStep.data || {}) as any;

          function migrateUserData(
            obj: Record<string, any>,
          ): Record<string, any> {
            const result = { ...obj };
            if (
              result.responsibleType != null &&
              typeof result.responsibleType === 'string'
            ) {
              result.responsibleType =
                RESPONSIBLE_TYPE[result.responsibleType.toLowerCase()] ??
                result.responsibleType;
            }
            if (result.responsibleUserId != null)
              result.responsibleUserId = Number(result.responsibleUserId);
            if (result.responsibleDepartmentId != null)
              result.responsibleDepartmentId = Number(
                result.responsibleDepartmentId,
              );
            if (result.responsiblePositionId != null)
              result.responsiblePositionId = Number(
                result.responsiblePositionId,
              );
            return result;
          }

          const { data: _data, ...newDataWithoutData } = newData;
          const instanceData = {
            ...newDataWithoutData,
            // initialData: existing.initialData
            //   ? migrateUserData(existing.initialData)
            //   : newData.actionFields,
            currentData: existing.currentData
              ? migrateUserData(existing.currentData)
              : newData.actionFields,
          };

          await prisma.workflowInstanceStep.update({
            where: { id: instanceStep.id },
            data: { data: instanceData },
          });

          instanceStepChanges.push({
            id: instanceStep.id,
            dataBefore: existing,
            dataAfter: instanceData,
          });
        }

        report.migratedSteps.push({
          workflowVersionStepId: versionStep.id,
          bpmnStepId,
          instanceStepsUpdated: instanceSteps.length,
          workflow: { id: workflow.id, name: workflow.name },
          version: version.version,
          versionStep: {
            dataBefore: versionStepBefore,
            dataAfter: newData,
          },
          instanceSteps: instanceStepChanges,
        });
      }
    }
  }

  // console.log('\n--- userTaskMigration report ---');
  // console.log(JSON.stringify(report, null, 2));

  // !!! save the migrated data to a JSON file for testing
  // const reportsDir = path.resolve(process.cwd(), 'migration-reports');
  // fs.mkdirSync(reportsDir, { recursive: true });

  // const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  // const reportPath = path.join(reportsDir, `migrateUserTask-${timestamp}.json`);

  // fs.writeFileSync(
  //   reportPath,
  //   JSON.stringify(
  //     {
  //       generatedAt: new Date().toISOString(),
  //       summary: {
  //         updatedFiles: report.updatedFiles.length,
  //         migratedSteps: report.migratedSteps.length,
  //         instanceStepsUpdated: report.migratedSteps.reduce(
  //           (sum, s) => sum + s.instanceStepsUpdated,
  //           0,
  //         ),
  //       },
  //       ...report,
  //     },
  //     null,
  //     2,
  //   ),
  //   'utf-8',
  // );

  // console.log(`\nReport saved to: ${reportPath}`);
}

export async function migrateMessageStartEvent(prisma: PrismaClient) {
  const moddle = createBpmnModdle();

  function getMessageDefinitions(rootElement: any): any[] {
    const values = rootElement?.extensionElements?.values;
    if (!Array.isArray(values)) return [];
    const container = values.find(
      (v: any) => v.$type === 'message:MessageDefinitions',
    );
    return container?.messages ?? [];
  }

  // Slice the message definitions block straight out of a full XML string, so
  // before/after reflect exactly what is (was) stored — no re-serialization.
  function extractDefs(xml: string): string {
    return (
      xml.match(
        /<bpmn:extensionElements>\s*<message:messageDefinitions>[\s\S]*?<\/message:messageDefinitions>\s*<\/bpmn:extensionElements>/,
      )?.[0] ?? ''
    );
  }

  async function migrateXml(xml: string): Promise<{
    xml: string;
    seeded: {
      startEventId: string;
      messageDefId: string;
      workflowRefCode: string;
    }[];
    before: string;
    after: string;
  }> {
    // @ts-ignore
    const { rootElement } = await moddle.fromXML(xml);

    const process = rootElement.rootElements?.find(
      (el: any) => el.$type === 'bpmn:Process',
    );
    if (!process) return { xml, seeded: [], before: '', after: '' };

    // Collect start events (recurse to cover sub-processes).
    const startEvents: any[] = [];
    function collect(el: any) {
      if (!el || typeof el !== 'object') return;
      if (el.$type === 'bpmn:StartEvent') startEvents.push(el);
      for (const key of Object.keys(el)) {
        const val = el[key];
        if (Array.isArray(val)) val.forEach(collect);
      }
    }
    collect(process);

    const messageDefs = getMessageDefinitions(rootElement);
    if (messageDefs.length === 0)
      return { xml, seeded: [], before: '', after: '' };

    const seeded: {
      startEventId: string;
      messageDefId: string;
      workflowRefCode: string;
    }[] = [];
    let changed = false;

    for (const ev of startEvents) {
      const workflowRefCode: string | undefined = ev['workflowRefCode'];
      if (!workflowRefCode) continue; // nothing to migrate

      const eventDefinition = (ev.eventDefinitions ?? []).find(
        (d: any) => d.$type === 'bpmn:MessageEventDefinition',
      );
      const messageId: string | undefined = eventDefinition?.messageRef?.id;
      const messageCode: string | undefined = ev['messageCode'];

      // Match the definition by messageRef id first (the reliable link), then
      // by code, then the first available. Old diagrams can have the event's
      // messageCode out of sync with the definition's code.
      const def =
        (messageId && messageDefs.find((m: any) => m.id === messageId)) ||
        (messageCode && messageDefs.find((m: any) => m.code === messageCode)) ||
        messageDefs[0];
      if (!def) continue;

      if (def.workflowRefCode) continue; // already seeded (idempotent)

      def.workflowRefCode = workflowRefCode;
      seeded.push({
        startEventId: ev.id,
        messageDefId: def.id,
        workflowRefCode,
      });
      changed = true;
    }

    if (!changed) return { xml, seeded: [], before: '', after: '' };

    // @ts-ignore
    const { xml: newXml } = await moddle.toXML(rootElement, { format: true });

    // before = the block as it was in the original file; after = the block in
    // the migrated file — both real substrings of actual stored content.
    return {
      xml: newXml,
      seeded,
      before: extractDefs(xml),
      after: extractDefs(newXml),
    };
  }

  const report: {
    updatedFiles: {
      workflow: { id: number; name: string };
      version: number;
      workflowFileId: number;
      seeded: {
        startEventId: string;
        messageDefId: string;
        workflowRefCode: string;
      }[];
      before: string;
      after: string;
    }[];
  } = { updatedFiles: [] };

  // Only workflows whose start event is of type MESSAGE.
  const workflows = await prisma.workflow.findMany({
    where: { startEventType: WorkflowEventType.MESSAGE },
    select: { id: true, name: true },
  });

  for (const workflow of workflows) {
    // Migrate the WorkflowFile XML for every version.
    const allVersions = await prisma.workflowVersion.findMany({
      where: { workflowId: workflow.id },
      include: { workflowFile: true },
      orderBy: { version: 'asc' },
    });

    for (const version of allVersions) {
      if (!version.workflowFile) continue;

      const {
        xml: migratedXml,
        seeded,
        before,
        after,
      } = await migrateXml(version.workflowFile.content);

      if (seeded.length === 0 || migratedXml === version.workflowFile.content) {
        continue;
      }

      await prisma.workflowFile.update({
        where: { id: version.workflowFile.id },
        data: { content: migratedXml },
      });

      report.updatedFiles.push({
        workflow: { id: workflow.id, name: workflow.name },
        version: version.version,
        workflowFileId: version.workflowFile.id,
        seeded,
        before,
        after,
      });
    }
  }

  // Save the migration report to a JSON file for testing
  // const reportsDir = path.resolve(process.cwd(), 'migration-reports');
  // fs.mkdirSync(reportsDir, { recursive: true });

  // const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  // const reportPath = path.join(
  //   reportsDir,
  //   `migrateMessageStartEvent-${timestamp}.json`,
  // );

  // fs.writeFileSync(
  //   reportPath,
  //   JSON.stringify(
  //     {
  //       generatedAt: new Date().toISOString(),
  //       summary: {
  //         workflowsScanned: workflows.length,
  //         updatedFiles: report.updatedFiles.length,
  //         refsSeeded: report.updatedFiles.reduce(
  //           (sum, f) => sum + f.seeded.length,
  //           0,
  //         ),
  //       },
  //       ...report,
  //     },
  //     null,
  //     2,
  //   ),
  //   'utf-8',
  // );

  // console.log(`\nReport saved to: ${reportPath}`);
}
