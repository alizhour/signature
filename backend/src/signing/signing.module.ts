import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { SigningController } from './signing.controller';
import { SigningService } from './signing.service';

@Module({
  imports: [EmailModule],
  controllers: [SigningController],
  providers: [SigningService],
  exports: [SigningService],
})
export class SigningModule {}
