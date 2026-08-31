import { Injectable, NestMiddleware } from '@nestjs/common';
import { json, text } from 'express';
import { Request, Response, NextFunction } from 'express';
import * as multer from 'multer';
import { MAX_UPLOAD_SIZE_BYTES } from '../helpers/uploadLimits';

const jsonParser = json();
const textParser = text({
  type: (req) => {
    const contentType = req.headers['content-type'] ?? '';
    return (
      contentType.includes('text/plain') ||
      contentType.includes('text/html') ||
      contentType.includes('application/javascript') ||
      contentType.includes('text/javascript') ||
      contentType.includes('application/xml') ||
      contentType.includes('text/xml') ||
      contentType.includes('application/x-www-form-urlencoded')
    );
  },
});
const multipartParser = multer({
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
}).any();

@Injectable()
export class AttachmentsMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const ct = req.headers['content-type'] ?? '';
    const type =
      [
        'multipart/form-data',
        'application/json',
        'application/xml',
        'text/xml',
        'application/x-www-form-urlencoded',
        'text/plain',
        'text/html',
        'application/javascript',
        'text/javascript',
      ].find((t) => ct.includes(t)) ?? 'unknown';

    switch (type) {
      case 'multipart/form-data':
        return multipartParser(req, res, next);
      case 'application/json':
        return jsonParser(req, res, next);
      default:
        return textParser(req, res, next);
    }
  }
}
