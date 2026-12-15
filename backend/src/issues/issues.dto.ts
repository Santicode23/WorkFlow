import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IssueStatus, IssueType, LinkType, Priority } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class CreateIssueDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(255) title!: string;
  @ApiProperty({ enum: IssueType, required: false }) @IsOptional() @IsEnum(IssueType) type?: IssueType;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(20000) description?: string;
  @ApiProperty({ enum: IssueStatus, required: false }) @IsOptional() @IsEnum(IssueStatus) status?: IssueStatus;
  @ApiProperty({ enum: Priority, required: false }) @IsOptional() @IsEnum(Priority) priority?: Priority;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(0) @Max(100) storyPoints?: number | null;
  @ApiProperty({ required: false }) @IsOptional() @IsNumber() @Min(0) @Max(1000) estimateHours?: number | null;
  @ApiProperty({ required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() startDate?: string | null;
  @ApiProperty({ required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() dueDate?: string | null;
  @ApiProperty({ required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() assigneeId?: string | null;
  @ApiProperty({ required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() reviewerId?: string | null;
  @ApiProperty({ required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() parentId?: string | null;
  @ApiProperty({ required: false }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() sprintId?: string | null;
  @ApiProperty({ required: false, type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) labels?: string[];
}

export class UpdateIssueDto extends PartialType(CreateIssueDto) {}

export class StatusDto {
  @ApiProperty({ enum: IssueStatus }) @IsEnum(IssueStatus) status!: IssueStatus;
  @ApiProperty({ required: false, description: 'Comentario (obligatorio al solicitar cambios)' })
  @IsOptional()
  @IsString()
  comment?: string;
}

export class RankDto {
  @ApiProperty({ required: false, description: 'Id de la incidencia que queda antes' }) @IsOptional() @IsString() afterId?: string | null;
  @ApiProperty({ required: false, description: 'Id de la incidencia que queda después' }) @IsOptional() @IsString() beforeId?: string | null;
  @ApiProperty({ required: false, description: 'Sprint destino (null = backlog)' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  sprintId?: string | null;
}

export class BulkDto {
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) ids!: string[];
  // Sin validadores, el ValidationPipe (whitelist) descarta la propiedad y llega undefined al servicio
  @ApiProperty({ type: UpdateIssueDto }) @IsObject() @ValidateNested() @Type(() => UpdateIssueDto) patch!: UpdateIssueDto;
}

export class LinkDto {
  @ApiProperty() @IsString() targetIssueId!: string;
  @ApiProperty({ enum: LinkType }) @IsEnum(LinkType) type!: LinkType;
}

/** Filtros de listado (query string). Decorados para que el ValidationPipe no los descarte. */
export class IssueQuery {
  @IsOptional() @IsEnum(IssueStatus) status?: IssueStatus;
  @IsOptional() @IsEnum(IssueType) type?: IssueType;
  @IsOptional() @IsEnum(Priority) priority?: Priority;
  /** id | 'me' | 'none' */
  @IsOptional() @IsString() assignee?: string;
  /** id | 'backlog' | 'active' */
  @IsOptional() @IsString() sprint?: string;
  @IsOptional() @IsString() label?: string;
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsString() epic?: string;
  @IsOptional() @IsString() overdue?: string;
  @IsOptional() @IsString() includeDone?: string;
}
