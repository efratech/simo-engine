import { S3Client } from '@aws-sdk/client-s3';

if (!process.env.STORAGE_S3_ACCESS_KEY)
  throw new Error('STORAGE_S3_ACCESS_KEY env var not set');
if (!process.env.STORAGE_S3_SECRET_KEY)
  throw new Error('STORAGE_S3_SECRET_KEY env var not set');
if (!process.env.STORAGE_S3_BUCKET_NAME)
  throw new Error('STORAGE_S3_BUCKET_NAME env var not set');

export const s3Client = new S3Client({
  endpoint: process.env.STORAGE_S3_ENDPOINT,
  region: process.env.STORAGE_S3_REGION,
  credentials: {
    accessKeyId: process.env.STORAGE_S3_ACCESS_KEY!,
    secretAccessKey: process.env.STORAGE_S3_SECRET_KEY!,
  },
  forcePathStyle: true,
});
