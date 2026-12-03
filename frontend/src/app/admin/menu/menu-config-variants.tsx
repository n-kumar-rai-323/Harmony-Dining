'use client';

import { useState } from 'react';

import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import RestoreRoundedIcon from '@mui/icons-material/RestoreRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';

import { ConfirmDialog, DialogHeader, QueryBoundary } from '@/components/admin/ui';
import { useToast } from '@/components/admin/toast';
import { menuApi, MENU_PATH, type AddOn, type VariantGroup } from '@/lib/admin/resources/menu';
import { errMsg, tid, useConfigList } from './menu-config-shared';
import type { PanelPerms } from './menu-config-entities';

/* ------------------------------ variant groups ------------------------------ */

type ValueRow = { key: string; id?: string; label: string };
let rowSeq = 0;
const nextKey = () => `r${++rowSeq}`;

function VariantDialog({
  group,
  onClose,
  onSaved,
}: {
  group: VariantGroup | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [isActive, setIsActive] = useState(group?.isActive ?? true);
  const [rows, setRows] = useState<ValueRow[]>(
    (group?.values ?? [])
      .filter((v) => !v.archivedAt)
      .map((v) => ({ key: nextKey(), id: v.id, label: v.label })),
  );
  const [draft, setDraft] = useState('');
  const [valueError, setValueError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const nameError = touched && !name.trim() ? 'Name is required' : null;

  const isDup = (label: string, exceptKey?: string) =>
    rows.some((r) => r.key !== exceptKey && r.label.trim().toLowerCase() === label.trim().toLowerCase());

  function addDraft(): ValueRow[] | null {
    const label = draft.trim();
    if (!label) return rows;
    if (isDup(label)) {
      setValueError(`"${label}" already exists`);
      return null;
    }
    const next = [...rows, { key: nextKey(), label }];
    setRows(next);
    setDraft('');
    setValueError(null);
    return next;
  }

  function rename(key: string, label: string) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, label } : r)));
  }

  async function save() {
    setTouched(true);
    if (!name.trim()) return;
    const finalRows = addDraft();
    if (!finalRows) return;
    const cleaned = finalRows.map((r) => ({ ...r, label: r.label.trim() }));
    if (cleaned.some((r) => !r.label)) {
      setValueError('Values cannot be empty');
      return;
    }
    const seen = new Set<string>();
    for (const r of cleaned) {
      const k = r.label.toLowerCase();
      if (seen.has(k)) {
        setValueError(`"${r.label}" appears more than once`);
        return;
      }
      seen.add(k);
    }
    setSaving(true);
    setError(null);
    try {
      if (group) {
        await menuApi.updateVariantGroup(group.id, {
          name: name.trim(),
          description: description.trim() || null,
          isActive,
          values: cleaned.map((r) => (r.id ? { id: r.id, label: r.label } : { label: r.label })),
        });
      } else {
        await menuApi.createVariantGroup({
          name: name.trim(),
          description: description.trim() || undefined,
          values: cleaned.map((r) => ({ label: r.label })),
        });
      }
      toast.success('Variant group saved');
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
      <DialogHeader icon={TuneRoundedIcon} title={group ? 'Edit variant group' : 'Add variant group'} onClose={saving ? undefined : onClose} />
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            size="small"
            label="Group name"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={!!nameError}
            helperText={nameError}
            slotProps={{ htmlInput: tid('vgroup-name') }}
          />
          <TextField
            size="small"
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          {group && (
            <FormControlLabel
              control={<Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />}
              label="Active"
            />
          )}
          <Typography variant="overline" color="text.secondary">
            Values
          </Typography>
          {rows.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              No values yet. Add one below, for example Small, Medium, Large.
            </Typography>
          )}
          {rows.map((r) => (
            <Stack key={r.key} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField
                size="small"
                fullWidth
                value={r.label}
                onChange={(e) => rename(r.key, e.target.value)}
                error={isDup(r.label, r.key)}
                helperText={isDup(r.label, r.key) ? 'Duplicate value' : undefined}
                slotProps={{ htmlInput: { ...tid('vgroup-value'), 'aria-label': 'Value' } }}
              />
              <IconButton
                size="small"
                aria-label={`Remove ${r.label}`}
                data-testid="vgroup-value-remove"
                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Stack>
          ))}
          <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <TextField
              size="small"
              fullWidth
              label="New value"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setValueError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addDraft();
                }
              }}
              error={!!valueError}
              helperText={valueError ?? 'Press Enter to add'}
              slotProps={{ htmlInput: tid('vgroup-value-input') }}
            />
            <Button variant="outlined" onClick={() => addDraft()} data-testid="vgroup-value-add" sx={{ mt: 0.25 }}>
              Add
            </Button>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={save} disabled={saving} data-testid="vgroup-save">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function VariantGroupsSection({ canCreate, canUpdate, canDelete, onChanged }: PanelPerms) {
  const toast = useToast();
  const [showArchived, setShowArchived] = useState(false);
  const list = useConfigList<VariantGroup>(`${MENU_PATH}/variant-groups`, showArchived);
  const [dialog, setDialog] = useState<{ group: VariantGroup | null } | null>(null);
  const [toArchive, setToArchive] = useState<VariantGroup | null>(null);
  const [busy, setBusy] = useState(false);

  function changed() {
    list.reload();
    onChanged();
  }

  async function doArchive() {
    if (!toArchive) return;
    setBusy(true);
    try {
      await menuApi.archiveVariantGroup(toArchive.id);
      toast.success(`${toArchive.name} archived`);
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
      setToArchive(null);
    }
  }

  async function doRestore(g: VariantGroup) {
    try {
      await menuApi.restoreVariantGroup(g.id);
      toast.success(`${g.name} restored`);
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  const card = (g: VariantGroup, archived: boolean) => (
    <Card key={g.id} variant="outlined" data-testid={`vgroup-row-${g.id}`} sx={{ opacity: archived ? 0.8 : 1 }}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography sx={{ fontWeight: 700 }}>{g.name}</Typography>
              {!g.isActive && <Chip size="small" label="Inactive" />}
              <Chip size="small" variant="outlined" label={`${g._count?.items ?? 0} item${(g._count?.items ?? 0) === 1 ? '' : 's'}`} />
            </Stack>
            {g.description && (
              <Typography variant="body2" color="text.secondary">
                {g.description}
              </Typography>
            )}
            <Stack direction="row" sx={{ mt: 1, gap: 0.75, flexWrap: 'wrap' }}>
              {g.values.filter((v) => !v.archivedAt).map((v) => (
                <Chip key={v.id} size="small" label={v.label} />
              ))}
              {g.values.filter((v) => !v.archivedAt).length === 0 && (
                <Typography variant="caption" color="text.secondary">
                  No values
                </Typography>
              )}
            </Stack>
          </Box>
          <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
            {archived ? (
              canUpdate && (
                <Button size="small" startIcon={<RestoreRoundedIcon />} data-testid={`vgroup-restore-${g.id}`} onClick={() => doRestore(g)}>
                  Restore
                </Button>
              )
            ) : (
              <>
                {canUpdate && (
                  <IconButton size="small" aria-label="Edit" data-testid={`vgroup-edit-${g.id}`} onClick={() => setDialog({ group: g })}>
                    <EditRoundedIcon fontSize="small" />
                  </IconButton>
                )}
                {canDelete && (
                  <IconButton size="small" aria-label="Archive" data-testid={`vgroup-archive-${g.id}`} onClick={() => setToArchive(g)}>
                    <ArchiveOutlinedIcon fontSize="small" />
                  </IconButton>
                )}
              </>
            )}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h6">Variant groups</Typography>
          <Typography variant="body2" color="text.secondary">
            Reusable option sets such as Size or Portion that items can pick from.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <FormControlLabel
            control={
              <Switch
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                slotProps={{ input: tid('vgroup-show-archived') as never }}
              />
            }
            label="Show archived"
          />
          {canCreate && (
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setDialog({ group: null })} data-testid="vgroup-add">
              Add group
            </Button>
          )}
        </Stack>
      </Stack>
      <QueryBoundary loading={list.loading} error={list.error} onRetry={list.reload}>
        {list.active.length === 0 ? (
          <Alert severity="info">No variant groups yet.</Alert>
        ) : (
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
            {list.active.map((g) => card(g, false))}
          </Box>
        )}
        {showArchived && list.archived.length > 0 && (
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, mt: 2 }}>
            {list.archived.map((g) => card(g, true))}
          </Box>
        )}
      </QueryBoundary>
      {dialog && (
        <VariantDialog
          group={dialog.group}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            changed();
          }}
        />
      )}
      <ConfirmDialog
        open={!!toArchive}
        title="Archive variant group?"
        body={`"${toArchive?.name ?? ''}" will be hidden. It is refused while items still use it.`}
        confirmLabel="Archive"
        destructive
        busy={busy}
        onConfirm={doArchive}
        onCancel={() => setToArchive(null)}
      />
    </Stack>
  );
}

