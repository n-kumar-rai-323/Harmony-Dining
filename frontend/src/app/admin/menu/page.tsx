'use client';

import { useEffect, useMemo, useState } from 'react';

import {
  alpha,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  FormControlLabel,
  IconButton,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Tabs,
  TablePagination,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import DragIndicatorRoundedIcon from '@mui/icons-material/DragIndicatorRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import RestaurantMenuRoundedIcon from '@mui/icons-material/RestaurantMenuRounded';
import CategoryRoundedIcon from '@mui/icons-material/CategoryRounded';
import RemoveShoppingCartRoundedIcon from '@mui/icons-material/RemoveShoppingCartRounded';
import ImageRoundedIcon from '@mui/icons-material/ImageRounded';
import ViewListRoundedIcon from '@mui/icons-material/ViewListRounded';
import ViewModuleRoundedIcon from '@mui/icons-material/ViewModuleRounded';
import RestoreFromTrashRoundedIcon from '@mui/icons-material/RestoreFromTrashRounded';
import SwapVertRoundedIcon from '@mui/icons-material/SwapVertRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';

import { ConfirmDialog, DialogHeader, FilterBar, PageHeader, QueryBoundary, StatCard } from '@/components/admin/ui';
import { DataTable, type Column } from '@/components/admin/data-table';
import { useToast } from '@/components/admin/toast';
import { useAdminQuery } from '@/lib/admin/use-admin-query';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminAuth } from '@/lib/admin/auth-context';
import { AdminApiError } from '@/lib/admin/api';
import type { Paginated } from '@/lib/admin/types';
import {
  menuApi,
  MENU_PATH,
  publishBlocker,
  type AddOn,
  type BulkAction,
  type DietaryOption,
  type MenuCategory,
  type MenuGroupConfig,
  type MenuItem as MenuItemT,
  type VariantGroup,
} from '@/lib/admin/resources/menu';
import { CategoryDialog, DietaryMark, ItemDialog } from './menu-dialogs';
import { MenuConfigPanels } from './menu-config-panels';
import { InlinePrice } from './inline-price';

/* ----------------------------------------------------------- reorder dialog */

type Orderable = { id: string; label: string };

