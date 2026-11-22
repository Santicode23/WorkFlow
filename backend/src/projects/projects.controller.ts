import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators';
import { CreateProjectDto, LabelDto, UpdateMemberDto, UpdateProjectDto } from './projects.dto';
import { ProjectsService } from './projects.service';

@ApiTags('projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(private projects: ProjectsService) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.projects.list(u.id);
  }

  @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateProjectDto) {
    return this.projects.create(u.id, dto);
  }

  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.projects.get(id, u.id);
  }

  @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: UpdateProjectDto) {
    return this.projects.update(id, u.id, dto);
  }

  @Post(':id/archive')
  archive(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.projects.archive(id, u.id);
  }

  @Delete(':id')
  remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.projects.remove(id, u.id);
  }

  @Get(':id/members')
  members(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.projects.members(id, u.id);
  }

  @Patch(':id/members/:userId')
  updateMember(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('userId') target: string, @Body() dto: UpdateMemberDto) {
    return this.projects.updateMember(id, u.id, target, dto.role);
  }

  @Delete(':id/members/:userId')
  removeMember(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('userId') target: string) {
    return this.projects.removeMember(id, u.id, target);
  }

  @Get(':id/labels')
  labels(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.projects.labels(id, u.id);
  }

  @Post(':id/labels')
  addLabel(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: LabelDto) {
    return this.projects.addLabel(id, u.id, dto.name);
  }

  @Delete(':id/labels/:labelId')
  removeLabel(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('labelId') labelId: string) {
    return this.projects.removeLabel(id, u.id, labelId);
  }

  @Get(':id/activity')
  activity(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.projects.activity(id, u.id);
  }
}
