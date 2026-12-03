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
  DialogContentText,
  DialogTitle,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import LibraryBooksRoundedIcon from '@mui/icons-material/LibraryBooksRounded';

import { DialogHeader, QueryBoundary } from '@/components/admin/ui';
import { useToast } from '@/components/admin/toast';
import { useAdminQuery } from '@/lib/admin/use-admin-query';
import { menuApi, MENU_PATH, type TemplateInfo, type TemplatePreview } from '@/lib/admin/resources/menu';
import { errMsg } from './menu-config-shared';
import type { PanelPerms } from './menu-config-entities';

type ApplyResult = Awaited<ReturnType<typeof menuApi.applyTemplate>>;

const countText = (c: TemplateInfo['counts']) =>
  `${c.categories} categories, ${c.subcategories} subcategories, ${c.items} items, ${c.variantGroups} variant groups, ${c.variants} variants`;

function PreviewDialog({
  tpl,
  canDelete,
  onClose,
  onApplied,
}: {
  tpl: TemplateInfo;
  canDelete: boolean;
  onClose: () => void;
  onApplied: () => void;
}) {
  const toast = useToast();
  const q = useAdminQuery<TemplatePreview>(`${MENU_PATH}/templates/${tpl.key}/preview`);
  const [confirm, setConfirm] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<ApplyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pv = q.data;

  async function apply() {
    setApplying(true);
    setError(null);
    try {
      const r = await menuApi.applyTemplate(tpl.key, pv?.template.version ?? tpl.version);
      setResult(r);
      setConfirm(false);
      toast.success(`Template applied: ${r.created.items} items created, ${r.skipped.items} skipped`);
      q.reload();
      onApplied();
    } catch (e) {
      const m = errMsg(e);
      setError(m);
      setConfirm(false);
      toast.error(m);
    } finally {
      setApplying(false);
    }
  }

  return (
    <Dialog open onClose={applying ? undefined : onClose} maxWidth="lg" fullWidth>
      <DialogHeader icon={LibraryBooksRoundedIcon} title={`Preview: ${tpl.name}`} subtitle={tpl.description} onClose={applying ? undefined : onClose} />
      <DialogContent dividers>
        <QueryBoundary loading={q.loading} error={q.error} onRetry={q.reload}>
          {pv && (
            <Stack spacing={2}>
              {error && <Alert severity="error">{error}</Alert>}
              {result && (
                <Alert severity="success" data-testid="tpl-result">
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Template applied.
                  </Typography>
                  <Typography variant="body2" data-testid="tpl-result-created">
                    Created: {countText(result.created)}
                  </Typography>
                  <Typography variant="body2" data-testid="tpl-result-skipped">
                    Skipped (already existed): {countText(result.skipped)}
                  </Typography>
                </Alert>
              )}
              <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
                <Chip label={`${pv.totals.categories} categories`} />
                <Chip label={`${pv.totals.subcategories} subcategories`} />
                <Chip label={`${pv.totals.items} items`} />
                <Chip label={`${pv.totals.variantGroups} variant groups`} />
                <Chip label={`${pv.totals.variants} variants`} />
                <Chip color="success" label={`${pv.newItems} new items`} />
                <Chip label={`${pv.existingItems} existing items`} />
                <Chip label={`${pv.categoriesAlreadyPresent} categories already present`} />
              </Stack>
              {pv.corrections.length > 0 && (
                <Alert severity="info">
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Corrections
                  </Typography>
                  {pv.corrections.map((c, i) => (
                    <Typography key={i} variant="body2">
                      {c.from} → {c.to}
                    </Typography>
                  ))}
                </Alert>
              )}
              {pv.reviewNotes.length > 0 && (
                <Alert severity="warning">
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Review notes
                  </Typography>
                  {pv.reviewNotes.map((n, i) => (
                    <Typography key={i} variant="body2">
                      {n}
                    </Typography>
                  ))}
                </Alert>
              )}
              {pv.notes.length > 0 && (
                <Box>
                  <Typography variant="overline" color="text.secondary">
                    Notes
                  </Typography>
                  {pv.notes.map((n, i) => (
                    <Typography key={i} variant="body2">
                      {n}
                    </Typography>
                  ))}
                </Box>
              )}
              <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Category</TableCell>
                      <TableCell>Subcategory</TableCell>
                      <TableCell>Item</TableCell>
                      <TableCell align="right">Variants</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pv.items.map((it, i) => (
                      <TableRow key={i}>
                        <TableCell>{it.category}</TableCell>
                        <TableCell>{it.subcategory ?? '—'}</TableCell>
                        <TableCell>{it.name}</TableCell>
                        <TableCell align="right">{it.variants}</TableCell>
                        <TableCell>{it.exists && <Chip size="small" label="exists" />}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Stack>
          )}
        </QueryBoundary>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={applying}>
          Close
        </Button>
        {canDelete && (
          <Button
            variant="contained"
            disabled={!pv || applying}
            onClick={() => setConfirm(true)}
            data-testid={`tpl-apply-${tpl.key}`}
          >
            {applying ? 'Applying…' : 'Apply template'}
          </Button>
        )}
      </DialogActions>
      <Dialog open={confirm} onClose={applying ? undefined : () => setConfirm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Apply this template?</DialogTitle>
        <DialogContent>
          <DialogContentText component="div">
            Existing records are never overwritten; anything that already exists is skipped. Imported items stay DRAFT
            until their price and dietary classification have been reviewed.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)} disabled={applying}>
            Cancel
          </Button>
          <Button variant="contained" onClick={apply} disabled={applying} data-testid="tpl-confirm-apply">
            {applying ? 'Applying…' : 'Apply'}
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}

export function TemplatesPanel({ canDelete, onChanged }: PanelPerms) {
  const q = useAdminQuery<TemplateInfo[]>(`${MENU_PATH}/templates`);
  const [open, setOpen] = useState<TemplateInfo | null>(null);

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        Templates add a ready-made set of categories, subcategories and items. Preview first to see exactly what would
        be created.
      </Typography>
      <QueryBoundary loading={q.loading} error={q.error} onRetry={q.reload}>
        {(q.data ?? []).length === 0 ? (
          <Alert severity="info">No templates are available.</Alert>
        ) : (
          <Stack spacing={1.5}>
            {(q.data ?? []).map((t) => (
              <Paper key={t.key} variant="outlined" data-testid={`tpl-row-${t.key}`} sx={{ p: 2 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <Typography sx={{ fontWeight: 700 }}>{t.name}</Typography>
                      <Chip size="small" variant="outlined" label={`v${t.version}`} />
                      {t.tenantSpecific && <Chip size="small" color="primary" label="Harmony-specific" />}
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {t.description}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {countText(t.counts)}
                    </Typography>
                  </Box>
                  <Button variant="outlined" onClick={() => setOpen(t)} data-testid={`tpl-preview-${t.key}`}>
                    Preview
                  </Button>
                </Stack>
              </Paper>
            ))}
          </Stack>
        )}
      </QueryBoundary>
      {open && (
        <PreviewDialog
          key={open.key}
          tpl={open}
          canDelete={canDelete}
          onClose={() => setOpen(null)}
          onApplied={onChanged}
        />
      )}
    </Stack>
  );
}
