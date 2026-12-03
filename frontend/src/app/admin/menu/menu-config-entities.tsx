'use client';

import { useState } from 'react';

import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import RestoreRoundedIcon from '@mui/icons-material/RestoreRounded';
import CategoryRoundedIcon from '@mui/icons-material/CategoryRounded';

import { ConfirmDialog, DialogHeader, QueryBoundary } from '@/components/admin/ui';
import { useToast } from '@/components/admin/toast';
import { useAdminQuery } from '@/lib/admin/use-admin-query';
import {
  menuApi,
  MENU_PATH,
  type DietaryOption,
  type MenuCategory,
  type MenuGroupConfig,
  type MenuSubcategory,
} from '@/lib/admin/resources/menu';
import {
  ColorField,
  errMsg,
  HEX_RE,
  SortableList,
  StaticRow,
  Swatch,
  tid,
  useConfigList,
} from './menu-config-shared';

export type PanelPerms = {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  onChanged: () => void;
};

const reorderBody = (ids: string[]) => ({ items: ids.map((id, sortOrder) => ({ id, sortOrder })) });

/* ------------------------- groups & dietary (shared) ------------------------- */

type Entity = MenuGroupConfig | DietaryOption;
type EntityForm = {
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  isActive: boolean;
};

type EntityConfig = {
  prefix: 'group' | 'dietary';
  noun: string;
  path: string;
  countLabel: (n: number) => string;
  hint: string;
  helper?: string;
  create: (b: EntityForm) => Promise<unknown>;
  update: (id: string, b: Partial<EntityForm>) => Promise<unknown>;
  archive: (id: string) => Promise<unknown>;
  restore: (id: string) => Promise<unknown>;
  reorder: (ids: string[]) => Promise<unknown>;
};

const countOf = (e: Entity): number => {
  const c = e._count as { categories?: number; items?: number } | undefined;
  return c?.categories ?? c?.items ?? 0;
};

const GROUP_CFG: EntityConfig = {
  prefix: 'group',
  noun: 'group',
  path: `${MENU_PATH}/groups`,
  hint: 'Groups are the top-level sections of your menu (for example Food or Drinks). Each category belongs to one group.',
  countLabel: (n) => `${n} categor${n === 1 ? 'y' : 'ies'}`,
  create: (b) => menuApi.createGroup(b),
  update: (id, b) => menuApi.updateGroup(id, b),
  archive: (id) => menuApi.archiveGroup(id),
  restore: (id) => menuApi.restoreGroup(id),
  reorder: (ids) => menuApi.reorderGroups(reorderBody(ids)),
};

const DIETARY_CFG: EntityConfig = {
  prefix: 'dietary',
  noun: 'dietary option',
  path: `${MENU_PATH}/dietary`,
  hint: 'Dietary options classify items (for example Veg or Non-veg). The "None" option means no classification.',
  helper: 'Vegan and Jain are suggested defaults, not verified Harmony classifications.',
  countLabel: (n) => `${n} item${n === 1 ? '' : 's'}`,
  create: (b) => menuApi.createDietary(b),
  update: (id, b) => menuApi.updateDietary(id, b),
  archive: (id) => menuApi.archiveDietary(id),
  restore: (id) => menuApi.restoreDietary(id),
  reorder: (ids) => menuApi.reorderDietary(reorderBody(ids)),
};

