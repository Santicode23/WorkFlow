import { Module } from '@nestjs/common';
import { CollabService } from './collab.service';
import { IssuesController } from './issues.controller';
import { IssuesService } from './issues.service';

@Module({
  controllers: [IssuesController],
  providers: [IssuesService, CollabService],
  exports: [IssuesService],
})
export class IssuesModule {}
