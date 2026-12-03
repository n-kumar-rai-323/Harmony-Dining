import { Module } from '@nestjs/common';
import { MenuAdminController } from './menu-admin.controller';
import { MenuPublicController } from './menu-public.controller';
import { MenuService } from './menu.service';
import { MenuPublicService } from './menu-public.service';
import { MenuConfigController } from './menu-config.controller';
import { MenuConfigService } from './menu-config.service';
import { MenuTemplateService } from './templates/menu-template.service';

@Module({
  controllers: [MenuAdminController, MenuConfigController, MenuPublicController],
  providers: [MenuService, MenuConfigService, MenuTemplateService, MenuPublicService],
  exports: [MenuPublicService],
})
export class MenuModule {}
