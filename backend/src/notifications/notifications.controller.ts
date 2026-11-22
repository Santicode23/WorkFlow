import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/decorators';
import { NotificationsService } from './notifications.service';

class DeviceDto {
  @ApiProperty() @IsString() token!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsIn(['android', 'ios', 'web']) platform?: string;
}

@ApiTags('notifications')
@ApiBearerAuth()
@Controller()
export class NotificationsController {
  constructor(private notifications: NotificationsService) {}

  @Get('notifications')
  async list(@CurrentUser() u: AuthUser, @Query('unread') unread?: string) {
    const [items, unreadCount] = await Promise.all([
      this.notifications.list(u.id, unread === 'true'),
      this.notifications.unreadCount(u.id),
    ]);
    return { items, unreadCount };
  }

  @Patch('notifications/:id/read')
  read(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.notifications.markRead(u.id, id);
  }

  @Post('notifications/read-all')
  readAll(@CurrentUser() u: AuthUser) {
    return this.notifications.markAllRead(u.id);
  }

  @Post('devices')
  register(@CurrentUser() u: AuthUser, @Body() dto: DeviceDto) {
    return this.notifications.registerDevice(u.id, dto.token, dto.platform);
  }

  @Delete('devices/:token')
  remove(@CurrentUser() u: AuthUser, @Param('token') token: string) {
    return this.notifications.removeDevice(u.id, token);
  }
}
