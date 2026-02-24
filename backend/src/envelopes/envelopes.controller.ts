import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Request,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { createReadStream } from 'fs';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { EnvelopesService } from './envelopes.service';

@Controller('envelopes')
@UseGuards(JwtAuthGuard)
export class EnvelopesController {
  constructor(private readonly envelopesService: EnvelopesService) {}

  @Get()
  list() {
    return this.envelopesService.listEnvelopes();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.envelopesService.getEnvelope(id);
  }

  @Get(':id/final-file')
  getFinalFile(@Param('id') id: string) {
    const path = this.envelopesService.getFinalPdfPathForStream(id);
    const stream = createReadStream(path);
    return new StreamableFile(stream, {
      type: 'application/pdf',
      disposition: 'inline',
    });
  }

  @Post(':id/send')
  send(
    @Param('id') id: string,
    @Body() body: { email?: string; name?: string },
    @Request() req: { user: { id: string; email: string; role: string } },
  ) {
    return this.envelopesService.sendDraftEnvelope(
      id,
      body?.email ?? '',
      body?.name,
      req.user.id,
    );
  }
}
