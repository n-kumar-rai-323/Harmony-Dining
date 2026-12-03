'use client';

import { useState } from 'react';

import { Box, IconButton, Paper, Stack, TextField } from '@mui/material';
import DragIndicatorRoundedIcon from '@mui/icons-material/DragIndicatorRounded';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import KeyboardArrowUpRoundedIcon from '@mui/icons-material/KeyboardArrowUpRounded';

import { useToast } from '@/components/admin/toast';
import { AdminApiError } from '@/lib/admin/api';
import { useAdminQuery } from '@/lib/admin/use-admin-query';

export function errMsg(e: unknown): string {
  return e instanceof AdminApiError
    ? (e.messages[0] ?? 'Request failed.')
    : 'Something went wrong. Please try again.';
}

/** Props that put a data-testid on the real <input>/<button> inside an MUI field. */
export function tid(id: string): Record<string, string> {
  return { 'data-testid': id };
}

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** Active list always; archived list only requested when `showArchived`. */
export function useConfigList<T extends { archivedAt: string | null }>(
  basePath: string,
  showArchived: boolean,
) {
  const join = (q: string) => (basePath.includes('?') ? `${basePath}&${q}` : `${basePath}?${q}`);
  const active = useAdminQuery<T[]>(basePath);
  const archived = useAdminQuery<T[]>(showArchived && basePath ? join('archived=true') : '');
  return {
    active: (active.data ?? []).filter((r) => !r.archivedAt),
    archived: (archived.data ?? []).filter((r) => !!r.archivedAt),
    loading: active.loading || (showArchived && archived.loading),
    error: active.error ?? archived.error,
    reload: () => {
      active.reload();
      archived.reload();
    },
  };
}

/** Colour input: hex text field plus native colour picker. */
export function ColorField({
  value,
  onChange,
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  testId: string;
}) {
  const invalid = value !== '' && !HEX_RE.test(value);
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
      <TextField
        size="small"
        label="Color (#rrggbb)"
        value={value}
        onChange={(e) => onChange(e.target.value.trim())}
        error={invalid}
        helperText={invalid ? 'Use the format #rrggbb, e.g. #2e7d32' : ' '}
        slotProps={{ htmlInput: tid(testId) }}
        sx={{ flexGrow: 1 }}
      />
      <Box
        component="input"
        type="color"
        aria-label="Pick color"
        value={HEX_RE.test(value) ? value : '#9e9e9e'}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        sx={{ width: 40, height: 40, p: 0, border: 0, bgcolor: 'transparent', cursor: 'pointer' }}
      />
    </Stack>
  );
}

export function Swatch({ color }: { color: string | null }) {
  return (
    <Box
      sx={{
        width: 18,
        height: 18,
        borderRadius: '50%',
        flexShrink: 0,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: color && HEX_RE.test(color) ? color : 'grey.400',
      }}
    />
  );
}

/** Plain (non-draggable) row used for archived entries. */
export function StaticRow({
  testId,
  children,
}: {
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <Paper
      variant="outlined"
      data-testid={testId}
      sx={{ p: 1.25, display: 'flex', alignItems: 'center', gap: 1, opacity: 0.8 }}
    >
      {children}
    </Paper>
  );
}

type SortableProps<T extends { id: string }> = {
  items: T[];
  enabled: boolean;
  /** Prefix for the row test id: `<prefix>-row-<id>`. */
  prefix: string;
  onReorder: (ids: string[]) => Promise<unknown>;
  renderItem: (item: T) => React.ReactNode;
};

/**
 * Reorderable list using native HTML5 drag and drop, with up/down buttons as
 * a keyboard / touch alternative. Applies the new order optimistically and
 * reverts with a toast if `onReorder` rejects.
 */
export function SortableList<T extends { id: string }>({
  items,
  enabled,
  prefix,
  onReorder,
  renderItem,
}: SortableProps<T>) {
  const toast = useToast();
  // The override is tied to the items array it was derived from, so a reload
  // (new array) automatically discards it.
  const [local, setLocal] = useState<{ base: T[]; ids: string[] } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const ordered =
    local && local.base === items
      ? local.ids.map((id) => items.find((i) => i.id === id)).filter((i): i is T => !!i)
      : items;

  async function commit(ids: string[]) {
    setLocal({ base: items, ids });
    try {
      await onReorder(ids);
    } catch (e) {
      setLocal(null);
      toast.error(errMsg(e));
    }
  }

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= ordered.length) return;
    const ids = ordered.map((i) => i.id);
    const [m] = ids.splice(from, 1);
    ids.splice(to, 0, m);
    void commit(ids);
  }

  return (
    <Stack spacing={1}>
      {ordered.map((item, idx) => {
        const showLine = enabled && dragId && overId === item.id && dragId !== item.id;
        return (
          <Paper
            key={item.id}
            variant="outlined"
            data-testid={`${prefix}-row-${item.id}`}
            draggable={enabled}
            onDragStart={(e) => {
              setDragId(item.id);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', item.id);
            }}
            onDragOver={(e) => {
              if (!dragId) return;
              e.preventDefault();
              if (overId !== item.id) setOverId(item.id);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const from = ordered.findIndex((i) => i.id === dragId);
              setDragId(null);
              setOverId(null);
              if (from >= 0) move(from, idx);
            }}
            onDragEnd={() => {
              setDragId(null);
              setOverId(null);
            }}
            sx={{
              p: 1.25,
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              opacity: dragId === item.id ? 0.5 : 1,
              borderTop: showLine ? '3px solid' : undefined,
              borderTopColor: showLine ? 'primary.main' : undefined,
            }}
          >
            {enabled && (
              <>
                <DragIndicatorRoundedIcon
                  fontSize="small"
                  color="disabled"
                  sx={{ cursor: 'grab', display: { xs: 'none', sm: 'block' } }}
                />
                <Stack sx={{ flexShrink: 0 }}>
                  <IconButton
                    size="small"
                    aria-label="Move up"
                    data-testid={`sort-up-${item.id}`}
                    disabled={idx === 0}
                    onClick={() => move(idx, idx - 1)}
                    sx={{ p: 0.25 }}
                  >
                    <KeyboardArrowUpRoundedIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    size="small"
                    aria-label="Move down"
                    data-testid={`sort-down-${item.id}`}
                    disabled={idx === ordered.length - 1}
                    onClick={() => move(idx, idx + 1)}
                    sx={{ p: 0.25 }}
                  >
                    <KeyboardArrowDownRoundedIcon fontSize="small" />
                  </IconButton>
                </Stack>
              </>
            )}
            {renderItem(item)}
          </Paper>
        );
      })}
    </Stack>
  );
}
