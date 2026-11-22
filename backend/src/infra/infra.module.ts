import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { FcmService } from './fcm.service';
import { MailService } from './mail.service';
import { RealtimeGateway } from './realtime.gateway';
import { StorageService } from './storage.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [MailService, StorageService, FcmService, RealtimeGateway],
  exports: [MailService, StorageService, FcmService, RealtimeGateway],
})
export class InfraModule {}
