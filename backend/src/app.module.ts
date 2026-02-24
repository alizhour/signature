import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { DocumentsModule } from './documents/documents.module';
import { EnvelopesModule } from './envelopes/envelopes.module';
import { EmailModule } from './email/email.module';
import { SigningModule } from './signing/signing.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    AuthModule,
    DocumentsModule,
    EnvelopesModule,
    EmailModule,
    SigningModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