/** Drag-and-drop (plus arrow buttons) ordering list used for categories and items. */
function ReorderDialog({
  title,
  rows,
  onClose,
  onSave,
}: {
  title: string;
  rows: Orderable[];
  onClose: () => void;
  onSave: (ids: string[]) => Promise<void>;
}) {
  const [order, setOrder] = useState(rows);
  const [dragId, setDragId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [row] = next.splice(from, 1);
    next.splice(to, 0, row);
    setOrder(next);
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogHeader icon={SwapVertRoundedIcon} title={title} onClose={saving ? undefined : onClose} />
      <DialogContent dividers>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
          Drag rows, or use the arrows, then save.
        </Typography>
        <Stack spacing={0.5} data-testid="reorder-list">
          {order.map((r, i) => (
            <Paper
              key={r.id}
              variant="outlined"
              draggable
              data-testid={`reorder-row-${r.id}`}
              onDragStart={() => setDragId(r.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (!dragId) return;
                move(order.findIndex((x) => x.id === dragId), i);
                setDragId(null);
              }}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.25, opacity: dragId === r.id ? 0.5 : 1 }}
            >
              <DragIndicatorRoundedIcon fontSize="small" color="disabled" />
              <Typography variant="body2" sx={{ flex: 1 }} noWrap>{r.label}</Typography>
              <IconButton size="small" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="Move up" data-testid={`reorder-up-${r.id}`}>
                <ArrowUpwardRoundedIcon fontSize="small" />
              </IconButton>
              <IconButton size="small" onClick={() => move(i, i + 1)} disabled={i === order.length - 1} aria-label="Move down" data-testid={`reorder-down-${r.id}`}>
                <ArrowDownwardRoundedIcon fontSize="small" />
              </IconButton>
            </Paper>
          ))}
        </Stack>
        {error && <Typography variant="caption" color="error">{error}</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button
          variant="contained"
          disabled={saving}
          data-testid="reorder-save"
          onClick={async () => {
            setSaving(true);
            setError('');
            try {
              await onSave(order.map((r) => r.id));
            } catch (err) {
              setError(err instanceof AdminApiError ? err.messages[0] : 'Could not save the order');
              setSaving(false);
            }
          }}
        >
          {saving ? 'Saving…' : 'Save order'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* --------------------------------------------------------------------- page */

export default function AdminMenuPage() {
  const { hasPermission } = useAdminAuth();
  const canCreate = hasPermission('menu.create');
  const canUpdate = hasPermission('menu.update');
  const canPublish = hasPermission('menu.publish');
  const canDelete = hasPermission('menu.delete');
  const toast = useToast();

  const [tab, setTab] = useState<'items' | 'config'>('items');
  const [showArchived, setShowArchived] = useState(false);
  const [view, setView] = useState<'cards' | 'list'>('cards');

  const cats = useAdminQuery<MenuCategory[]>(`${MENU_PATH}/categories${showArchived ? '?archived=true' : ''}`);
  const groupsQ = useAdminQuery<MenuGroupConfig[]>(`${MENU_PATH}/groups`);
  const dietaryQ = useAdminQuery<DietaryOption[]>(`${MENU_PATH}/dietary`);
  const addOnsQ = useAdminQuery<AddOn[]>(`${MENU_PATH}/add-ons`);
  const vgroupsQ = useAdminQuery<VariantGroup[]>(`${MENU_PATH}/variant-groups`);

  const [selectedCat, setSelectedCat] = useState<string>('');
  const [selectedSub, setSelectedSub] = useState<string>('');

  const items = useAdminList<MenuItemT>(`${MENU_PATH}/items`, { pageSize: 50 });
  const totalItemsStat = useAdminQuery<Paginated<unknown>>(`${MENU_PATH}/items?pageSize=1`);
  const outOfStockStat = useAdminQuery<Paginated<unknown>>(`${MENU_PATH}/items?pageSize=1&isAvailable=false`);
  const reviewStat = useAdminQuery<Paginated<unknown>>(`${MENU_PATH}/items?pageSize=1&needsReview=true`);
  const setItemParam = items.setParam;
  const [searchInput, setSearchInput] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    setItemParam('categoryId', selectedCat || undefined);
    setItemParam('subcategoryId', selectedSub || undefined);
  }, [selectedCat, selectedSub, setItemParam]);

  useEffect(() => {
    setItemParam('archived', showArchived || undefined);
  }, [showArchived, setItemParam]);

  useEffect(() => {
    const t = setTimeout(() => setItemParam('search', searchInput.trim() || undefined), 400);
    return () => clearTimeout(t);
  }, [searchInput, setItemParam]);

  const groups = useMemo(() => (groupsQ.data ?? []).filter((g) => !g.archivedAt), [groupsQ.data]);
  const grouped = useMemo(() => {
    const map = new Map<string, MenuCategory[]>();
    for (const g of groups) map.set(g.id, []);
    const orphan: MenuCategory[] = [];
    for (const c of cats.data ?? []) {
      const list = c.groupId ? map.get(c.groupId) : undefined;
      if (list) list.push(c);
      else orphan.push(c);
    }
    return { map, orphan };
  }, [groups, cats.data]);

  const [catMenu, setCatMenu] = useState<{ anchor: HTMLElement; cat: MenuCategory } | null>(null);
  const [catDialog, setCatDialog] = useState<MenuCategory | 'new' | null>(null);
  const [confirmCat, setConfirmCat] = useState<MenuCategory | null>(null);
  const [reorder, setReorder] = useState<{ title: string; rows: Orderable[]; save: (ids: string[]) => Promise<void> } | null>(null);

  const [itemMenu, setItemMenu] = useState<{ anchor: HTMLElement; row: MenuItemT } | null>(null);
  const [itemDialog, setItemDialog] = useState<MenuItemT | 'new' | null>(null);
  const [confirmItem, setConfirmItem] = useState<MenuItemT | null>(null);
  const [busy, setBusy] = useState(false);

  function reloadAll() {
    cats.reload();
    items.reload();
    totalItemsStat.reload();
    outOfStockStat.reload();
    reviewStat.reload();
  }

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      reloadAll();
    } catch (err) {
      toast.error(err instanceof AdminApiError ? err.messages[0] : 'Action failed');
    } finally {
      setBusy(false);
      setCatMenu(null);
      setItemMenu(null);
      setConfirmCat(null);
      setConfirmItem(null);
    }
  }

  async function bulk(action: BulkAction) {
    setBusy(true);
    try {
      const res = await menuApi.bulkItems(selectedIds, action);
      if (res.failed.length > 0) {
        toast.error(`${res.updated.length} updated, ${res.failed.length} failed: ${res.failed[0].reason}`);
      } else {
        toast.success(`${res.updated.length} item(s) updated`);
      }
      setSelected(new Set());
      reloadAll();
    } catch (err) {
      toast.error(err instanceof AdminApiError ? err.messages[0] : 'Bulk action failed');
    } finally {
      setBusy(false);
    }
  }

  const rows = items.data?.items ?? [];
  // Selection only counts rows that are still on screen (filters/pages change the list).
  const selectedIds = rows.filter((r) => selected.has(r.id)).map((r) => r.id);
  const allSelected = rows.length > 0 && selectedIds.length === rows.length;

  const columns: Column<MenuItemT>[] = [
    {
      key: 'select',
      header: '',
      width: 44,
      render: (r) => (
        <Checkbox
          size="small"
          checked={selected.has(r.id)}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const next = new Set(selected);
            if (e.target.checked) next.add(r.id);
            else next.delete(r.id);
            setSelected(next);
          }}
          slotProps={{ input: { 'aria-label': `Select ${r.name}`, 'data-testid': `item-select-${r.id}` } as React.InputHTMLAttributes<HTMLInputElement> }}
        />
      ),
    },
    {
      key: 'name',
      header: 'Item',
      width: '34%',
      render: (r) => (
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }} data-testid={`item-row-${r.name}`}>
          {r.media?.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.media.url} alt="" style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} />
          ) : (
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: 1.5,
                flexShrink: 0,
                display: 'grid',
                placeItems: 'center',
                bgcolor: (t) => alpha(t.palette.primary.main, 0.08),
                color: 'primary.main',
              }}
            >
              <ImageRoundedIcon fontSize="small" />
            </Box>
          )}
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.25 }}>
              {r.dietaryOption && <DietaryMark option={r.dietaryOption} />}
              <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{r.name}</Typography>
              {r.isFeatured && <Chip size="small" label="Featured" color="primary" variant="outlined" sx={{ height: 20 }} />}
            </Stack>
            {r.description && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
              >
                {r.description}
              </Typography>
            )}
          </Box>
        </Stack>
      ),
    },
    {
      key: 'cat',
      header: 'Category',
      width: 150,
      render: (r) => (
        <Box>
          <Typography variant="body2">{r.category.name}</Typography>
          {r.subcategory && <Typography variant="caption" color="text.secondary">{r.subcategory.name}</Typography>}
        </Box>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      width: 100,
      render: (r) => <InlinePrice item={r} canEdit={canUpdate} onSaved={reloadAll} />,
    },
    { key: 'variants', header: 'Variants', width: 70, align: 'right', render: (r) => r.variants.length || '—' },
    {
      key: 'status',
      header: 'Status',
      width: 140,
      render: (r) => {
        const blocker = publishBlocker(r);
        return (
          <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {r.deletedAt ? (
              <Chip size="small" label="Archived" />
            ) : (
              <Chip size="small" label={r.status} color={r.status === 'PUBLISHED' ? 'success' : 'default'} />
            )}
            {r.reviewStatus === 'PENDING_REVIEW' && <Chip size="small" label="Needs review" color="warning" variant="outlined" />}
            {blocker && r.reviewStatus !== 'PENDING_REVIEW' && r.status === 'DRAFT' && (
              <Chip size="small" label={blocker} variant="outlined" />
            )}
            {!r.isAvailable && <Chip size="small" label="Out of stock" color="error" variant="outlined" />}
          </Stack>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      width: 48,
      align: 'right',
      render: (r) =>
        canUpdate || canPublish || canDelete ? (
          <IconButton
            size="small"
            disabled={busy}
            data-testid={`item-menu-${r.id}`}
            onClick={(e) => {
              e.stopPropagation();
              setItemMenu({ anchor: e.currentTarget, row: r });
            }}
          >
            <MoreVertRoundedIcon fontSize="small" />
          </IconButton>
        ) : null,
    },
  ];

  const selectedCategory = (cats.data ?? []).find((c) => c.id === selectedCat);
  const activeSubs = (selectedCategory?.subcategories ?? []).filter((s) => !s.archivedAt);

  return (
    <Box>
      <PageHeader
        title="Menu"
        subtitle="Add and edit your dishes. Click a price to change it. Groups, templates and portion sizes are under Advanced setup."
        action={
          canCreate && tab === 'items' && (
            <Button variant="contained" size="large" sx={{ whiteSpace: 'nowrap', flexShrink: 0 }} startIcon={<AddRoundedIcon />} onClick={() => setItemDialog('new')} data-testid="add-item">
              Add dish
            </Button>
          )
        }
      />

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="items" label="Dishes" data-testid="tab-items" />
        <Tab value="config" label="Advanced setup" data-testid="tab-config" />
      </Tabs>

      {tab === 'config' && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          You usually do not need this page. Categories and veg / non-veg labels can be created straight from the dish form.
          Use this for groups, portion sizes, add-ons and ready-made menu templates.
        </Typography>
      )}

      {tab === 'config' && (
        <MenuConfigPanels
          canCreate={canCreate}
          canUpdate={canUpdate}
          canDelete={canDelete}
          onChanged={() => {
            cats.reload();
            groupsQ.reload();
            dietaryQ.reload();
            addOnsQ.reload();
            vgroupsQ.reload();
          }}
        />
      )}

      {tab === 'items' && (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(4, minmax(0, 1fr))' }, gap: 2, mb: 3 }}>
            <StatCard label="Total items" value={totalItemsStat.data?.total ?? '—'} icon={RestaurantMenuRoundedIcon} />
            <StatCard label="Categories" value={cats.data?.filter((c) => !c.deletedAt).length ?? '—'} icon={CategoryRoundedIcon} />
            <StatCard
              label="Needs review"
              value={reviewStat.data?.total ?? '—'}
              icon={VisibilityOffRoundedIcon}
              color={reviewStat.data && reviewStat.data.total > 0 ? 'warning' : 'primary'}
            />
            <StatCard
              label="Out of stock"
              value={outOfStockStat.data?.total ?? '—'}
              icon={RemoveShoppingCartRoundedIcon}
              color={outOfStockStat.data && outOfStockStat.data.total > 0 ? 'error' : 'primary'}
              emphasis={Boolean(outOfStockStat.data && outOfStockStat.data.total > 0)}
            />
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '280px minmax(0, 1fr)' }, gap: 3 }}>
            {/* categories */}
            <Paper variant="outlined" sx={{ p: 1.5, alignSelf: 'start' }} data-testid="category-sidebar">
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="subtitle2">Categories</Typography>
                {canCreate && (
                  <IconButton size="small" onClick={() => setCatDialog('new')} data-testid="add-category" aria-label="Add category">
                    <AddRoundedIcon fontSize="small" />
                  </IconButton>
                )}
              </Stack>
              <ListItemButton
                selected={selectedCat === ''}
                onClick={() => {
                  setSelectedCat('');
                  setSelectedSub('');
                }}
                sx={{ borderRadius: 1 }}
              >
                <ListItemText primary="All items" slotProps={{ primary: { variant: 'body2' } }} />
              </ListItemButton>
              <QueryBoundary loading={(cats.loading && !cats.data) || (groupsQ.loading && !groupsQ.data)} error={cats.error ?? groupsQ.error} onRetry={cats.reload}>
                {groups.map((g) => {
                  const list = grouped.map.get(g.id) ?? [];
                  if (list.length === 0) return null;
                  return (
                    <Box key={g.id} sx={{ mt: 1 }} data-testid={`group-section-${g.key}`}>
                      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography variant="overline" color="text.secondary" sx={{ px: 1 }}>{g.name}</Typography>
                        {canUpdate && list.length > 1 && !showArchived && (
                          <Tooltip title="Reorder categories">
                            <IconButton
                              size="small"
                              data-testid={`reorder-categories-${g.key}`}
                              onClick={() =>
                                setReorder({
                                  title: `Reorder ${g.name} categories`,
                                  rows: list.filter((c) => !c.deletedAt).map((c) => ({ id: c.id, label: c.name })),
                                  save: async (ids) => {
                                    await menuApi.reorderCategories({ items: ids.map((id, i) => ({ id, sortOrder: i })) });
                                    toast.success('Order saved');
                                    setReorder(null);
                                    cats.reload();
                                  },
                                })
                              }
                            >
                              <SwapVertRoundedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Stack>
                      {list.map((c) => (
                        <Box key={c.id}>
                          <Stack direction="row" sx={{ alignItems: 'center' }}>
                            <ListItemButton
                              selected={selectedCat === c.id && !selectedSub}
                              onClick={() => {
                                setSelectedCat(c.id);
                                setSelectedSub('');
                              }}
                              data-testid={`category-${c.name}`}
                              sx={{ borderRadius: 1, flexGrow: 1, minWidth: 0 }}
                            >
                              <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                                <Typography variant="body2" noWrap sx={{ opacity: c.deletedAt ? 0.6 : 1 }}>{c.name}</Typography>
                              </Box>
                              <Chip size="small" label={c._count.items} sx={{ mr: 0.5 }} />
                              {c.deletedAt ? (
                                <Chip size="small" label="archived" variant="outlined" />
                              ) : (
                                c.status === 'DRAFT' && <Chip size="small" label="draft" variant="outlined" />
                              )}
                            </ListItemButton>
                            {(canUpdate || canPublish || canDelete) && (
                              <IconButton size="small" data-testid={`category-menu-${c.name}`} onClick={(e) => setCatMenu({ anchor: e.currentTarget, cat: c })}>
                                <MoreVertRoundedIcon fontSize="small" />
                              </IconButton>
                            )}
                          </Stack>
                          {selectedCat === c.id &&
                            c.subcategories
                              .filter((s) => !s.archivedAt)
                              .map((s) => (
                                <ListItemButton
                                  key={s.id}
                                  selected={selectedSub === s.id}
                                  onClick={() => setSelectedSub(s.id)}
                                  data-testid={`subcategory-${s.name}`}
                                  sx={{ borderRadius: 1, ml: 2, py: 0.25 }}
                                >
                                  <Typography variant="caption" noWrap sx={{ flexGrow: 1 }}>{s.name}</Typography>
                                  {s._count && <Chip size="small" label={s._count.items} />}
                                </ListItemButton>
                              ))}
                        </Box>
                      ))}
                    </Box>
                  );
                })}
                {grouped.orphan.length > 0 && (
                  <Typography variant="caption" color="text.secondary" sx={{ px: 1, display: 'block', mt: 1 }}>
                    {grouped.orphan.length} categor{grouped.orphan.length === 1 ? 'y' : 'ies'} in an archived group.
                  </Typography>
                )}
              </QueryBoundary>
            </Paper>

            {/* items */}
            <Box>
              <FilterBar>
                <TextField
                  select
                  size="small"
                  label="Status"
                  value={(items.params.status as string) ?? ''}
                  onChange={(e) => items.setParam('status', e.target.value || undefined)}
                  sx={{ minWidth: 130 }}
                  data-testid="filter-status"
                >
                  <MenuItem value="">All</MenuItem>
                  <MenuItem value="PUBLISHED">Published</MenuItem>
                  <MenuItem value="DRAFT">Draft</MenuItem>
                </TextField>
                <FormControlLabel
                  control={
                    <Switch
                      size="small"
                      checked={Boolean(items.params.needsReview)}
                      onChange={(e) => items.setParam('needsReview', e.target.checked || undefined)}
                      slotProps={{ input: { 'data-testid': 'filter-review' } as React.InputHTMLAttributes<HTMLInputElement> }}
                    />
                  }
                  label="Needs review"
                />
                <FormControlLabel
                  control={
                    <Switch
                      size="small"
                      checked={showArchived}
                      onChange={(e) => setShowArchived(e.target.checked)}
                      slotProps={{ input: { 'data-testid': 'filter-archived' } as React.InputHTMLAttributes<HTMLInputElement> }}
                    />
                  }
                  label="Archived"
                />
                <TextField
                  size="small"
                  label="Search items"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  sx={{ flexGrow: 1 }}
                  slotProps={{ htmlInput: { 'data-testid': 'search-items' } }}
                />
                {canUpdate && selectedCat && !showArchived && rows.length > 1 && (
                  <Button
                    size="small"
                    startIcon={<SwapVertRoundedIcon />}
                    data-testid="reorder-items"
                    onClick={() =>
                      setReorder({
                        title: `Reorder items in ${selectedCategory?.name ?? 'category'}`,
                        rows: rows.map((r) => ({ id: r.id, label: r.name })),
                        save: async (ids) => {
                          await menuApi.reorderItems({ items: ids.map((id, i) => ({ id, sortOrder: i })) });
                          toast.success('Order saved');
                          setReorder(null);
                          items.reload();
                        },
                      })
                    }
                  >
                    Reorder
                  </Button>
                )}
              </FilterBar>

              {selectedIds.length > 0 && (
                <Paper
                  variant="outlined"
                  data-testid="bulk-bar"
                  sx={{ p: 1, mb: 1.5, display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', bgcolor: (t) => alpha(t.palette.primary.main, 0.05) }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 600, mr: 1 }}>{selectedIds.length} selected</Typography>
                  {showArchived ? (
                    canUpdate && <Button size="small" disabled={busy} onClick={() => bulk('restore')} data-testid="bulk-restore">Restore</Button>
                  ) : (
                    <>
                      {canPublish && <Button size="small" disabled={busy} onClick={() => bulk('publish')} data-testid="bulk-publish">Publish</Button>}
                      {canPublish && <Button size="small" disabled={busy} onClick={() => bulk('unpublish')} data-testid="bulk-unpublish">Unpublish</Button>}
                      {canUpdate && <Button size="small" disabled={busy} onClick={() => bulk('available')} data-testid="bulk-available">Mark available</Button>}
                      {canUpdate && <Button size="small" disabled={busy} onClick={() => bulk('unavailable')} data-testid="bulk-unavailable">Mark out of stock</Button>}
                      {canDelete && <Button size="small" color="error" disabled={busy} onClick={() => bulk('archive')} data-testid="bulk-archive">Archive</Button>}
                    </>
                  )}
                  <Button size="small" color="inherit" onClick={() => setSelected(new Set())}>Clear</Button>
                </Paper>
              )}

              {rows.length > 0 && (
                <FormControlLabel
                  sx={{ ml: 0.5 }}
                  control={
                    <Checkbox
                      size="small"
                      checked={allSelected}
                      indeterminate={!allSelected && selectedIds.length > 0}
                      onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                      slotProps={{ input: { 'data-testid': 'select-all' } as React.InputHTMLAttributes<HTMLInputElement> }}
                    />
                  }
                  label={<Typography variant="caption">Select all on this page</Typography>}
                />
              )}

              <Stack direction="row" sx={{ mb: 1.5, alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">
                  {items.data?.total ?? 0} {(items.data?.total ?? 0) === 1 ? 'dish' : 'dishes'}
                </Typography>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={view}
                  onChange={(_, v) => v && setView(v)}
                  aria-label="View"
                >
                  <ToggleButton value="cards" aria-label="Card view" data-testid="view-cards">
                    <ViewModuleRoundedIcon fontSize="small" />
                  </ToggleButton>
                  <ToggleButton value="list" aria-label="List view" data-testid="view-list">
                    <ViewListRoundedIcon fontSize="small" />
                  </ToggleButton>
                </ToggleButtonGroup>
              </Stack>

              <QueryBoundary loading={items.loading && !items.data} error={items.error} onRetry={items.reload}>
                {view === 'list' ? (
                  <DataTable
                    columns={columns}
                    rows={rows}
                    getRowKey={(r) => r.id}
                    loading={items.loading}
                    emptyText={showArchived ? 'No archived items.' : 'No items here yet.'}
                    onRowClick={(r) => canUpdate && !r.deletedAt && setItemDialog(r)}
                    pagination={{
                      page: items.data?.page ?? 1,
                      pageSize: items.data?.pageSize ?? 50,
                      total: items.data?.total ?? 0,
                      onPageChange: (p) => items.setParam('page', p),
                      onPageSizeChange: (s) => items.setParam('pageSize', s),
                    }}
                  />
                ) : (
                  <Box data-testid="item-cards">
                    {rows.length === 0 ? (
                      <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
                        <Typography color="text.secondary">
                          {showArchived ? 'No archived items.' : 'No items here yet.'}
                        </Typography>
                      </Paper>
                    ) : (
                      <Box
                        sx={{
                          display: 'grid',
                          gap: 2,
                          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 270px), 1fr))',
                          opacity: items.loading ? 0.6 : 1,
                          transition: 'opacity 150ms',
                        }}
                      >
                        {rows.map((r) => (
                          <Paper
                            key={r.id}
                            variant="outlined"
                            data-testid={`item-card-${r.id}`}
                            onClick={() => canUpdate && !r.deletedAt && setItemDialog(r)}
                            sx={{
                              p: 2,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 1.25,
                              cursor: canUpdate && !r.deletedAt ? 'pointer' : 'default',
                              opacity: r.deletedAt ? 0.7 : 1,
                              borderColor: selected.has(r.id) ? 'primary.main' : 'divider',
                              transition: 'box-shadow 150ms, border-color 150ms',
                              '&:hover': { boxShadow: 2 },
                            }}
                          >
                            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                              <Box sx={{ ml: -1, mt: -0.5 }}>{columns.find((c) => c.key === 'select')!.render(r)}</Box>
                              <Box sx={{ flex: 1, minWidth: 0 }}>{columns.find((c) => c.key === 'name')!.render(r)}</Box>
                              <Box sx={{ mr: -1, mt: -0.5 }}>{columns.find((c) => c.key === 'actions')!.render(r)}</Box>
                            </Stack>

                            <Box>{columns.find((c) => c.key === 'cat')!.render(r)}</Box>

                            <Stack
                              direction="row"
                              sx={{ mt: 'auto', pt: 1, alignItems: 'center', justifyContent: 'space-between', gap: 1, borderTop: '1px solid', borderColor: 'divider' }}
                            >
                              <Typography variant="subtitle1" component="div" sx={{ fontWeight: 800 }}>
                                {columns.find((c) => c.key === 'price')!.render(r)}
                              </Typography>
                              <Box sx={{ minWidth: 0 }}>{columns.find((c) => c.key === 'status')!.render(r)}</Box>
                            </Stack>
                          </Paper>
                        ))}
                      </Box>
                    )}
                    <TablePagination
                      component="div"
                      count={items.data?.total ?? 0}
                      page={(items.data?.page ?? 1) - 1}
                      rowsPerPage={items.data?.pageSize ?? 50}
                      rowsPerPageOptions={[12, 24, 50, 100]}
                      onPageChange={(_, p) => items.setParam('page', p + 1)}
                      onRowsPerPageChange={(e) => items.setParam('pageSize', Number(e.target.value))}
                    />
                  </Box>
                )}
              </QueryBoundary>
              {activeSubs.length > 0 && !selectedSub && selectedCat && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  Tip: pick a subcategory under “{selectedCategory?.name}” in the sidebar to narrow this list.
                </Typography>
              )}
            </Box>
          </Box>
        </>
      )}

      {/* category action menu */}
      <Menu anchorEl={catMenu?.anchor ?? null} open={Boolean(catMenu)} onClose={() => setCatMenu(null)}>
        {canUpdate && !catMenu?.cat.deletedAt && (
          <MenuItem onClick={() => { setCatDialog(catMenu!.cat); setCatMenu(null); }} data-testid="category-edit">
            <ListItemIcon><EditRoundedIcon fontSize="small" /></ListItemIcon>
            Edit
          </MenuItem>
        )}
        {canPublish && !catMenu?.cat.deletedAt && (
          <MenuItem
            data-testid="category-publish"
            onClick={() => act(() => menuApi.setCategoryPublished(catMenu!.cat.id, catMenu!.cat.status !== 'PUBLISHED'), 'Category updated')}
          >
            <ListItemIcon>
              {catMenu?.cat.status === 'PUBLISHED' ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
            </ListItemIcon>
            {catMenu?.cat.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
          </MenuItem>
        )}
        {canUpdate && catMenu?.cat.deletedAt && (
          <MenuItem data-testid="category-restore" onClick={() => act(() => menuApi.restoreCategory(catMenu!.cat.id), 'Category restored')}>
            <ListItemIcon><RestoreFromTrashRoundedIcon fontSize="small" /></ListItemIcon>
            Restore
          </MenuItem>
        )}
        {canDelete && !catMenu?.cat.deletedAt && (
          <MenuItem onClick={() => { setConfirmCat(catMenu!.cat); setCatMenu(null); }} sx={{ color: 'error.main' }} data-testid="category-archive">
            <ListItemIcon><DeleteOutlineRoundedIcon fontSize="small" color="error" /></ListItemIcon>
            Archive
          </MenuItem>
        )}
      </Menu>

      {/* item action menu */}
      <Menu anchorEl={itemMenu?.anchor ?? null} open={Boolean(itemMenu)} onClose={() => setItemMenu(null)}>
        {canUpdate && !itemMenu?.row.deletedAt && (
          <MenuItem onClick={() => { setItemDialog(itemMenu!.row); setItemMenu(null); }} data-testid="item-edit">
            <ListItemIcon><EditRoundedIcon fontSize="small" /></ListItemIcon>
            Edit
          </MenuItem>
        )}
        {canPublish && !itemMenu?.row.deletedAt && (
          <MenuItem
            data-testid="item-publish"
            onClick={() => act(() => menuApi.setItemPublished(itemMenu!.row.id, itemMenu!.row.status !== 'PUBLISHED'), 'Item updated')}
          >
            <ListItemIcon>
              {itemMenu?.row.status === 'PUBLISHED' ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
            </ListItemIcon>
            {itemMenu?.row.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
          </MenuItem>
        )}
        {canUpdate && itemMenu?.row.deletedAt && (
          <MenuItem data-testid="item-restore" onClick={() => act(() => menuApi.restoreItem(itemMenu!.row.id), 'Item restored')}>
            <ListItemIcon><RestoreFromTrashRoundedIcon fontSize="small" /></ListItemIcon>
            Restore
          </MenuItem>
        )}
        {canDelete && !itemMenu?.row.deletedAt && (
          <MenuItem onClick={() => { setConfirmItem(itemMenu!.row); setItemMenu(null); }} sx={{ color: 'error.main' }} data-testid="item-archive">
            <ListItemIcon><DeleteOutlineRoundedIcon fontSize="small" color="error" /></ListItemIcon>
            Archive
          </MenuItem>
        )}
      </Menu>

      {catDialog && (
        <CategoryDialog
          category={catDialog === 'new' ? null : catDialog}
          groups={groups}
          onClose={() => setCatDialog(null)}
          onGroupCreated={() => groupsQ.reload()}
          onSaved={() => {
            setCatDialog(null);
            cats.reload();
          }}
        />
      )}

      {itemDialog && (
        <ItemDialog
          item={itemDialog === 'new' ? null : itemDialog}
          categories={cats.data ?? []}
          groups={groups}
          dietary={dietaryQ.data ?? []}
          addOns={addOnsQ.data ?? []}
          variantGroups={vgroupsQ.data ?? []}
          defaultCategoryId={selectedCat || undefined}
          onClose={() => setItemDialog(null)}
          onConfigChanged={() => {
            cats.reload();
            groupsQ.reload();
            dietaryQ.reload();
            vgroupsQ.reload();
          }}
          onSaved={() => {
            setItemDialog(null);
            reloadAll();
          }}
        />
      )}

      {reorder && <ReorderDialog title={reorder.title} rows={reorder.rows} onClose={() => setReorder(null)} onSave={reorder.save} />}

      <ConfirmDialog
        open={Boolean(confirmCat)}
        title="Archive category?"
        body={confirmCat ? `"${confirmCat.name}" and its ${confirmCat._count.items} item(s) will be archived. You can restore them later.` : ''}
        confirmLabel="Archive"
        destructive
        busy={busy}
        onCancel={() => setConfirmCat(null)}
        onConfirm={() => act(() => menuApi.deleteCategory(confirmCat!.id), 'Category archived')}
      />
      <ConfirmDialog
        open={Boolean(confirmItem)}
        title="Archive item?"
        body={confirmItem ? `"${confirmItem.name}" will be removed from the public menu. You can restore it later.` : ''}
        confirmLabel="Archive"
        destructive
        busy={busy}
        onCancel={() => setConfirmItem(null)}
        onConfirm={() => act(() => menuApi.deleteItem(confirmItem!.id), 'Item archived')}
      />
    </Box>
  );
}
