'use client';

import { useState } from 'react';
import { Box, TextField, Tooltip, Typography } from '@mui/material';

import { useToast } from '@/components/admin/toast';
import { AdminApiError } from '@/lib/admin/api';
import { formatPrice, menuApi, type MenuItem } from '@/lib/admin/resources/menu';

/**
 * Price cell that can be edited in place: click the price, type, press Enter.
 * Only for single-price dishes (dishes with portions are edited in the form,
 * because each portion has its own price).
 */
export function InlinePrice({
  item,
  canEdit,
  onSaved,
}: {
  item: MenuItem;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);

  const editable = canEdit && !item.deletedAt && item.variants.length === 0;
  const label = formatPrice(item);

  if (!editable) return <>{label}</>;

  async function save() {
    const text = value.trim();
    const current = item.price == null ? '' : String(Number(item.price));
    if (text === current) {
      setEditing(false);
      return;
    }
    const price = Number(text);
    if (text === '' || !Number.isFinite(price) || price < 0) {
      toast.error('Enter a price of 0 or more');
      return;
    }
    setSaving(true);
    try {
      await menuApi.updateItem(item.id, { price });
      toast.success('Price updated');
      setEditing(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof AdminApiError ? err.messages[0] : 'Could not update the price');
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <TextField
        autoFocus
        size="small"
        type="number"
        value={value}
        disabled={saving}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => void save()}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void save();
          if (e.key === 'Escape') setEditing(false);
        }}
        slotProps={{ htmlInput: { min: 0, 'data-testid': `price-input-${item.id}`, style: { padding: '4px 8px', width: 76 } } }}
      />
    );
  }

  return (
    <Tooltip title="Click to change the price">
      <Box
        component="button"
        type="button"
        data-testid={`price-edit-${item.id}`}
        onClick={(e) => {
          e.stopPropagation();
          setValue(item.price == null ? '' : String(Number(item.price)));
          setEditing(true);
        }}
        sx={{
          font: 'inherit',
          color: 'inherit',
          cursor: 'text',
          bgcolor: 'transparent',
          border: '1px dashed transparent',
          borderRadius: 1,
          px: 0.75,
          py: 0.25,
          ml: -0.75,
          '&:hover': { borderColor: 'divider', bgcolor: 'action.hover' },
        }}
      >
        <Typography component="span" variant="body2" color={item.price == null ? 'text.disabled' : 'inherit'}>
          {item.price == null ? 'Set price' : label}
        </Typography>
      </Box>
    </Tooltip>
  );
}
