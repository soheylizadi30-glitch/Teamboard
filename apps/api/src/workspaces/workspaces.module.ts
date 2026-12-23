import { Module } from '@nestjs/common';
import { WorkspaceRoleGuard } from './guards/workspace-role.guard';
import { WorkspacesController } from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

@Module({
  controllers: [WorkspacesController],
  // Exported so later modules (projects, tasks) can protect their routes too.
  providers: [WorkspacesService, WorkspaceRoleGuard],
  exports: [WorkspaceRoleGuard],
})
export class WorkspacesModule {}
