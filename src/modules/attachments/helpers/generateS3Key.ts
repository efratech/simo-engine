import { v4 as uuidv4 } from 'uuid';

export function generateS3Key(): { s3ObjectKey: string; fileUuid: string } {
  const tenant = process.env.TENANT_ID;
  const fileUuid = uuidv4();
  const s3ObjectKey = `${tenant}/${fileUuid}`;
  return { s3ObjectKey, fileUuid };
}
