import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsArray, IsDateString, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/decorators';
import { CollabService } from './collab.service';
import { BulkDto, CreateIssueDto, IssueQuery, LinkDto, RankDto, StatusDto, UpdateIssueDto } from './issues.dto';
import { IssuesService } from './issues.service';

class CommentDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(5000) body!: string;
  @ApiProperty({ required: false, type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) mentions?: string[];
}

class WorklogDto {
  @ApiProperty({ description: 'Minutos trabajados' }) @IsInt() @Min(1) @Max(1440) minutes!: number;
  @ApiProperty({ required: false }) @IsOptional() @IsDateString() date?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

class WorklogUpdateDto {
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(1) @Max(1440) minutes?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsDateString() date?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

class TimerStopDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

@ApiTags('issues')
@ApiBearerAuth()
@Controller()
export class IssuesController {
  constructor(
    private issues: IssuesService,
    private collab: CollabService,
  ) {}

  @Get('projects/:projectId/issues')
  list(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string, @Query() q: IssueQuery) {
    return this.issues.list(projectId, u.id, q);
  }

  @Post('projects/:projectId/issues')
  create(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string, @Body() dto: CreateIssueDto) {
    return this.issues.create(projectId, u.id, dto);
  }

  @Post('projects/:projectId/issues/bulk')
  bulk(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string, @Body() dto: BulkDto) {
    return this.issues.bulk(projectId, u.id, dto.ids, dto.patch);
  }

  @Get('me/issues')
  mine(
    @CurrentUser() u: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('includeDone') includeDone?: string,
    @Query('activeSprint') activeSprint?: string,
  ) {
    return this.issues.mine(u.id, { projectId, includeDone: includeDone === 'true', activeSprintOnly: activeSprint === 'true' });
  }

  @Get('me/reviews')
  reviews(@CurrentUser() u: AuthUser) {
    return this.issues.reviews(u.id);
  }

  @Get('me/worklogs')
  myWorklogs(@CurrentUser() u: AuthUser, @Query('days') days?: string) {
    return this.collab.myWorklogs(u.id, days ? Math.min(90, Number(days)) : 14);
  }

  @Get('me/timer')
  timer(@CurrentUser() u: AuthUser) {
    return this.collab.timer(u.id);
  }

  @Post('me/timer/stop')
  stopTimer(@CurrentUser() u: AuthUser, @Body() dto: TimerStopDto) {
    return this.collab.stopTimer(u.id, dto.note);
  }

  @Delete('me/timer')
  cancelTimer(@CurrentUser() u: AuthUser) {
    return this.collab.cancelTimer(u.id);
  }

  @Get('search')
  search(@CurrentUser() u: AuthUser, @Query('q') q: string) {
    return this.issues.search(u.id, q);
  }

  @Get('issues/:id')
  get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.issues.get(id, u.id);
  }

  @Patch('issues/:id')
  update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: UpdateIssueDto) {
    return this.issues.update(id, u.id, dto);
  }

  @Patch('issues/:id/status')
  status(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: StatusDto) {
    return this.issues.changeStatus(id, u.id, dto.status, dto.comment);
  }

  @Patch('issues/:id/rank')
  rank(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: RankDto) {
    return this.issues.rank(id, u.id, dto.afterId, dto.beforeId, dto.sprintId);
  }

  @Delete('issues/:id')
  remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.issues.remove(id, u.id);
  }

  @Get('issues/:id/history')
  history(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.issues.history(id, u.id);
  }

  @Post('issues/:id/links')
  link(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: LinkDto) {
    return this.issues.addLink(id, u.id, dto.targetIssueId, dto.type);
  }

  @Delete('links/:id')
  unlink(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.issues.removeLink(id, u.id);
  }

  // Comentarios
  @Get('issues/:id/comments')
  comments(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.collab.comments(id, u.id);
  }

  @Post('issues/:id/comments')
  addComment(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: CommentDto) {
    return this.collab.addComment(id, u.id, dto.body, dto.mentions);
  }

  @Patch('comments/:id')
  editComment(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: CommentDto) {
    return this.collab.editComment(id, u.id, dto.body);
  }

  @Delete('comments/:id')
  deleteComment(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.collab.deleteComment(id, u.id);
  }

  // Adjuntos
  @Get('issues/:id/attachments')
  attachments(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.collab.attachments(id, u.id);
  }

  @Post('issues/:id/attachments')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  upload(@CurrentUser() u: AuthUser, @Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    return this.collab.upload(id, u.id, file);
  }

  @Get('attachments/:id/download')
  download(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.collab.download(id, u.id);
  }

  @Delete('attachments/:id')
  deleteAttachment(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.collab.deleteAttachment(id, u.id);
  }

  // Registro de horas
  @Get('issues/:id/worklogs')
  worklogs(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.collab.worklogs(id, u.id);
  }

  @Post('issues/:id/worklogs')
  addWorklog(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: WorklogDto) {
    return this.collab.addWorklog(id, u.id, dto.minutes, dto.date, dto.note);
  }

  @Patch('worklogs/:id')
  updateWorklog(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: WorklogUpdateDto) {
    return this.collab.updateWorklog(id, u.id, dto);
  }

  @Delete('worklogs/:id')
  deleteWorklog(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.collab.deleteWorklog(id, u.id);
  }

  @Post('issues/:id/timer/start')
  startTimer(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.collab.startTimer(id, u.id);
  }
}
