import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AttachmentsService } from './services/attachments.service';
import { AttachmentsController } from './controllers/attachments.controller';
import { S3Service } from './services/s3.service';

@Module({
  imports: [PrismaModule],
  providers: [AttachmentsService, S3Service],
  controllers: [AttachmentsController],
  exports: [AttachmentsService, S3Service],
})
export class AttachmentsModule {}
