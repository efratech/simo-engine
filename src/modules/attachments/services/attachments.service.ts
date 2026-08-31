import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { S3Service } from './s3.service';
import { generateS3Key } from '../helpers/generateS3Key';
import { convertBigIntToString } from '../helpers/convertBigIntToString';
import {
  MAX_UPLOAD_SIZE_BYTES,
  MAX_UPLOAD_SIZE_MB,
} from '../helpers/uploadLimits';
import { StoreFileParams } from '../types/attachments.types';

export class FileTooLargeError extends Error {
  maxSizeMb: number;
  constructor() {
    super(`File exceeds the max upload size of ${MAX_UPLOAD_SIZE_MB} MB`);
    this.name = 'FileTooLargeError';
    this.maxSizeMb = MAX_UPLOAD_SIZE_MB;
  }
}

function isValidParam(value: string | null | undefined): value is string {
  return (
    !!value && value.trim() !== '' && value.trim().toLowerCase() !== 'undefined'
  );
}

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
  ) {}

  async storeFile({
    tx,
    spaceId,
    fileName,
    buffer,
    user,
    folderId,
    options,
  }: StoreFileParams): Promise<{ newFile: any; fileId: number }> {
    if (buffer.length > MAX_UPLOAD_SIZE_BYTES) {
      throw new FileTooLargeError();
    }

    const space = await tx.space.findUnique({
      where: { id: spaceId },
      select: { id: true, uuid: true },
    });

    if (!space) throw new Error('Space not found');

    const { s3ObjectKey, fileUuid } = generateS3Key();
    const s3Key = await this.s3.putObject({
      key: s3ObjectKey,
      buffer,
      user: { id: user.id },
    });

    const size = buffer.length;
    let targetFolderId = folderId;

    if (isValidParam(options?.refUuid) && isValidParam(options?.refCode)) {
      let folder = await tx.folder.findFirst({
        where: { refUuid: options.refUuid, spaceId: space.id },
        select: { id: true },
      });

      if (!folder) {
        folder = await tx.folder.create({
          data: {
            refUuid: options.refUuid,
            refCode: options.refCode,
            name: options.refUuid,
            createdByUserId: user.id,
            spaceId: space.id,
          },
          select: { id: true },
        });
      }

      targetFolderId = folder.id;
    }

    if (folderId && !isNaN(Number(folderId))) {
      targetFolderId = Number(folderId);
    }

    const newFile = await tx.file.create({
      data: {
        uuid: fileUuid,
        name: fileName,
        s3ObjectKey: s3Key,
        size: BigInt(size),
        createdByUserId: user.id,
        spaceId: space.id,
        folderId: targetFolderId,
      },
    });

    return {
      newFile: convertBigIntToString(newFile),
      fileId: newFile.id,
    };
  }

  async storeFiles({
    tx,
    files,
    spaceId,
    user,
    options,
  }: {
    tx: Prisma.TransactionClient;
    files: { fileName: string; buffer: Buffer }[];
    spaceId?: number;
    user: any;
    options?: StoreFileParams['options'];
  }): Promise<{ newFile: any; fileId: number }[]> {
    const results: { newFile: any; fileId: number }[] = [];

    for (const file of files) {
      const result = await this.storeFile({
        tx,
        fileName: file.fileName,
        buffer: file.buffer,
        spaceId,
        user,
        options,
      });
      results.push(result);
    }

    return results;
  }

  async readFile(uuid: string): Promise<{ file: any; buffer: Buffer }> {
    const file = await this.prisma.file.findUnique({ where: { uuid } });
    if (!file) throw new Error(`File ${uuid} not found`);

    const buffer = await this.s3.getObject({ key: file.s3ObjectKey });
    return { file: convertBigIntToString(file), buffer };
  }

  async getFilesByRefUuid(refUuid: string): Promise<any[]> {
    const folders = await this.prisma.folder.findMany({
      where: { refUuid },
      select: { id: true },
    });

    if (folders.length === 0) return [];

    const folderIds = folders.map((f) => f.id);

    const files = await this.prisma.file.findMany({
      where: { folderId: { in: folderIds } },
    });

    return files.map(convertBigIntToString);
  }

  async deleteFilesFoldersByRefUuids(refUuids: string[]): Promise<void> {
    for (const refUuid of refUuids) {
      const folders = await this.prisma.folder.findMany({
        where: { refUuid },
        select: { id: true },
      });

      if (folders.length === 0) continue;

      const folderIds = folders.map((f) => f.id);

      const files = await this.prisma.file.findMany({
        where: { folderId: { in: folderIds } },
        select: { id: true, s3ObjectKey: true },
      });

      const fileIds = files.map((f) => f.id);
      const s3KeysToDelete = files.map((f) => f.s3ObjectKey).filter(Boolean);

      await this.prisma.$transaction(async (tx) => {
        if (fileIds.length > 0) {
          await tx.file.deleteMany({ where: { id: { in: fileIds } } });
        }
        await tx.folder.deleteMany({ where: { id: { in: folderIds } } });
      });

      await Promise.all(s3KeysToDelete.map((k) => this.s3.deleteObject(k)));
    }
  }
}