function EntityDialog({
  cfg,
  entity,
  onClose,
  onSaved,
}: {
  cfg: EntityConfig;
  entity: Entity | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(entity?.name ?? '');
  const [description, setDescription] = useState(entity?.description ?? '');
  const [icon, setIcon] = useState(entity?.icon ?? '');
  const [color, setColor] = useState(entity?.color ?? '');
  const [isActive, setIsActive] = useState(entity?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const nameError = touched && !name.trim() ? 'Name is required' : null;
  const colorError = color !== '' && !HEX_RE.test(color);

  async function save() {
    setTouched(true);
    if (!name.trim() || colorError) return;
    setSaving(true);
    setError(null);
    const body: EntityForm = {
      name: name.trim(),
      description: description.trim() || null,
      icon: icon.trim() || null,
      color: color || null,
      isActive,
    };
    try {
      if (entity) await cfg.update(entity.id, body);
      else await cfg.create(body);
      toast.success(`${cfg.noun[0].toUpperCase()}${cfg.noun.slice(1)} saved`);
      onSaved();
    } catch (e) {
      const m = errMsg(e);
      setError(m);
      toast.error(m);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogHeader
        icon={CategoryRoundedIcon}
        title={entity ? `Edit ${cfg.noun}` : `Add ${cfg.noun}`}
        onClose={saving ? undefined : onClose}
      />
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            size="small"
            label="Name"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={!!nameError}
            helperText={nameError}
            slotProps={{ htmlInput: tid(`${cfg.prefix}-name`) }}
          />
          <TextField
            size="small"
            label="Description"
            multiline
            minRows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            slotProps={{ htmlInput: tid(`${cfg.prefix}-description`) }}
          />
          <TextField
            size="small"
            label="Icon (text or emoji)"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            slotProps={{ htmlInput: tid(`${cfg.prefix}-icon`) }}
          />
          <ColorField value={color} onChange={setColor} testId={`${cfg.prefix}-color`} />
          <FormControlLabel
            control={
              <Switch
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                slotProps={{ input: tid(`${cfg.prefix}-active`) as never }}
              />
            }
            label="Active"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={save}
          disabled={saving}
          data-testid={`${cfg.prefix}-save`}
        >
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function EntityPanel({ cfg, canCreate, canUpdate, canDelete, onChanged }: PanelPerms & { cfg: EntityConfig }) {
  const toast = useToast();
  const [showArchived, setShowArchived] = useState(false);
  const list = useConfigList<Entity>(cfg.path, showArchived);
  const [dialog, setDialog] = useState<{ entity: Entity | null } | null>(null);
  const [toArchive, setToArchive] = useState<Entity | null>(null);
  const [busy, setBusy] = useState(false);
  const p = cfg.prefix;

  function changed() {
    list.reload();
    onChanged();
  }

  async function toggleActive(e: Entity) {
    try {
      await cfg.update(e.id, { isActive: !e.isActive });
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function doArchive() {
    if (!toArchive) return;
    setBusy(true);
    try {
      await cfg.archive(toArchive.id);
      toast.success(`${toArchive.name} archived`);
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
      setToArchive(null);
    }
  }

  async function doRestore(e: Entity) {
    try {
      await cfg.restore(e.id);
      toast.success(`${e.name} restored`);
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  const info = (e: Entity) => (
    <>
      {p === 'group' ? (
        <Swatch color={e.color} />
      ) : (
        <Box
          sx={{
            width: 14,
            height: 14,
            borderRadius: '3px',
            flexShrink: 0,
            border: '2px solid',
            borderColor: e.color && HEX_RE.test(e.color) ? e.color : 'grey.500',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Box
            sx={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              bgcolor: e.color && HEX_RE.test(e.color) ? e.color : 'grey.500',
            }}
          />
        </Box>
      )}
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography sx={{ fontWeight: 600 }}>{e.name}</Typography>
          {e.icon && <Chip size="small" variant="outlined" label={e.icon} />}
          <Chip size="small" label={cfg.countLabel(countOf(e))} />
        </Stack>
        {e.description && (
          <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
            {e.description}
          </Typography>
        )}
      </Box>
    </>
  );

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        {cfg.hint}
      </Typography>
      {cfg.helper && <Alert severity="info">{cfg.helper}</Alert>}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between' }}>
        <FormControlLabel
          control={
            <Switch
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              slotProps={{ input: tid(`${p}-show-archived`) as never }}
            />
          }
          label="Show archived"
        />
        {canCreate && (
          <Button
            variant="contained"
            startIcon={<AddRoundedIcon />}
            onClick={() => setDialog({ entity: null })}
            data-testid={`${p}-add`}
          >
            Add {cfg.noun}
          </Button>
        )}
      </Stack>

      <QueryBoundary loading={list.loading} error={list.error} onRetry={list.reload}>
        {list.active.length === 0 ? (
          <Alert severity="info">No {cfg.noun}s yet. {canCreate ? `Use "Add ${cfg.noun}" to create one.` : ''}</Alert>
        ) : (
          <SortableList
            items={list.active}
            enabled={canUpdate}
            prefix={p}
            onReorder={async (ids) => {
              await cfg.reorder(ids);
              changed();
            }}
            renderItem={(e) => (
              <>
                {info(e)}
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
                  <Switch
                    size="small"
                    checked={e.isActive}
                    disabled={!canUpdate}
                    onChange={() => toggleActive(e)}
                    slotProps={{ input: { ...tid(`${p}-active-${e.id}`), 'aria-label': 'Active' } as never }}
                  />
                  {canUpdate && (
                    <IconButton size="small" aria-label="Edit" data-testid={`${p}-edit-${e.id}`} onClick={() => setDialog({ entity: e })}>
                      <EditRoundedIcon fontSize="small" />
                    </IconButton>
                  )}
                  {canDelete && (
                    <IconButton size="small" aria-label="Archive" data-testid={`${p}-archive-${e.id}`} onClick={() => setToArchive(e)}>
                      <ArchiveOutlinedIcon fontSize="small" />
                    </IconButton>
                  )}
                </Stack>
              </>
            )}
          />
        )}
        {showArchived && list.archived.length > 0 && (
          <Stack spacing={1} sx={{ mt: 2 }}>
            <Typography variant="overline" color="text.secondary">
              Archived
            </Typography>
            {list.archived.map((e) => (
              <StaticRow key={e.id} testId={`${p}-row-${e.id}`}>
                {info(e)}
                {canUpdate && (
                  <Button size="small" startIcon={<RestoreRoundedIcon />} data-testid={`${p}-restore-${e.id}`} onClick={() => doRestore(e)}>
                    Restore
                  </Button>
                )}
              </StaticRow>
            ))}
          </Stack>
        )}
      </QueryBoundary>

      {dialog && (
        <EntityDialog
          cfg={cfg}
          entity={dialog.entity}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            changed();
          }}
        />
      )}
      <ConfirmDialog
        open={!!toArchive}
        title={`Archive ${cfg.noun}?`}
        body={`"${toArchive?.name ?? ''}" will be hidden. It can be restored later. This is refused while it is still in use.`}
        confirmLabel="Archive"
        destructive
        busy={busy}
        onConfirm={doArchive}
        onCancel={() => setToArchive(null)}
      />
    </Stack>
  );
}

export function GroupsPanel(props: PanelPerms) {
  return <EntityPanel cfg={GROUP_CFG} {...props} />;
}

export function DietaryPanel(props: PanelPerms) {
  return <EntityPanel cfg={DIETARY_CFG} {...props} />;
}

/* ------------------------------ subcategories ------------------------------ */

function SubcatDialog({
  sub,
  categoryId,
  categories,
  onClose,
  onSaved,
}: {
  sub: MenuSubcategory | null;
  categoryId: string;
  categories: MenuCategory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(sub?.name ?? '');
  const [description, setDescription] = useState(sub?.description ?? '');
  const [isActive, setIsActive] = useState(sub?.isActive ?? true);
  const [catId, setCatId] = useState(sub?.categoryId ?? categoryId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const nameError = touched && !name.trim() ? 'Name is required' : null;

  async function save() {
    setTouched(true);
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      if (sub) {
        await menuApi.updateSubcategory(sub.id, {
          name: name.trim(),
          description: description.trim() || null,
          isActive,
          ...(catId !== sub.categoryId ? { categoryId: catId } : {}),
        });
      } else {
        await menuApi.createSubcategory({
          categoryId: catId,
          name: name.trim(),
          description: description.trim() || undefined,
        });
      }
      toast.success('Subcategory saved');
      onSaved();
    } catch (e) {
      const m = errMsg(e);
      setError(m);
      toast.error(m);
    } finally {
      setSaving(false);
    }
  }

  const label = (c: MenuCategory) => `${c.groupConfig?.name ?? 'No group'} · ${c.name}`;

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogHeader
        icon={CategoryRoundedIcon}
        title={sub ? 'Edit subcategory' : 'Add subcategory'}
        onClose={saving ? undefined : onClose}
      />
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            size="small"
            label="Name"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={!!nameError}
            helperText={nameError}
            slotProps={{ htmlInput: tid('subcat-name') }}
          />
          <TextField
            size="small"
            label="Description"
            multiline
            minRows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <TextField
            size="small"
            select
            label="Category"
            value={catId}
            onChange={(e) => setCatId(e.target.value)}
            helperText={sub ? 'Moving is refused while the subcategory holds items.' : undefined}
            data-testid="subcat-dialog-category"
          >
            {categories.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {label(c)}
              </MenuItem>
            ))}
          </TextField>
          <FormControlLabel
            control={<Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />}
            label="Active"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={save} disabled={saving} data-testid="subcat-save">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function SubcategoriesPanel({ canCreate, canUpdate, canDelete, onChanged }: PanelPerms) {
  const toast = useToast();
  const cats = useAdminQuery<MenuCategory[]>(`${MENU_PATH}/categories`);
  const categories = (cats.data ?? []).filter((c) => !c.deletedAt);
  const [picked, setPicked] = useState<string | null>(null);
  const categoryId = categories.some((c) => c.id === picked) ? picked! : (categories[0]?.id ?? '');
  const [showArchived, setShowArchived] = useState(false);
  const list = useConfigList<MenuSubcategory>(
    categoryId ? `${MENU_PATH}/subcategories?categoryId=${categoryId}` : '',
    showArchived,
  );
  const [dialog, setDialog] = useState<{ sub: MenuSubcategory | null } | null>(null);
  const [toArchive, setToArchive] = useState<MenuSubcategory | null>(null);
  const [busy, setBusy] = useState(false);

  function changed() {
    list.reload();
    cats.reload();
    onChanged();
  }

  async function toggleActive(s: MenuSubcategory) {
    try {
      await menuApi.updateSubcategory(s.id, { isActive: !s.isActive });
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function doArchive() {
    if (!toArchive) return;
    setBusy(true);
    try {
      await menuApi.archiveSubcategory(toArchive.id);
      toast.success(`${toArchive.name} archived`);
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
      setToArchive(null);
    }
  }

  async function doRestore(s: MenuSubcategory) {
    try {
      await menuApi.restoreSubcategory(s.id);
      toast.success(`${s.name} restored`);
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  const info = (s: MenuSubcategory) => (
    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 600 }}>{s.name}</Typography>
        {s.isSuggested && <Chip size="small" color="info" variant="outlined" label="suggested" />}
        <Chip size="small" label={`${s._count?.items ?? 0} item${(s._count?.items ?? 0) === 1 ? '' : 's'}`} />
      </Stack>
      {s.description && (
        <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
          {s.description}
        </Typography>
      )}
    </Box>
  );

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        Subcategories are optional. Use them to split a large category (for example Momo into Steam and Fried); items can
        also sit directly in a category.
      </Typography>
      <QueryBoundary loading={cats.loading} error={cats.error} onRetry={cats.reload}>
        {categories.length === 0 ? (
          <Alert severity="info">Create a category first, then add subcategories to it.</Alert>
        ) : (
          <>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
              <TextField
                size="small"
                select
                label="Category"
                value={categoryId}
                onChange={(e) => setPicked(e.target.value)}
                sx={{ minWidth: { sm: 320 } }}
                data-testid="subcat-category-select"
              >
                {categories.map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.groupConfig?.name ?? 'No group'} · {c.name}
                  </MenuItem>
                ))}
              </TextField>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={showArchived}
                      onChange={(e) => setShowArchived(e.target.checked)}
                      slotProps={{ input: tid('subcat-show-archived') as never }}
                    />
                  }
                  label="Show archived"
                />
                {canCreate && (
                  <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setDialog({ sub: null })} data-testid="subcat-add">
                    Add subcategory
                  </Button>
                )}
              </Stack>
            </Stack>
            <QueryBoundary loading={list.loading} error={list.error} onRetry={list.reload}>
              {list.active.length === 0 ? (
                <Alert severity="info">This category has no subcategories. That is fine, they are optional.</Alert>
              ) : (
                <SortableList
                  items={list.active}
                  enabled={canUpdate}
                  prefix="subcat"
                  onReorder={async (ids) => {
                    await menuApi.reorderSubcategories(reorderBody(ids));
                    changed();
                  }}
                  renderItem={(s) => (
                    <>
                      {info(s)}
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
                        <Switch
                          size="small"
                          checked={s.isActive}
                          disabled={!canUpdate}
                          onChange={() => toggleActive(s)}
                          slotProps={{ input: { ...tid(`subcat-active-${s.id}`), 'aria-label': 'Active' } as never }}
                        />
                        {canUpdate && (
                          <IconButton size="small" aria-label="Edit" data-testid={`subcat-edit-${s.id}`} onClick={() => setDialog({ sub: s })}>
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                        )}
                        {canDelete && (
                          <IconButton size="small" aria-label="Archive" data-testid={`subcat-archive-${s.id}`} onClick={() => setToArchive(s)}>
                            <ArchiveOutlinedIcon fontSize="small" />
                          </IconButton>
                        )}
                      </Stack>
                    </>
                  )}
                />
              )}
              {showArchived && list.archived.length > 0 && (
                <Stack spacing={1} sx={{ mt: 2 }}>
                  <Typography variant="overline" color="text.secondary">
                    Archived
                  </Typography>
                  {list.archived.map((s) => (
                    <StaticRow key={s.id} testId={`subcat-row-${s.id}`}>
                      {info(s)}
                      {canUpdate && (
                        <Button size="small" startIcon={<RestoreRoundedIcon />} data-testid={`subcat-restore-${s.id}`} onClick={() => doRestore(s)}>
                          Restore
                        </Button>
                      )}
                    </StaticRow>
                  ))}
                </Stack>
              )}
            </QueryBoundary>
          </>
        )}
      </QueryBoundary>
      {dialog && (
        <SubcatDialog
          sub={dialog.sub}
          categoryId={categoryId}
          categories={categories}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            changed();
          }}
        />
      )}
      <ConfirmDialog
        open={!!toArchive}
        title="Archive subcategory?"
        body={`"${toArchive?.name ?? ''}" will be hidden. It is refused while it still holds items.`}
        confirmLabel="Archive"
        destructive
        busy={busy}
        onConfirm={doArchive}
        onCancel={() => setToArchive(null)}
      />
    </Stack>
  );
}