/* --------------------------------- add-ons --------------------------------- */

function AddOnDialog({ addOn, onClose, onSaved }: { addOn: AddOn | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(addOn?.name ?? '');
  const [price, setPrice] = useState(addOn?.price != null ? String(addOn.price) : '');
  const [isActive, setIsActive] = useState(addOn?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const priceNum = price.trim() === '' ? null : Number(price);
  const priceError = priceNum !== null && (!Number.isFinite(priceNum) || priceNum < 0) ? 'Enter a valid price (0 or more)' : null;
  const nameError = touched && !name.trim() ? 'Name is required' : null;

  async function save() {
    setTouched(true);
    if (!name.trim() || priceError) return;
    setSaving(true);
    setError(null);
    try {
      if (addOn) await menuApi.updateAddOn(addOn.id, { name: name.trim(), price: priceNum, isActive });
      else await menuApi.createAddOn({ name: name.trim(), price: priceNum });
      toast.success('Add-on saved');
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
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogHeader icon={TuneRoundedIcon} title={addOn ? 'Edit add-on' : 'Add add-on'} onClose={saving ? undefined : onClose} />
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
            slotProps={{ htmlInput: tid('addon-name') }}
          />
          <TextField
            size="small"
            label="Price (Rs)"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            error={!!priceError}
            helperText={priceError ?? 'Leave empty if the add-on is free'}
            slotProps={{ htmlInput: { ...tid('addon-price'), inputMode: 'decimal' } }}
          />
          {addOn && (
            <FormControlLabel
              control={<Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />}
              label="Active"
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={save} disabled={saving} data-testid="addon-save">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function AddOnsSection({ canCreate, canUpdate, canDelete, onChanged }: PanelPerms) {
  const toast = useToast();
  const [showArchived, setShowArchived] = useState(false);
  const list = useConfigList<AddOn>(`${MENU_PATH}/add-ons`, showArchived);
  const [dialog, setDialog] = useState<{ addOn: AddOn | null } | null>(null);
  const [toArchive, setToArchive] = useState<AddOn | null>(null);
  const [busy, setBusy] = useState(false);

  function changed() {
    list.reload();
    onChanged();
  }

  async function doArchive() {
    if (!toArchive) return;
    setBusy(true);
    try {
      await menuApi.archiveAddOn(toArchive.id);
      toast.success(`${toArchive.name} archived`);
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
      setToArchive(null);
    }
  }

  async function doRestore(a: AddOn) {
    try {
      await menuApi.restoreAddOn(a.id);
      toast.success(`${a.name} restored`);
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function toggleActive(a: AddOn) {
    try {
      await menuApi.updateAddOn(a.id, { isActive: !a.isActive });
      changed();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  const row = (a: AddOn, archived: boolean) => (
    <Stack
      key={a.id}
      direction="row"
      spacing={1}
      data-testid={`addon-row-${a.id}`}
      sx={{ alignItems: 'center', p: 1.25, border: '1px solid', borderColor: 'divider', borderRadius: 1, opacity: archived ? 0.8 : 1 }}
    >
      <Typography sx={{ fontWeight: 600, flexGrow: 1, minWidth: 0 }}>{a.name}</Typography>
      <Chip size="small" label={a.price != null ? `Rs ${a.price}` : 'Free'} />
      {archived ? (
        canUpdate && (
          <Button size="small" startIcon={<RestoreRoundedIcon />} data-testid={`addon-restore-${a.id}`} onClick={() => doRestore(a)}>
            Restore
          </Button>
        )
      ) : (
        <>
          <Switch
            size="small"
            checked={a.isActive}
            disabled={!canUpdate}
            onChange={() => toggleActive(a)}
            slotProps={{ input: { ...tid(`addon-active-${a.id}`), 'aria-label': 'Active' } as never }}
          />
          {canUpdate && (
            <IconButton size="small" aria-label="Edit" data-testid={`addon-edit-${a.id}`} onClick={() => setDialog({ addOn: a })}>
              <EditRoundedIcon fontSize="small" />
            </IconButton>
          )}
          {canDelete && (
            <IconButton size="small" aria-label="Archive" data-testid={`addon-archive-${a.id}`} onClick={() => setToArchive(a)}>
              <ArchiveOutlinedIcon fontSize="small" />
            </IconButton>
          )}
        </>
      )}
    </Stack>
  );

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h6">Add-ons</Typography>
          <Typography variant="body2" color="text.secondary">
            Optional extras (for example extra cheese) that can be attached to items.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <FormControlLabel
            control={
              <Switch
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                slotProps={{ input: tid('addon-show-archived') as never }}
              />
            }
            label="Show archived"
          />
          {canCreate && (
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setDialog({ addOn: null })} data-testid="addon-add">
              Add add-on
            </Button>
          )}
        </Stack>
      </Stack>
      <QueryBoundary loading={list.loading} error={list.error} onRetry={list.reload}>
        {list.active.length === 0 ? (
          <Alert severity="info">No add-ons yet.</Alert>
        ) : (
          <Stack spacing={1}>{list.active.map((a) => row(a, false))}</Stack>
        )}
        {showArchived && list.archived.length > 0 && (
          <Stack spacing={1} sx={{ mt: 2 }}>
            <Typography variant="overline" color="text.secondary">
              Archived
            </Typography>
            {list.archived.map((a) => row(a, true))}
          </Stack>
        )}
      </QueryBoundary>
      {dialog && (
        <AddOnDialog
          addOn={dialog.addOn}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            changed();
          }}
        />
      )}
      <ConfirmDialog
        open={!!toArchive}
        title="Archive add-on?"
        body={`"${toArchive?.name ?? ''}" will be hidden. It is refused while items still use it.`}
        confirmLabel="Archive"
        destructive
        busy={busy}
        onConfirm={doArchive}
        onCancel={() => setToArchive(null)}
      />
    </Stack>
  );
}

export function VariantsPanel(props: PanelPerms) {
  return (
    <Stack spacing={4}>
      <VariantGroupsSection {...props} />
      <AddOnsSection {...props} />
    </Stack>
  );
}
