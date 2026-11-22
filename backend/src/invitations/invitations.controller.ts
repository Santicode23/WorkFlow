import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ProjectRole } from '@prisma/client';
import { IsEmail, IsEnum } from 'class-validator';
import { AuthUser, CurrentUser, Public } from '../common/decorators';
import { InvitationsService } from './invitations.service';

class InviteDto {
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty({ enum: ProjectRole }) @IsEnum(ProjectRole) role!: ProjectRole;
}

@ApiTags('invitations')
@ApiBearerAuth()
@Controller()
export class InvitationsController {
  constructor(private invitations: InvitationsService) {}

  @Post('projects/:projectId/invitations')
  create(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string, @Body() dto: InviteDto) {
    return this.invitations.create(projectId, u.id, dto.email, dto.role);
  }

  @Get('projects/:projectId/invitations')
  list(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string) {
    return this.invitations.list(projectId, u.id);
  }

  @Post('invitations/:id/resend')
  resend(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.invitations.resend(id, u.id);
  }

  @Delete('invitations/:id')
  revoke(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.invitations.revoke(id, u.id);
  }

  @Public()
  @Get('invitations/token/:token')
  byToken(@Param('token') token: string) {
    return this.invitations.byToken(token);
  }

  @Post('invitations/token/:token/accept')
  accept(@CurrentUser() u: AuthUser, @Param('token') token: string) {
    return this.invitations.accept(token, u.id);
  }
}
