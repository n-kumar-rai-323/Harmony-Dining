'use client';

import { useState } from 'react';

import { Box, Tab, Tabs } from '@mui/material';

import { DietaryPanel, GroupsPanel, SubcategoriesPanel, type PanelPerms } from './menu-config-entities';
import { TemplatesPanel } from './menu-config-templates';
import { VariantsPanel } from './menu-config-variants';

const TABS = [
  { id: 'groups', label: 'Groups' },
  { id: 'subcategories', label: 'Subcategories' },
  { id: 'dietary', label: 'Dietary' },
  { id: 'variants', label: 'Variants & add-ons' },
  { id: 'templates', label: 'Templates' },
] as const;

export function MenuConfigPanels(props: PanelPerms) {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('groups');

  return (
    <Box>
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ borderBottom: 1, borderColor: 'divider', mb: 2.5 }}
      >
        {TABS.map((t) => (
          <Tab key={t.id} value={t.id} label={t.label} data-testid={`cfg-tab-${t.id}`} />
        ))}
      </Tabs>
      {tab === 'groups' && <GroupsPanel {...props} />}
      {tab === 'subcategories' && <SubcategoriesPanel {...props} />}
      {tab === 'dietary' && <DietaryPanel {...props} />}
      {tab === 'variants' && <VariantsPanel {...props} />}
      {tab === 'templates' && <TemplatesPanel {...props} />}
    </Box>
  );
}
