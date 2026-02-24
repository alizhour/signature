import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Request,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createReadStream } from 'fs';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DocumentsService } from './documents.service';

const MAX_UPLOAD_MB = 20;

/** Multer in-memory file (buffer) for PDF upload */
interface UploadedFileDto {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
    }),
  )
  upload(
    @UploadedFile() file: UploadedFileDto,
    @Request() req: { user: { id: string; email: string; role: string } },
  ) {
    if (!file?.buffer) {
      throw new BadRequestException(
        'No file uploaded. Use multipart form field name: file',
      );
    }
    const doc = this.documentsService.uploadPdf(
      file.buffer,
      file.originalname || 'document.pdf',
      req.user.id,
    );
    return doc;
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  list() {
    return this.documentsService.listDocuments();
  }

  @UseGuards(JwtAuthGuard)
  @Get('file/:id')
  getFile(@Param('id') id: string) {
    const path = this.documentsService.getDocumentFilePathForStream(id);
    const stream = createReadStream(path);
    return new StreamableFile(stream, {
      type: 'application/pdf',
      disposition: 'inline',
    });
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/fields')
  getFields(@Param('id') id: string) {
    return this.documentsService.listFieldDefinitions(id);
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id/fields')
  saveFields(
    @Param('id') id: string,
    @Body()
    body: {
      fields?: Array<{
        id?: string;
        pageIndex?: number;
        type?: string;
        name?: string;
        x?: number;
        y?: number;
        width?: number;
        height?: number;
        required?: boolean;
        options?: string[];
      }>;
    },
  ) {
    const fields = Array.isArray(body?.fields) ? body.fields : [];
    return this.documentsService.saveFieldDefinitions(id, fields);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  get(@Param('id') id: string) {
    return this.documentsService.getDocument(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/envelopes/draft')
  createDraftEnvelope(
    @Param('id') id: string,
    @Request() req: { user: { id: string; email: string; role: string } },
  ) {
    return this.documentsService.createDraftEnvelope(id, req.user.id);
  }
}
