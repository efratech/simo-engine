import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { s3Client } from './helpers/s3Client';

export async function createS3Bucket() {
  const bucketName = process.env.STORAGE_S3_BUCKET_NAME;

  if (!bucketName) {
    console.warn('STORAGE_S3_BUCKET_NAME not set — skipping bucket creation');
    return;
  }

  if (!process.env.STORAGE_S3_ACCESS_KEY) {
    console.warn('STORAGE_S3_ACCESS_KEY not set — skipping bucket creation');
    return;
  }

  if (!process.env.STORAGE_S3_SECRET_KEY) {
    console.warn('STORAGE_S3_SECRET_KEY not set — skipping bucket creation');
    return;
  }

  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: bucketName }));
    console.log(`Bucket "${bucketName}" already exists — skipping creation`);
  } catch (error: any) {
    const status = error.$metadata?.httpStatusCode;
    if (
      status === 404 ||
      error.name === 'NotFound' ||
      error.name === 'NoSuchBucket'
    ) {
      await s3Client.send(new CreateBucketCommand({ Bucket: bucketName }));
      console.log(`Bucket "${bucketName}" created`);
    } else {
      console.error(
        `Failed to check/create bucket "${bucketName}":`,
        error.message,
      );
    }
  }
}

export async function deleteS3Bucket() {
  const bucketName = process.env.STORAGE_S3_BUCKET_NAME;

  if (!bucketName) {
    console.warn('STORAGE_S3_BUCKET_NAME not set — skipping bucket deletion');
    return;
  }

  let continuationToken: string | undefined;
  do {
    const list = await s3Client.send(
      new ListObjectsV2Command({
        Bucket: bucketName,
        ContinuationToken: continuationToken,
      }),
    );

    if (list.Contents && list.Contents.length > 0) {
      await s3Client.send(
        new DeleteObjectsCommand({
          Bucket: bucketName,
          Delete: {
            Objects: list.Contents.map((o) => ({ Key: o.Key! })),
          },
        }),
      );
    }

    continuationToken = list.NextContinuationToken;
  } while (continuationToken);

  await s3Client.send(new DeleteBucketCommand({ Bucket: bucketName }));
  console.log(`Bucket "${bucketName}" deleted`);
}
