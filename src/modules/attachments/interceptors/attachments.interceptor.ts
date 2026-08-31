import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { json, text } from 'express';
import { Request, Response } from 'express';
import * as multer from 'multer';
import { Observable } from 'rxjs';
import { MAX_UPLOAD_SIZE_BYTES } from '../helpers/uploadLimits';

const jsonParser = json();
const textParser = text({
  type: (req) => {
    const ct = req.headers['content-type'] ?? '';
    return (
      ct.includes('text/plain') ||
      ct.includes('text/html') ||
      ct.includes('application/javascript') ||
      ct.includes('text/javascript') ||
      ct.includes('application/xml') ||
      ct.includes('text/xml') ||
      ct.includes('application/x-www-form-urlencoded')
    );
  },
});
const multipartParser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
}).any();

function parseWith(
  parser: (req: Request, res: Response, next: (err?: any) => void) => void,
  req: Request,
  res: Response,
): Promise<void> {
  return new Promise((resolve, reject) =>
    parser(req, res, (err) => (err ? reject(err) : resolve())),
  );
}

@Injectable()
export class AttachmentsInterceptor implements NestInterceptor {
  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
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
        await parseWith(multipartParser, req, res);
        break;
      case 'application/json':
        await parseWith(jsonParser, req, res);
        break;
      default:
        await parseWith(textParser, req, res);
        break;
    }

    return next.handle();
  }
}
