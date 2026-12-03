'use client';

import { useMemo, useState } from 'react';

import {
  alpha,
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import AddPhotoAlternateRoundedIcon from '@mui/icons-material/AddPhotoAlternateRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import RestaurantMenuRoundedIcon from '@mui/icons-material/RestaurantMenuRounded';
import UploadRoundedIcon from '@mui/icons-material/UploadRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';

import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';

import { DialogHeader, FormSection } from '@/components/admin/ui';
import { useToast } from '@/components/admin/toast';
import { AdminApiError } from '@/lib/admin/api';
import { uploadMedia, ACCEPTED_IMAGE_TYPES } from '@/lib/admin/resources/media';
import {
  dietaryColor,
  menuApi,
  type AddOn,
  type DietaryOption,
  type ItemInput,
  type MenuCategory,
  type MenuGroupConfig,
  type MenuItem as MenuItemT,
  type MenuSubcategory,
  type VariantGroup,
} from '@/lib/admin/resources/menu';
import {
  menuCategorySchema,
  MENU_CATEGORY_LIMITS,
  type MenuCategoryFormValues,
} from '@/validation/menu-category.schema';
import {
  menuItemSchema,
  MENU_ITEM_LIMITS,
  type MenuItemFormValues,
} from '@/validation/menu-item.schema';

const NEW_VALUE = '__new__';

/**
 * Without this, React Hook Form silently updates formState.errors on a
 * failed client-side validation and Save does nothing visible at all.
 */
export function flattenFormErrors(errors: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const val of Object.values(errors)) {
    if (!val || typeof val !== 'object') continue;
    const message = (val as { message?: unknown }).message;
    if (typeof message === 'string') out.push(message);
    else out.push(...flattenFormErrors(val as Record<string, unknown>));
  }
  return out;
}

/** Bordered square mark for a dietary option (triangle for non-veg, dot otherwise). */
export function DietaryMark({
  option,
}: {
  option: { key: string; name: string; color: string | null } | null | undefined;
}) {
  const color = dietaryColor(option);
  const triangle = option?.key === 'NON_VEG';
  return (
    <Box
      title={option?.name ?? 'None'}
      aria-label={option?.name ?? 'None'}
      sx={{
        width: 14,
        height: 14,
        flexShrink: 0,
        border: '1.5px solid',
        borderColor: color,
        borderRadius: '3px',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      {triangle ? (
        <Box
          sx={{
            width: 0,
            height: 0,
            borderLeft: '4px solid transparent',
            borderRight: '4px solid transparent',
            borderBottom: `7px solid ${color}`,
          }}
        />
      ) : (
        <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: color }} />
      )}
    </Box>
  );
}

function mergeById<T extends { id: string }>(base: T[], extra: T[]): T[] {
  const seen = new Set(base.map((b) => b.id));
  return [...base, ...extra.filter((e) => !seen.has(e.id))];
}

/* ------------------------------------------------------- quick-create dialog */

