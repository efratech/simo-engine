import { Prisma } from '@prisma/client';

export type StoreFileParams = {
  tx: Prisma.TransactionClient;
  spaceId?: number;
  fileName: string;
  buffer: Buffer;
  user: any;
  folderId?: number | null;
  options?: {
    refUuid?: string;
    refCode?: string;
  };
};
