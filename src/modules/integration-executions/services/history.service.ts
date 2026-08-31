import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

import { QueryHistoryDto } from '../../integration-executions/dto/query-history.dto';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';

@Injectable()
export class HistoryService {
  constructor(
    private prisma: PrismaService,
    public apiJwt: ApiJwtService,
  ) {}

  async findAll(query: QueryHistoryDto) {
    const {
      page,
      rowsPerPage,
      paginated,
      integrationId,
      connectionId,
      integrationActionId,
      integrationType,
      status,
      search,
    } = query;

    if (!paginated && (!page || !rowsPerPage)) {
      throw new BadRequestException("'page' and 'rowsPerPage' is required");
    }

    const where: any = {};

    if (search) {
      where.OR = [
        { integrationName: { contains: search, mode: 'insensitive' } },
        { connectionName: { contains: search, mode: 'insensitive' } },
        { actionName: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (integrationId) where.integrationId = Number(integrationId);
    if (connectionId) where.connectionId = Number(connectionId);
    if (integrationActionId)
      where.integrationActionId = Number(integrationActionId);
    if (integrationType) {
      where.integration = {
        is: {
          integrationType: {
            is: {
              OR: [{ code: integrationType }, { type: integrationType }],
            },
          },
        },
      };
    }
    if (status !== undefined) where.status = Number(status);

    const [data, totalCount] = await Promise.all([
      this.prisma.integrationHistory.findMany({
        skip:
          !paginated && rowsPerPage !== undefined
            ? ((page ?? 1) - 1) * rowsPerPage
            : undefined,
        take: !paginated && rowsPerPage !== undefined ? rowsPerPage : undefined,
        where,
        include: {
          integration: {
            select: {
              id: true,
              name: true,
              integrationType: { select: { code: true, type: true } },
            },
          },
          integrationConnection: { select: { id: true } },
          integrationAction: { select: { id: true, name: true } },
        },
        orderBy: { dateTime: 'desc' },
      }),
      this.prisma.integrationHistory.count({ where }),
    ]);

    return { data, totalCount };
  }

  async findOne(id: number) {
    const history = await this.prisma.integrationHistory.findUnique({
      where: { id },
      include: {
        integration: {
          select: {
            id: true,
            name: true,
            integrationType: { select: { code: true, type: true } },
          },
        },
        integrationConnection: { select: { id: true } },
        integrationAction: { select: { id: true, name: true } },
      },
    });

    if (!history) {
      throw new NotFoundException(`History record with ID ${id} not found`);
    }

    return history;
  }
}
