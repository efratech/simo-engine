import { Injectable, Logger } from '@nestjs/common';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  _Object,
} from '@aws-sdk/client-s3';
import { Readable } from 'stream';
import { S3UserMeta } from '../types/s3.types';
import { s3Client } from '../helpers/s3Client';

export class MinioOfflineError extends Error {
  constructor(message = 'MinIO is offline or unreachable') {
    super(message);
    this.name = 'MinioOfflineError';
  }
}

@Injectable()
export class S3Service {
  private readonly logger = new Logger(S3Service.name);
  private bucketName: string;

  constructor() {
    this.bucketName = process.env.STORAGE_S3_BUCKET_NAME!;
  }

  async getObject({
    key,
    versionId,
  }: {
    key: string;
    versionId?: string;
  }): Promise<Buffer> {
    try {
      const { Body } = await s3Client.send(
        new GetObjectCommand({
          Bucket: this.bucketName,
          Key: key,
          VersionId: versionId,
        }),
      );

      if (!Body) throw new Error('No content returned from S3');

      const stream = Body as Readable;
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(Buffer.from(chunk));
      }

      return Buffer.concat(chunks);
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : 'Failed to read from S3',
      );
    }
  }

  async listObjects(prefix: string): Promise<_Object[]> {
    if (!this.bucketName)
      throw new Error('STORAGE_S3_BUCKET_NAME env var not set');

    let continuationToken: string | undefined;
    const objects: _Object[] = [];

    do {
      const resp = await s3Client.send(
        new ListObjectsV2Command({
          Bucket: this.bucketName,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        }),
      );

      if (resp.Contents) objects.push(...resp.Contents);

      continuationToken = resp.NextContinuationToken;
    } while (continuationToken);

    return objects;
  }

  async putObject({
    key,
    buffer,
    user,
    extraMetadata = {},
  }: {
    key: string;
    buffer: Buffer;
    user?: S3UserMeta;
    extraMetadata?: Record<string, string>;
  }): Promise<string> {
    try {
      const rawMetadata: Record<string, string> = {
        ...(user ? { 'created-by-user-id': String(user.id) } : {}),
        ...extraMetadata,
      };

      const metadata = Object.fromEntries(
        Object.entries(rawMetadata).map(([k, v]) => [k, encodeURIComponent(v)]),
      );

      await s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: key,
          Body: buffer,
          Metadata: metadata,
        }),
      );

      return key;
    } catch (error: any) {
      if (error.code === 'ECONNREFUSED') {
        throw new MinioOfflineError();
      }
      throw new Error(
        error instanceof Error ? error.message : 'Failed to write to S3',
      );
    }
  }

  async deleteObject(key: string): Promise<boolean> {
    if (!key) return false;

    try {
      await s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.bucketName,
          Key: key,
        }),
      );
      return true;
    } catch (error) {
      this.logger.error(
        `S3 delete error for ${key}:`,
        error instanceof Error ? error.message : error,
      );
      return false;
    }
  }
}
