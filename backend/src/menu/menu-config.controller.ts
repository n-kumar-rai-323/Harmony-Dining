import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';

import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types';
import { auditContext } from '../common/request-context';
import { MenuConfigService } from './menu-config.service';
import { MenuTemplateService } from './templates/menu-template.service';
import {
  ApplyTemplateDto,
  CreateAddOnDto,
  CreateDietaryDto,
  CreateGroupDto,
  CreateSubcategoryDto,
  CreateVariantGroupDto,
  ReorderDto,
  UpdateAddOnDto,
  UpdateDietaryDto,
  UpdateGroupDto,
  UpdateSubcategoryDto,
  UpdateVariantGroupDto,
} from './dto';

const truthy = (v?: string) => v === 'true' || v === '1';

/**
 * Menu configuration: groups, dietary options, subcategories, variant groups,
 * add-ons and templates. Reads need menu.read, edits menu.create/update,
 * archiving menu.delete. Applying a template is an admin-level action
 * (menu.delete) because it creates many records at once.
 */
@Controller('admin/menu')
export class MenuConfigController {
  constructor(
    private readonly cfg: MenuConfigService,
    private readonly templates: MenuTemplateService,
  ) {}

  private ctx(req: Request, actor: AuthenticatedUser) {
    return auditContext(req, actor);
  }

  // ---------- groups ----------
  @RequirePermissions('menu.read') @Get('groups')
  listGroups(@Query('archived') a?: string) {
    return this.cfg.listGroups(truthy(a));
  }
  @RequirePermissions('menu.create') @Post('groups')
  createGroup(@Body() d: CreateGroupDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.createGroup(d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Post('groups/reorder') @HttpCode(200)
  async reorderGroups(@Body() d: ReorderDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    await this.cfg.reorderGroups(d, this.ctx(r, u));
    return { ok: true };
  }
  @RequirePermissions('menu.update') @Patch('groups/:id')
  updateGroup(@Param('id') id: string, @Body() d: UpdateGroupDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.updateGroup(id, d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Post('groups/:id/restore') @HttpCode(200)
  restoreGroup(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.restoreGroup(id, this.ctx(r, u));
  }
  @RequirePermissions('menu.delete') @Delete('groups/:id')
  archiveGroup(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.archiveGroup(id, this.ctx(r, u));
  }

  // ---------- dietary ----------
  @RequirePermissions('menu.read') @Get('dietary')
  listDietary(@Query('archived') a?: string) {
    return this.cfg.listDietary(truthy(a));
  }
  @RequirePermissions('menu.create') @Post('dietary')
  createDietary(@Body() d: CreateDietaryDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.createDietary(d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Post('dietary/reorder') @HttpCode(200)
  async reorderDietary(@Body() d: ReorderDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    await this.cfg.reorderDietary(d, this.ctx(r, u));
    return { ok: true };
  }
  @RequirePermissions('menu.update') @Patch('dietary/:id')
  updateDietary(@Param('id') id: string, @Body() d: UpdateDietaryDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.updateDietary(id, d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Post('dietary/:id/restore') @HttpCode(200)
  restoreDietary(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.restoreDietary(id, this.ctx(r, u));
  }
  @RequirePermissions('menu.delete') @Delete('dietary/:id')
  archiveDietary(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.archiveDietary(id, this.ctx(r, u));
  }

  // ---------- subcategories ----------
  @RequirePermissions('menu.read') @Get('subcategories')
  listSubcategories(@Query('categoryId') c?: string, @Query('archived') a?: string) {
    return this.cfg.listSubcategories(c, truthy(a));
  }
  @RequirePermissions('menu.create') @Post('subcategories')
  createSubcategory(@Body() d: CreateSubcategoryDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.createSubcategory(d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Post('subcategories/reorder') @HttpCode(200)
  async reorderSubcategories(@Body() d: ReorderDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    await this.cfg.reorderSubcategories(d, this.ctx(r, u));
    return { ok: true };
  }
  @RequirePermissions('menu.update') @Patch('subcategories/:id')
  updateSubcategory(@Param('id') id: string, @Body() d: UpdateSubcategoryDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.updateSubcategory(id, d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Post('subcategories/:id/restore') @HttpCode(200)
  restoreSubcategory(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.restoreSubcategory(id, this.ctx(r, u));
  }
  @RequirePermissions('menu.delete') @Delete('subcategories/:id')
  archiveSubcategory(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.archiveSubcategory(id, this.ctx(r, u));
  }

  // ---------- variant groups ----------
  @RequirePermissions('menu.read') @Get('variant-groups')
  listVariantGroups(@Query('archived') a?: string) {
    return this.cfg.listVariantGroups(truthy(a));
  }
  @RequirePermissions('menu.create') @Post('variant-groups')
  createVariantGroup(@Body() d: CreateVariantGroupDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.createVariantGroup(d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Patch('variant-groups/:id')
  updateVariantGroup(@Param('id') id: string, @Body() d: UpdateVariantGroupDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.updateVariantGroup(id, d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Post('variant-groups/:id/restore') @HttpCode(200)
  restoreVariantGroup(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.restoreVariantGroup(id, this.ctx(r, u));
  }
  @RequirePermissions('menu.delete') @Delete('variant-groups/:id')
  archiveVariantGroup(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.archiveVariantGroup(id, this.ctx(r, u));
  }

  // ---------- add-ons ----------
  @RequirePermissions('menu.read') @Get('add-ons')
  listAddOns(@Query('archived') a?: string) {
    return this.cfg.listAddOns(truthy(a));
  }
  @RequirePermissions('menu.create') @Post('add-ons')
  createAddOn(@Body() d: CreateAddOnDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.createAddOn(d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Patch('add-ons/:id')
  updateAddOn(@Param('id') id: string, @Body() d: UpdateAddOnDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.updateAddOn(id, d, this.ctx(r, u));
  }
  @RequirePermissions('menu.update') @Post('add-ons/:id/restore') @HttpCode(200)
  restoreAddOn(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.restoreAddOn(id, this.ctx(r, u));
  }
  @RequirePermissions('menu.delete') @Delete('add-ons/:id')
  archiveAddOn(@Param('id') id: string, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.cfg.archiveAddOn(id, this.ctx(r, u));
  }

  // ---------- templates ----------
  @RequirePermissions('menu.read') @Get('templates')
  listTemplates() {
    return this.templates.list();
  }
  @RequirePermissions('menu.read') @Get('templates/history')
  templateHistory() {
    return this.templates.history();
  }
  @RequirePermissions('menu.read') @Get('templates/:key/preview')
  previewTemplate(@Param('key') key: string) {
    return this.templates.preview(key);
  }
  @RequirePermissions('menu.delete') @Post('templates/:key/apply') @HttpCode(200)
  applyTemplate(@Param('key') key: string, @Body() d: ApplyTemplateDto, @CurrentUser() u: AuthenticatedUser, @Req() r: Request) {
    return this.templates.apply(key, d.version, this.ctx(r, u));
  }
}
