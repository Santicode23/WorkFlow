import { Global, Module } from '@nestjs/common';
import { NotificationRulesListener } from './notification-rules.listener';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationRulesListener],
  exports: [NotificationsService],
})
export class NotificationsModule {}
