import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  WorkflowStepColor,
  WorkflowInstanceTokenStatus,
} from 'src/common/constants/workflow';
import { createBpmnModdle } from 'src/common/bpmn/bpmn-moddle';

const NAMESPACES = {
  bioc: 'http://bpmn.io/schema/bpmn/biocolor/1.0',
  color: 'http://www.omg.org/spec/BPMN/non-normative/color/1.0',
};

@Injectable()
export class InstanceXmlService {
  private readonly logger = new Logger(InstanceXmlService.name);

  constructor(private readonly prisma: PrismaService) {}

  async highlightStep(params: {
    workflowInstanceId: number;
    bpmnStepId: string;
    token?: WorkflowInstanceTokenWithInclude;
  }): Promise<void> {
    const { workflowInstanceId, bpmnStepId, token } = params;

    try {
      const workflowInstance = await this.prisma.workflowInstance.findUnique({
        where: { id: workflowInstanceId },
        select: { xmlContent: true },
      });

      const xmlString = workflowInstance?.xmlContent?.toString();
      if (!xmlString) {
        this.logger.warn(`No XML content for instance ${workflowInstanceId}`);
        return;
      }

      const moddle: any = createBpmnModdle();

      const { rootElement } = await moddle.fromXML(xmlString);

      rootElement.$attrs['xmlns:bioc'] = NAMESPACES.bioc;
      rootElement.$attrs['xmlns:color'] = NAMESPACES.color;

      //find the shape across every plane: a collapsed sub-process keeps its
      //children in its own plane, not the root one
      const diagrams = rootElement.diagrams || rootElement.rootElements;
      const shape = (diagrams ?? [])
        .filter((el: any) => el.$type === 'bpmndi:BPMNDiagram')
        .flatMap((el: any) => el.plane?.planeElement ?? [])
        .find(
          (el: any) =>
            el.$type === 'bpmndi:BPMNShape' &&
            el.bpmnElement?.id === bpmnStepId,
        );

      if (!shape) {
        this.logger.warn(
          `BPMNShape not found for step ${bpmnStepId} in instance ${workflowInstanceId}`,
        );
        return;
      }

      const { fill, stroke } = this.getStepColor(token?.status);

      if (!shape.$attrs) shape.$attrs = {};

      shape.$attrs['bioc:stroke'] = stroke;
      shape.$attrs['bioc:fill'] = fill;
      shape.$attrs['color:background-color'] = fill;
      shape.$attrs['color:border-color'] = stroke;

      const { xml } = await moddle.toXML(rootElement, { format: true });

      await this.prisma.workflowInstance.update({
        where: { id: workflowInstanceId },
        data: { xmlContent: xml },
      });
    } catch (error: any) {
      this.logger.error(
        `Failed to update BPMN color for instance ${workflowInstanceId}`,
        error,
      );
    }
  }

  private getStepColor(status?: WorkflowInstanceTokenStatus) {
    const colorMap = {
      [WorkflowInstanceTokenStatus.FAILED]: {
        fill: WorkflowStepColor.FAILED_FILL,
        stroke: WorkflowStepColor.FAILED_STROKE,
      },
      [WorkflowInstanceTokenStatus.COMPLETED]: {
        fill: WorkflowStepColor.COMPLETED_FILL,
        stroke: WorkflowStepColor.COMPLETED_STROKE,
      },
      [WorkflowInstanceTokenStatus.MOVING]: {
        fill: WorkflowStepColor.COMPLETED_FILL,
        stroke: WorkflowStepColor.COMPLETED_STROKE,
      },
    };

    return (
      colorMap[status as keyof typeof colorMap] || {
        fill: WorkflowStepColor.CURRENT_FILL,
        stroke: WorkflowStepColor.CURRENT_STROKE,
      }
    );
  }
}