/** Tiny "name (+ optional extra)" dialog used to create missing configuration inline. */
function QuickCreateDialog({
  title,
  label,
  extraLabel,
  testId,
  onClose,
  onCreate,
}: {
  title: string;
  label: string;
  extraLabel?: string;
  testId: string;
  onClose: () => void;
  onCreate: (name: string, extra: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [extra, setExtra] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onCreate(name.trim(), extra.trim());
    } catch (err) {
      setError(err instanceof AdminApiError ? err.messages[0] : 'Could not save');
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogHeader icon={RestaurantMenuRoundedIcon} title={title} onClose={busy ? undefined : onClose} />
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          <TextField
            label={label}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            fullWidth
            error={Boolean(error)}
            helperText={error || undefined}
            slotProps={{ htmlInput: { 'data-testid': `${testId}-name` } }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submit();
            }}
          />
          {extraLabel && (
            <TextField
              label={extraLabel}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              fullWidth
              slotProps={{ htmlInput: { 'data-testid': `${testId}-extra` } }}
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy} data-testid={`${testId}-save`}>
          {busy ? 'Saving…' : 'Create'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* --------------------------------------------------------- category dialog */

export function CategoryDialog({
  category,
  groups,
  defaultGroupId,
  onClose,
  onSaved,
  onGroupCreated,
}: {
  category: MenuCategory | null;
  groups: MenuGroupConfig[];
  defaultGroupId?: string;
  onClose: () => void;
  onSaved: (saved: MenuCategory) => void;
  onGroupCreated?: (group: MenuGroupConfig) => void;
}) {
  const toast = useToast();
  const [errors, setErrors] = useState<string[]>([]);
  const [localGroups, setLocalGroups] = useState<MenuGroupConfig[]>([]);
  const [newGroup, setNewGroup] = useState(false);
  const allGroups = mergeById(groups, localGroups).filter((g) => !g.archivedAt);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isSubmitting },
  } = useForm<MenuCategoryFormValues>({
    resolver: yupResolver(menuCategorySchema),
    mode: 'onTouched',
    defaultValues: {
      name: category?.name ?? '',
      groupId: category?.groupId ?? defaultGroupId ?? groups[0]?.id ?? '',
      description: category?.description ?? '',
    },
  });

  const onSubmit = handleSubmit(
    async (values) => {
      setErrors([]);
      try {
        const body = {
          name: values.name.trim(),
          groupId: values.groupId,
          description: values.description?.trim() || undefined,
        };
        const saved = category
          ? await menuApi.updateCategory(category.id, body)
          : await menuApi.createCategory(body);
        toast.success('Category saved');
        onSaved(saved);
      } catch (err) {
        if (err instanceof AdminApiError) setErrors(err.messages);
        else toast.error('Could not save');
      }
    },
    (formErrors) => {
      const messages = flattenFormErrors(formErrors as Record<string, unknown>);
      setErrors(messages.length > 0 ? messages : ['Please check the highlighted fields.']);
    },
  );

  return (
    <>
      <Dialog open onClose={isSubmitting ? undefined : onClose} maxWidth="xs" fullWidth>
        <DialogHeader
          icon={RestaurantMenuRoundedIcon}
          title={category ? 'Edit category' : 'New category'}
          onClose={isSubmitting ? undefined : onClose}
        />
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            {errors.map((m, i) => (
              <Typography key={i} variant="caption" color="error">{m}</Typography>
            ))}
            <Controller
              name="name"
              control={control}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  label="Name"
                  fullWidth
                  autoFocus
                  slotProps={{ htmlInput: { maxLength: MENU_CATEGORY_LIMITS.name, 'data-testid': 'category-name' } }}
                  error={Boolean(fieldState.error)}
                  helperText={fieldState.error?.message ?? `${field.value.length}/${MENU_CATEGORY_LIMITS.name}`}
                />
              )}
            />
            <Controller
              name="groupId"
              control={control}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  select
                  label="Group"
                  fullWidth
                  data-testid="category-group"
                  onChange={(e) => {
                    if (e.target.value === NEW_VALUE) setNewGroup(true);
                    else field.onChange(e.target.value);
                  }}
                  error={Boolean(fieldState.error)}
                  helperText={fieldState.error?.message}
                >
                  {allGroups.map((g) => (
                    <MenuItem key={g.id} value={g.id}>{g.name}</MenuItem>
                  ))}
                  <Divider component="li" />
                  <MenuItem value={NEW_VALUE}>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'primary.main' }}>
                      <AddRoundedIcon fontSize="small" />
                      <span>Create new group</span>
                    </Stack>
                  </MenuItem>
                </TextField>
              )}
            />
            <Controller
              name="description"
              control={control}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  label="Description (optional)"
                  fullWidth
                  multiline
                  minRows={2}
                  slotProps={{ htmlInput: { maxLength: MENU_CATEGORY_LIMITS.description } }}
                  error={Boolean(fieldState.error)}
                  helperText={fieldState.error?.message ?? `${(field.value ?? '').length}/${MENU_CATEGORY_LIMITS.description}`}
                />
              )}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={isSubmitting}>Cancel</Button>
          <Button variant="contained" onClick={onSubmit} disabled={isSubmitting} data-testid="category-save">
            {isSubmitting ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
      {newGroup && (
        <QuickCreateDialog
          title="New group"
          label="Group name"
          testId="quick-group"
          onClose={() => setNewGroup(false)}
          onCreate={async (name) => {
            const g = await menuApi.createGroup({ name });
            setLocalGroups((p) => [...p, g]);
            onGroupCreated?.(g);
            setValue('groupId', g.id, { shouldValidate: true });
            setNewGroup(false);
          }}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------- item dialog */

type VariantRow = MenuItemFormValues['variants'][number];

export function ItemDialog({
  item,
  categories,
  groups,
  dietary,
  addOns,
  variantGroups,
  defaultCategoryId,
  onClose,
  onSaved,
  onConfigChanged,
}: {
  item: MenuItemT | null;
  categories: MenuCategory[];
  groups: MenuGroupConfig[];
  dietary: DietaryOption[];
  addOns: AddOn[];
  variantGroups: VariantGroup[];
  defaultCategoryId?: string;
  onClose: () => void;
  onSaved: () => void;
  onConfigChanged: () => void;
}) {
  const toast = useToast();
  const [photoUrl, setPhotoUrl] = useState(item?.media?.url ?? '');
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  // Configuration created from inside this dialog is kept locally so the form
  // never loses what the user already typed while the parent reloads.
  const [xGroups, setXGroups] = useState<MenuGroupConfig[]>([]);
  const [xCategories, setXCategories] = useState<MenuCategory[]>([]);
  const [xSubs, setXSubs] = useState<MenuSubcategory[]>([]);
  const [xDietary, setXDietary] = useState<DietaryOption[]>([]);
  const [xVGroups, setXVGroups] = useState<VariantGroup[]>([]);
  const [quick, setQuick] = useState<'group' | 'category' | 'subcategory' | 'dietary' | 'vgroup' | null>(null);

  const allGroups = useMemo(() => mergeById(groups, xGroups).filter((g) => !g.archivedAt), [groups, xGroups]);
  const allCategories = useMemo(
    () => mergeById(categories, xCategories).filter((c) => !c.deletedAt),
    [categories, xCategories],
  );
  const allDietary = useMemo(() => mergeById(dietary, xDietary).filter((d) => !d.archivedAt), [dietary, xDietary]);
  const allVGroups = useMemo(() => mergeById(variantGroups, xVGroups).filter((g) => !g.archivedAt), [variantGroups, xVGroups]);

  const startCategoryId = item?.categoryId ?? defaultCategoryId ?? '';
  const [groupId, setGroupId] = useState<string>(() => {
    const c = categories.find((x) => x.id === startCategoryId);
    return c?.groupId ?? groups.find((g) => !g.archivedAt)?.id ?? '';
  });

  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { isSubmitting },
  } = useForm<MenuItemFormValues>({
    resolver: yupResolver(menuItemSchema),
    mode: 'onTouched',
    defaultValues: {
      categoryId: startCategoryId,
      subcategoryId: item?.subcategoryId ?? '',
      name: item?.name ?? '',
      description: item?.description ?? '',
      mediaId: item?.mediaId ?? '',
      dietaryId: item?.dietaryId ?? '',
      isAvailable: item?.isAvailable ?? true,
      isFeatured: item?.isFeatured ?? false,
      isActive: item?.isActive ?? true,
      confirmReview: false,
      priceMode: item && item.variants.length > 0 ? 'variants' : 'number',
      price: item?.price != null ? String(item.price) : '',
      spiceLevel: item?.spiceLevel != null ? String(item.spiceLevel) : '',
      prepTimeMinutes: item?.prepTimeMinutes != null ? String(item.prepTimeMinutes) : '',
      tags: (item?.tags ?? []).join(', '),
      ingredients: (item?.ingredients ?? []).join(', '),
      allergens: (item?.allergens ?? []).join(', '),
      addOnIds: item?.addOns.map((a) => a.addOnId) ?? [],
      variantGroupIds: item?.variantGroups.map((g) => g.groupId) ?? [],
      variantGroupValues: Object.fromEntries(
        (item?.variantGroups ?? []).filter((g) => g.valueIds.length > 0).map((g) => [g.groupId, g.valueIds]),
      ),
      variants: (item?.variants ?? []).map((v) => ({
        id: v.id,
        label: v.label,
        price: v.price != null ? String(v.price) : '',
        valueIds: v.valueIds ?? [],
        isAvailable: v.isAvailable ?? true,
        isActive: v.isActive ?? true,
      })),
    },
  });

  const { fields: variantFields, append, remove, replace } = useFieldArray({ control, name: 'variants' });

  const priceMode = useWatch({ control, name: 'priceMode' });
  const name = useWatch({ control, name: 'name' });
  const categoryId = useWatch({ control, name: 'categoryId' });
  const mediaId = useWatch({ control, name: 'mediaId' });
  const selectedVGroupIds = useWatch({ control, name: 'variantGroupIds' }) ?? [];
  const restricted = useWatch({ control, name: 'variantGroupValues' }) ?? {};
  const watchedVariants = useWatch({ control, name: 'variants' }) ?? [];

  const categoriesInGroup = allCategories.filter((c) => c.groupId === groupId);
  const selectedCategory = allCategories.find((c) => c.id === categoryId);
  const subcategories = mergeById(selectedCategory?.subcategories ?? [], xSubs.filter((s) => s.categoryId === categoryId)).filter(
    (s) => !s.archivedAt,
  );
  const selectedVGroups = selectedVGroupIds
    .map((id) => allVGroups.find((g) => g.id === id))
    .filter((g): g is VariantGroup => Boolean(g));

  const valueLabel = (id: string) =>
    allVGroups.flatMap((g) => g.values).find((v) => v.id === id)?.label ?? '?';

  /** Active values of a group that this item allows. */
  function allowedValues(g: VariantGroup) {
    const subset = restricted[g.id];
    return g.values.filter((v) => !v.archivedAt && v.isActive && (!subset || subset.length === 0 || subset.includes(v.id)));
  }

  function changeVGroups(ids: string[]) {
    setValue('variantGroupIds', ids, { shouldDirty: true });
    // Existing rows only stay valid when they still have one value per selected group.
    const groupsNow = ids.map((id) => allVGroups.find((g) => g.id === id)).filter((g): g is VariantGroup => Boolean(g));
    if (groupsNow.length === 0) {
      replace([]);
      return;
    }
    const keep = getValues('variants').filter(
      (v) => v.valueIds.length === groupsNow.length && groupsNow.every((g) => g.values.some((x) => v.valueIds.includes(x.id))),
    );
    replace(keep);
  }

  function generateCombinations() {
    if (selectedVGroups.length === 0) return;
    const lists = selectedVGroups.map((g) => allowedValues(g));
    const product = lists.reduce<string[][]>((acc, vals) => acc.flatMap((a) => vals.map((v) => [...a, v.id])), [[]]);
    const have = new Set(getValues('variants').map((v) => [...v.valueIds].sort().join('|')));
    let added = 0;
    for (const ids of product) {
      if (have.has([...ids].sort().join('|'))) continue;
      if (variantFields.length + added >= MENU_ITEM_LIMITS.variantsMax) break;
      append({ label: '', price: '', valueIds: ids, isAvailable: true, isActive: true });
      added += 1;
    }
    if (added === 0) toast.success('All combinations already exist.');
  }

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const media = await uploadMedia(file, { folder: 'menu', altText: name || 'Menu item' });
      setValue('mediaId', media.id, { shouldValidate: true });
      setPhotoUrl(media.url);
    } catch (err) {
      toast.error(err instanceof AdminApiError ? err.messages[0] : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  const onSubmit = handleSubmit(
    async (values) => {
      setErrors([]);
      try {
        const groupsPayload = values.variantGroupIds.map((id) => ({
          groupId: id,
          valueIds: values.variantGroupValues?.[id] ?? [],
        }));
        const useVariants = values.priceMode === 'variants';
        const body: ItemInput = {
          categoryId: values.categoryId,
          subcategoryId: values.subcategoryId || null,
          name: values.name.trim(),
          description: values.description?.trim() || undefined,
          mediaId: values.mediaId || null,
          dietaryId: values.dietaryId || null,
          isAvailable: values.isAvailable,
          isFeatured: values.isFeatured,
          isActive: values.isActive,
          spiceLevel: values.spiceLevel === '' ? null : Number(values.spiceLevel),
          prepTimeMinutes: values.prepTimeMinutes === '' ? null : Number(values.prepTimeMinutes),
          tags: values.tags.split(',').map((t) => t.trim()).filter(Boolean),
          ingredients: values.ingredients.split(',').map((t) => t.trim()).filter(Boolean),
          allergens: values.allergens.split(',').map((t) => t.trim()).filter(Boolean),
          addOnIds: values.addOnIds,
          price: !useVariants && values.price !== '' ? Number(values.price) : null,
          variantGroups: useVariants ? groupsPayload : [],
          variants: useVariants
            ? values.variants.map((v: VariantRow, i) => ({
                id: v.id,
                label: v.valueIds.length > 0 ? undefined : v.label.trim(),
                valueIds: v.valueIds.length > 0 ? v.valueIds : undefined,
                price: v.price === '' ? null : Number(v.price),
                isAvailable: v.isAvailable,
                isActive: v.isActive,
                sortOrder: i,
              }))
            : [],
          confirmReview: values.confirmReview || undefined,
        };
        if (item) await menuApi.updateItem(item.id, body);
        else await menuApi.createItem(body);
        toast.success('Item saved');
        onSaved();
      } catch (err) {
        if (err instanceof AdminApiError) setErrors(err.messages);
        else toast.error('Could not save');
      }
    },
    (formErrors) => {
      const messages = flattenFormErrors(formErrors as Record<string, unknown>);
      setErrors(messages.length > 0 ? messages : ['Please check the highlighted fields.']);
      toast.error(messages[0] ?? 'Please check the highlighted fields.');
    },
  );

  const saving = isSubmitting;
  const busy = saving || uploading;
  const pending = item?.reviewStatus === 'PENDING_REVIEW';

  return (
    <>
      <Dialog open onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
        <DialogHeader icon={RestaurantMenuRoundedIcon} title={item ? 'Edit item' : 'New item'} onClose={busy ? undefined : onClose} />
        <DialogContent dividers>
          <Stack spacing={3}>
            {errors.length > 0 && (
              <Stack spacing={0.5} data-testid="item-errors">
                {errors.map((m, i) => (
                  <Typography key={i} variant="caption" color="error">{m}</Typography>
                ))}
              </Stack>
            )}

            {pending && (
              <Alert severity="warning" data-testid="item-review-alert">
                Imported from a template: price and dietary label are unconfirmed. Review them, then tick
                “I have reviewed” to allow publishing.
                <Controller
                  name="confirmReview"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      sx={{ display: 'block' }}
                      control={
                        <Checkbox
                          checked={field.value}
                          onChange={(e) => field.onChange(e.target.checked)}
                          slotProps={{ input: { 'data-testid': 'item-confirm-review' } as React.InputHTMLAttributes<HTMLInputElement> }}
                        />
                      }
                      label="I have reviewed the price and dietary classification"
                    />
                  )}
                />
              </Alert>
            )}

            <FormSection title="Photo (optional)">
              <Box
                component="label"
                data-testid="item-photo-drop"
                sx={{
                  position: 'relative',
                  display: 'block',
                  width: '100%',
                  height: 160,
                  borderRadius: 2,
                  overflow: 'hidden',
                  cursor: uploading ? 'default' : 'pointer',
                  border: '1px dashed',
                  borderColor: photoUrl ? 'transparent' : 'divider',
                  bgcolor: photoUrl ? 'transparent' : (t) => alpha(t.palette.primary.main, 0.04),
                }}
              >
                <input
                  type="file"
                  hidden
                  data-testid="item-photo-input"
                  accept={ACCEPTED_IMAGE_TYPES}
                  disabled={uploading}
                  onChange={(e) => {
                    void uploadPhoto(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                {photoUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoUrl}
                      alt="Item preview"
                      data-testid="item-photo-preview"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                    <Stack
                      direction="row"
                      spacing={0.75}
                      sx={{ position: 'absolute', insetInline: 0, bottom: 0, alignItems: 'center', px: 1.5, py: 0.75, color: '#fff', bgcolor: 'rgba(0,0,0,0.55)' }}
                    >
                      {uploading ? <CircularProgress size={14} sx={{ color: '#fff' }} /> : <UploadRoundedIcon sx={{ fontSize: 16 }} />}
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>
                        {uploading ? 'Uploading…' : 'Replace photo'}
                      </Typography>
                    </Stack>
                  </>
                ) : (
                  <Stack spacing={0.5} sx={{ height: '100%', alignItems: 'center', justifyContent: 'center', px: 2, textAlign: 'center' }}>
                    {uploading ? (
                      <CircularProgress size={22} />
                    ) : (
                      <>
                        <AddPhotoAlternateRoundedIcon color="primary" />
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>Click to upload a photo</Typography>
                        <Typography variant="caption" color="text.secondary">JPG, PNG or WEBP, up to 8MB</Typography>
                      </>
                    )}
                  </Stack>
                )}
              </Box>
              {mediaId && (
                <Button
                  size="small"
                  color="inherit"
                  startIcon={<CloseRoundedIcon />}
                  data-testid="item-photo-remove"
                  onClick={() => {
                    setValue('mediaId', '');
                    setPhotoUrl('');
                  }}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  Remove photo
                </Button>
              )}
              <Typography variant="caption" color="text.secondary">
                Use a real photograph of the dish. AI-generated images should not be presented as photos of the actual dish.
              </Typography>
            </FormSection>

            <Divider />

            <FormSection title="Details">
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  select
                  label="Group"
                  size="small"
                  fullWidth
                  value={groupId}
                  data-testid="item-group"
                  onChange={(e) => {
                    if (e.target.value === NEW_VALUE) {
                      setQuick('group');
                      return;
                    }
                    setGroupId(e.target.value);
                    // Dependent dropdowns: a category/subcategory from another group no longer applies.
                    const cur = allCategories.find((c) => c.id === getValues('categoryId'));
                    if (cur?.groupId !== e.target.value) {
                      setValue('categoryId', '');
                      setValue('subcategoryId', '');
                    }
                  }}
                >
                  {allGroups.map((g) => (
                    <MenuItem key={g.id} value={g.id}>{g.name}</MenuItem>
                  ))}
                  <Divider component="li" />
                  <MenuItem value={NEW_VALUE}>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'primary.main' }}>
                      <AddRoundedIcon fontSize="small" />
                      <span>Create new group</span>
                    </Stack>
                  </MenuItem>
                </TextField>
                <Controller
                  name="categoryId"
                  control={control}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      select
                      label="Category"
                      size="small"
                      fullWidth
                      data-testid="item-category"
                      onChange={(e) => {
                        if (e.target.value === NEW_VALUE) {
                          setQuick('category');
                          return;
                        }
                        field.onChange(e.target.value);
                        setValue('subcategoryId', '');
                      }}
                      error={Boolean(fieldState.error)}
                      helperText={fieldState.error?.message}
                    >
                      {categoriesInGroup.map((c) => (
                        <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
                      ))}
                      <Divider component="li" />
                      <MenuItem value={NEW_VALUE}>
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'primary.main' }}>
                          <AddRoundedIcon fontSize="small" />
                          <span>Create new category</span>
                        </Stack>
                      </MenuItem>
                    </TextField>
                  )}
                />
              </Stack>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="subcategoryId"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      select
                      label="Subcategory (optional)"
                      size="small"
                      fullWidth
                      disabled={!categoryId}
                      data-testid="item-subcategory"
                      slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                      onChange={(e) => {
                        if (e.target.value === NEW_VALUE) {
                          setQuick('subcategory');
                          return;
                        }
                        field.onChange(e.target.value);
                      }}
                    >
                      <MenuItem value="">
                        <Typography variant="body2" color="text.secondary">None</Typography>
                      </MenuItem>
                      {subcategories.map((s) => (
                        <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
                      ))}
                      <Divider component="li" />
                      <MenuItem value={NEW_VALUE}>
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'primary.main' }}>
                          <AddRoundedIcon fontSize="small" />
                          <span>Create new subcategory</span>
                        </Stack>
                      </MenuItem>
                    </TextField>
                  )}
                />
                <Controller
                  name="dietaryId"
                  control={control}
                  render={({ field }) => {
                    const chosen = allDietary.find((d) => d.id === field.value);
                    return (
                      <TextField
                        {...field}
                        select
                        label="Dietary"
                        size="small"
                        fullWidth
                        data-testid="item-dietary"
                        slotProps={{
                          inputLabel: { shrink: true },
                          select: {
                            displayEmpty: true,
                            renderValue: () => (
                              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                <DietaryMark option={chosen} />
                                <span>{chosen ? chosen.name : 'None'}</span>
                              </Stack>
                            ),
                          },
                        }}
                        onChange={(e) => {
                          if (e.target.value === NEW_VALUE) {
                            setQuick('dietary');
                            return;
                          }
                          field.onChange(e.target.value);
                        }}
                      >
                        <MenuItem value="">
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <DietaryMark option={null} />
                            <Typography variant="body2" color="text.secondary">None</Typography>
                          </Stack>
                        </MenuItem>
                        {allDietary.filter((d) => d.key !== 'NONE').map((d) => (
                          <MenuItem key={d.id} value={d.id} disabled={!d.isActive}>
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                              <DietaryMark option={d} />
                              <span>{d.name}</span>
                            </Stack>
                          </MenuItem>
                        ))}
                        <Divider component="li" />
                        <MenuItem value={NEW_VALUE}>
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'primary.main' }}>
                            <AddRoundedIcon fontSize="small" />
                            <span>Create new dietary option</span>
                          </Stack>
                        </MenuItem>
                      </TextField>
                    );
                  }}
                />
              </Stack>

              <Controller
                name="name"
                control={control}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    label="Name"
                    fullWidth
                    size="small"
                    slotProps={{ htmlInput: { maxLength: MENU_ITEM_LIMITS.name, 'data-testid': 'item-name' } }}
                    error={Boolean(fieldState.error)}
                    helperText={fieldState.error?.message ?? `${field.value.length}/${MENU_ITEM_LIMITS.name}`}
                  />
                )}
              />
              <Controller
                name="description"
                control={control}
                render={({ field, fieldState }) => (
                  <TextField
                    {...field}
                    label="Description"
                    fullWidth
                    size="small"
                    multiline
                    minRows={2}
                    slotProps={{ htmlInput: { maxLength: MENU_ITEM_LIMITS.description } }}
                    error={Boolean(fieldState.error)}
                    helperText={fieldState.error?.message ?? `${(field.value ?? '').length}/${MENU_ITEM_LIMITS.description}`}
                  />
                )}
              />
            </FormSection>

            <Divider />

            <FormSection title="Pricing">
              <Controller
                name="priceMode"
                control={control}
                render={({ field }) => (
                  <ToggleButtonGroup
                    value={field.value}
                    exclusive
                    onChange={(_, v) => v && field.onChange(v)}
                    size="small"
                    fullWidth
                    color="primary"
                  >
                    <ToggleButton value="number" data-testid="item-mode-price">Single price</ToggleButton>
                    <ToggleButton value="variants" data-testid="item-mode-variants">Portions / variants</ToggleButton>
                  </ToggleButtonGroup>
                )}
              />

              {priceMode === 'number' && (
                <Controller
                  name="price"
                  control={control}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      label="Price (Rs)"
                      type="number"
                      fullWidth
                      size="small"
                      slotProps={{ htmlInput: { 'data-testid': 'item-price', min: 0 } }}
                      error={Boolean(fieldState.error)}
                      helperText={fieldState.error?.message ?? 'Leave empty to save as a draft; a price is required to publish.'}
                    />
                  )}
                />
              )}

              {priceMode === 'variants' && (
                <Stack spacing={1.5}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                    <Autocomplete
                      multiple
                      size="small"
                      fullWidth
                      options={allVGroups}
                      getOptionLabel={(g) => g.name}
                      value={selectedVGroups}
                      onChange={(_, v) => changeVGroups(v.map((g) => g.id))}
                      data-testid="item-vgroups"
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Variant groups (optional)"
                          placeholder="e.g. Filling, Preparation style"
                          helperText="Pick reusable groups to price every combination, or leave empty for plain portions."
                        />
                      )}
                    />
                    <Button size="small" onClick={() => setQuick('vgroup')} sx={{ whiteSpace: 'nowrap', mt: 0.5 }} data-testid="item-vgroup-new">
                      New group
                    </Button>
                  </Stack>

                  {selectedVGroups.map((g) => (
                    <Box key={g.id}>
                      <Typography variant="caption" color="text.secondary">
                        {g.name} — tap to include / exclude values for this item
                      </Typography>
                      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', mt: 0.5 }}>
                        {g.values.filter((v) => !v.archivedAt && v.isActive).map((v) => {
                          const subset = restricted[g.id];
                          const on = !subset || subset.length === 0 || subset.includes(v.id);
                          return (
                            <Chip
                              key={v.id}
                              size="small"
                              label={v.label}
                              color={on ? 'primary' : 'default'}
                              variant={on ? 'filled' : 'outlined'}
                              onClick={() => {
                                const all = g.values.filter((x) => !x.archivedAt && x.isActive).map((x) => x.id);
                                const current = subset && subset.length > 0 ? subset : all;
                                const next = current.includes(v.id) ? current.filter((x) => x !== v.id) : [...current, v.id];
                                if (next.length === 0) return;
                                setValue(
                                  'variantGroupValues',
                                  { ...restricted, [g.id]: next.length === all.length ? [] : next },
                                  { shouldDirty: true },
                                );
                                if (!next.includes(v.id)) {
                                  const kept = getValues('variants').filter((r) => !r.valueIds.includes(v.id));
                                  replace(kept);
                                }
                              }}
                            />
                          );
                        })}
                      </Stack>
                    </Box>
                  ))}

                  {selectedVGroups.length > 0 && (
                    <Button size="small" variant="outlined" onClick={generateCombinations} sx={{ alignSelf: 'flex-start' }} data-testid="item-generate-combos">
                      Generate all combinations
                    </Button>
                  )}

                  {variantFields.map((vf, i) => {
                    const row = watchedVariants[i];
                    const combo = (row?.valueIds ?? []).length > 0;
                    return (
                      <Stack
                        key={vf.id}
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1}
                        sx={{ alignItems: { sm: 'center' } }}
                        data-testid={`item-variant-row-${i}`}
                      >
                        {combo ? (
                          <Typography variant="body2" sx={{ flex: 1, fontWeight: 600 }}>
                            {(row?.valueIds ?? []).map(valueLabel).join(' / ')}
                          </Typography>
                        ) : (
                          <Controller
                            name={`variants.${i}.label`}
                            control={control}
                            render={({ field, fieldState }) => (
                              <TextField
                                {...field}
                                label="Portion"
                                size="small"
                                sx={{ flex: 1 }}
                                slotProps={{ htmlInput: { maxLength: MENU_ITEM_LIMITS.variantLabel, 'data-testid': `item-variant-label-${i}` } }}
                                error={Boolean(fieldState.error)}
                                helperText={fieldState.error?.message}
                              />
                            )}
                          />
                        )}
                        <Controller
                          name={`variants.${i}.price`}
                          control={control}
                          render={({ field, fieldState }) => (
                            <TextField
                              {...field}
                              label="Price"
                              type="number"
                              size="small"
                              sx={{ width: 120, flexShrink: 0 }}
                              slotProps={{ htmlInput: { 'data-testid': `item-variant-price-${i}`, min: 0 } }}
                              error={Boolean(fieldState.error)}
                              helperText={fieldState.error?.message}
                            />
                          )}
                        />
                        <Controller
                          name={`variants.${i}.isAvailable`}
                          control={control}
                          render={({ field }) => (
                            <FormControlLabel
                              control={<Switch size="small" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />}
                              label="Available"
                            />
                          )}
                        />
                        <IconButton size="small" onClick={() => remove(i)} aria-label="Remove variant">
                          <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    );
                  })}

                  {selectedVGroups.length === 0 && (
                    <Button
                      size="small"
                      startIcon={<AddRoundedIcon />}
                      data-testid="item-add-portion"
                      onClick={() => {
                        if (variantFields.length >= MENU_ITEM_LIMITS.variantsMax) {
                          toast.error(`You can add up to ${MENU_ITEM_LIMITS.variantsMax} portions.`);
                          return;
                        }
                        append({ label: '', price: '', valueIds: [], isAvailable: true, isActive: true });
                      }}
                      sx={{ alignSelf: 'flex-start' }}
                    >
                      Add portion
                    </Button>
                  )}
                  <Typography variant="caption" color="text.secondary">
                    A variant without a price stays unorderable and blocks publishing until it is priced.
                  </Typography>
                </Stack>
              )}
            </FormSection>

            <Divider />

            <FormSection title="More info">
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="spiceLevel"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      select
                      label="Spice level"
                      size="small"
                      fullWidth
                      data-testid="item-spice"
                      slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                    >
                      <MenuItem value=""><Typography variant="body2" color="text.secondary">Not specified</Typography></MenuItem>
                      {[0, 1, 2, 3, 4, 5].map((n) => (
                        <MenuItem key={n} value={String(n)}>{n === 0 ? '0 — not spicy' : `${n} / 5`}</MenuItem>
                      ))}
                    </TextField>
                  )}
                />
                <Controller
                  name="prepTimeMinutes"
                  control={control}
                  render={({ field, fieldState }) => (
                    <TextField
                      {...field}
                      label="Preparation time (min)"
                      type="number"
                      size="small"
                      fullWidth
                      slotProps={{ htmlInput: { min: 0, max: 600, 'data-testid': 'item-prep' } }}
                      error={Boolean(fieldState.error)}
                      helperText={fieldState.error?.message}
                    />
                  )}
                />
              </Stack>
              <Controller
                name="allergens"
                control={control}
                render={({ field }) => (
                  <TextField {...field} label="Allergens (comma separated)" fullWidth size="small" placeholder="gluten, nuts, dairy" slotProps={{ htmlInput: { 'data-testid': 'item-allergens' } }} />
                )}
              />
              <Controller
                name="ingredients"
                control={control}
                render={({ field }) => (
                  <TextField {...field} label="Ingredients (comma separated)" fullWidth size="small" placeholder="Tomato, garlic, cream" />
                )}
              />
              <Controller
                name="tags"
                control={control}
                render={({ field }) => (
                  <TextField {...field} label="Tags (comma separated)" fullWidth size="small" placeholder="spicy, chef special" />
                )}
              />
              <Controller
                name="addOnIds"
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    multiple
                    size="small"
                    options={addOns.filter((a) => !a.archivedAt)}
                    getOptionLabel={(a) => a.name}
                    value={addOns.filter((a) => field.value.includes(a.id))}
                    onChange={(_, v) => field.onChange(v.map((a) => a.id))}
                    renderInput={(params) => <TextField {...params} label="Add-ons (optional)" />}
                  />
                )}
              />
              <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Controller
                  name="isAvailable"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel control={<Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />} label="Available for order" />
                  )}
                />
                <Controller
                  name="isFeatured"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel control={<Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />} label="Feature on homepage" />
                  )}
                />
                <Controller
                  name="isActive"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel control={<Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />} label="Active" />
                  )}
                />
              </Stack>
            </FormSection>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={onSubmit} disabled={busy} data-testid="item-save">
            {saving ? 'Saving…' : 'Save item'}
          </Button>
        </DialogActions>
      </Dialog>

      {quick === 'group' && (
        <QuickCreateDialog
          title="New group"
          label="Group name"
          testId="quick-group"
          onClose={() => setQuick(null)}
          onCreate={async (n) => {
            const g = await menuApi.createGroup({ name: n });
            setXGroups((p) => [...p, g]);
            setGroupId(g.id);
            setValue('categoryId', '');
            setValue('subcategoryId', '');
            onConfigChanged();
            setQuick(null);
          }}
        />
      )}
      {quick === 'category' && (
        <CategoryDialog
          category={null}
          groups={allGroups}
          defaultGroupId={groupId}
          onClose={() => setQuick(null)}
          onGroupCreated={(g) => setXGroups((p) => [...p, g])}
          onSaved={(saved) => {
            const withShape = { ...saved, subcategories: saved.subcategories ?? [], _count: saved._count ?? { items: 0 } };
            setXCategories((p) => [...p, withShape]);
            if (saved.groupId) setGroupId(saved.groupId);
            setValue('categoryId', saved.id, { shouldValidate: true });
            setValue('subcategoryId', '');
            onConfigChanged();
            setQuick(null);
          }}
        />
      )}
      {quick === 'subcategory' && (
        <QuickCreateDialog
          title="New subcategory"
          label="Subcategory name"
          testId="quick-subcategory"
          onClose={() => setQuick(null)}
          onCreate={async (n) => {
            const s = await menuApi.createSubcategory({ categoryId, name: n });
            setXSubs((p) => [...p, s]);
            setValue('subcategoryId', s.id, { shouldValidate: true });
            onConfigChanged();
            setQuick(null);
          }}
        />
      )}
      {quick === 'dietary' && (
        <QuickCreateDialog
          title="New dietary option"
          label="Name"
          testId="quick-dietary"
          onClose={() => setQuick(null)}
          onCreate={async (n) => {
            const d = await menuApi.createDietary({ name: n });
            setXDietary((p) => [...p, d]);
            setValue('dietaryId', d.id, { shouldValidate: true });
            onConfigChanged();
            setQuick(null);
          }}
        />
      )}
      {quick === 'vgroup' && (
        <QuickCreateDialog
          title="New variant group"
          label="Group name (e.g. Filling)"
          extraLabel="Values, comma separated (e.g. Vegetable, Chicken)"
          testId="quick-vgroup"
          onClose={() => setQuick(null)}
          onCreate={async (n, extra) => {
            const values = extra.split(',').map((x) => x.trim()).filter(Boolean).map((label) => ({ label }));
            const g = await menuApi.createVariantGroup({ name: n, values });
            setXVGroups((p) => [...p, g]);
            changeVGroups([...getValues('variantGroupIds'), g.id]);
            onConfigChanged();
            setQuick(null);
          }}
        />
      )}
    </>
  );
}
