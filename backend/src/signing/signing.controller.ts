import { Body, Controller, Get, Post, Query, Res, StreamableFile } from '@nestjs/common';
import {
  SigningService,
  type SigningSessionResponse,
  type SigningSubmitPayload,
  type SigningSubmitResponse,
  type SigningValidationResponse,
} from './signing.service';
import { createReadStream } from 'fs';
import { getDocumentAbsolutePath } from '../data/store';
import type { Response } from 'express';

@Controller('signing')
export class SigningController {
  constructor(private readonly signingService: SigningService) {}

  @Get('validate')
  validate(@Query('token') token?: string): SigningValidationResponse {
    return this.signingService.validateToken(token ?? '');
  }

  @Get('session')
  session(@Query('token') token?: string): SigningSessionResponse {
    return this.signingService.getSigningSession(token ?? '');
  }

  @Get('document')
  document(@Query('token') token?: string) {
    const session = this.signingService.getSigningSession(token ?? '');
    const path = getDocumentAbsolutePath(session.document.id);
    const stream = createReadStream(path);
    return new StreamableFile(stream, {
      type: 'application/pdf',
      disposition: 'inline',
    });
  }

  @Get('final-document')
  finalDocument(@Query('token') token?: string, @Res({ passthrough: true }) res?: Response) {
    const result = this.signingService.getFinalDocumentDownloadPath(token ?? '');
    const stream = createReadStream(result.path);
    if (res) {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="signed-${result.envelopeId}.pdf"`,
      );
    }
    return new StreamableFile(stream, {
      type: 'application/pdf',
    });
  }

  @Post('submit')
  async submit(@Body() body: SigningSubmitPayload): Promise<SigningSubmitResponse> {
    return this.signingService.submitSigning(body);
  }
}
