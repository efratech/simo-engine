import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Max file upload size in megabytes, read from the MAX_UPLOAD_SIZE_MB env
 * variable. Defaults to 100 MB if the env var is missing, empty, or not a
 * positive number.
 */
export const MAX_UPLOAD_SIZE_MB: number = (() => {
  const raw = process.env.MAX_UPLOAD_SIZE_MB;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 100;
})();

export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;

/**
 * Guard: throws a 413 HttpException if the file exceeds the configured max
 * upload size.
 *
 * Usage in services or controllers:
 *   assertFileSize({ size: buffer.length });
 */
export function assertFileSize(file: { size: number }): void {
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    throw new HttpException(
      {
        error: `File exceeds the max upload size of ${MAX_UPLOAD_SIZE_MB} MB`,
        maxSizeMb: MAX_UPLOAD_SIZE_MB,
      },
      HttpStatus.PAYLOAD_TOO_LARGE,
    );
  }
}
