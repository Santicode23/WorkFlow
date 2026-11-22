import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Methodology, ProjectRole } from '@prisma/client';
import { IsEnum, IsIn, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateProjectDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @ApiProperty({ required: false, description: 'Clave corta, ej. WF' })
  @IsOptional()
  @Matches(/^[A-Z][A-Z0-9]{1,9}$/, { message: 'La clave debe tener 2-10 letras mayúsculas/números' })
  key?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiProperty({ enum: Methodology }) @IsEnum(Methodology) methodology!: Methodology;
  @ApiProperty({ required: false }) @IsOptional() @IsString() icon?: string;
  @ApiProperty({ required: false, enum: ['scrum-software', 'kanban', 'blank'] })
  @IsOptional()
  @IsIn(['scrum-software', 'kanban', 'blank'])
  template?: 'scrum-software' | 'kanban' | 'blank';
}

export class UpdateProjectDto extends PartialType(CreateProjectDto) {
  @ApiProperty({ required: false }) @IsOptional() @IsObject() wipLimits?: Record<string, number>;
  @ApiProperty({ required: false }) @IsOptional() @IsString() leadId?: string;
}

export class UpdateMemberDto {
  @ApiProperty({ enum: ProjectRole }) @IsEnum(ProjectRole) role!: ProjectRole;
}

export class LabelDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(40) name!: string;
}
