'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, FileSpreadsheet, X } from 'lucide-react';
import api from '@/lib/api';
import type { Supplier } from '@/types';

type Change = {
  productId: string;
  name: string;
  sku: string | null;
  saleUnit: 'UNIT' | 'KG';
  matchedBy: 'code' | 'name';
  currentCost: number;
  newCost: number | null;
  currentSale: number;
  newSale: number | null;
  bigChange: boolean;
};
type FileRow = { rowNumber: number; code: string; name: string };
type RowList = { count: number; rows: FileRow[] };
type Preview = {
  sheets: string[];
  sheet: string;
  availableColumns: { index: number; label: string }[];
  columns: { code: number | null; name: number | null; price: number | null };
  result: null | {
    changes: Change[];
    unchangedCount: number;
    unmatched: RowList;
    notLinked: RowList;
    invalid: RowList;
    conflicts: RowList;
    missingFromFile: number;
    linkedCount: number;
  };
};
// Lo que el usuario cambió a mano; lo que falta lo detecta el backend.
type Mapping = { sheet?: string; codeCol?: string; nameCol?: string; priceCol?: string };

const MAX_VISIBLE = 300;

// fmtMoney redondea a pesos enteros; acá hay que ver el precio exacto.
const fmtPrice = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2,
  }).format(n);

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;

function PriceCell({ current, next, perKg }: { current: number; next: number | null; perKg: boolean }) {
  const unit = perKg ? '/kg' : '';
  if (next === null || Math.abs(next - current) < 0.005) {
    return <span style={{ color: 'var(--text3)' }}>{fmtPrice(current)}{unit}</span>;
  }
  const pct = current > 0 ? (next / current - 1) * 100 : null;
  return (
    <span>
      <span style={{ color: 'var(--text3)' }}>{fmtPrice(current)} → </span>
      <strong>{fmtPrice(next)}{unit}</strong>
      {pct !== null && <span style={{ color: 'var(--text3)' }}> ({pct > 0 ? '+' : ''}{pct.toFixed(1)}%)</span>}
    </span>
  );
}

function SkippedRows({ title, hint, list }: { title: string; hint: string; list: RowList }) {
  if (list.count === 0) return null;
  return (
    <details style={{ fontSize: 12, border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px' }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{title} ({list.count})</summary>
      <div style={{ color: 'var(--text3)', margin: '6px 0' }}>{hint}</div>
      <div style={{ maxHeight: 140, overflowY: 'auto' }}>
        {list.rows.map((r) => (
          <div key={r.rowNumber}>Fila {r.rowNumber}: {[r.code, r.name].filter(Boolean).join(' · ')}</div>
        ))}
        {list.count > list.rows.length && <div style={{ color: 'var(--text3)' }}>y {list.count - list.rows.length} más</div>}
      </div>
    </details>
  );
}

export default function SupplierPriceImportModal({ supplier, onClose, onApplied }: {
  supplier: Supplier;
  onClose: () => void;
  onApplied: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [target, setTarget] = useState<'cost' | 'sale'>('cost');
  const [saleMode, setSaleMode] = useState<'keep' | 'proportional' | 'markup'>('keep');
  const [markupPct, setMarkupPct] = useState('');
  const [adjustPct, setAdjustPct] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const requestId = useRef(0);

  const needsMarkup = target === 'cost' && saleMode === 'markup' && markupPct.trim() === '';

  const buildForm = () => {
    const form = new FormData();
    Object.entries(mapping).forEach(([k, v]) => { if (v !== undefined) form.append(k, v); });
    form.append('target', target);
    form.append('saleMode', saleMode);
    form.append('markupPct', markupPct);
    form.append('adjustPct', adjustPct);
    if (file) form.append('file', file);
    return form;
  };

  // Cada cambio de archivo u opciones recalcula la vista previa. Mientras
  // tanto "loading" bloquea el botón: nunca se aplica algo distinto a lo que
  // se está viendo.
  useEffect(() => {
    if (!file || needsMarkup) return;
    const id = ++requestId.current;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.post<Preview>(`/suppliers/${supplier.id}/price-import/preview`, buildForm());
        if (id !== requestId.current) return;
        setPreview(data);
        setError('');
      } catch (err) {
        if (id !== requestId.current) return;
        setError(errorMessage(err, 'No se pudo leer el archivo'));
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, mapping, target, saleMode, markupPct, adjustPct, supplier.id]);

  const change = (update: () => void) => { update(); if (file) setLoading(true); };

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setMapping({});
    setPreview(null);
    setError('');
    setExcluded(new Set());
    setLoading(true);
  };

  const result = preview?.result ?? null;
  const selectedCount = result ? result.changes.filter((c) => !excluded.has(c.productId)).length : 0;
  const bigCount = result ? result.changes.filter((c) => c.bigChange).length : 0;
  // Los cambios grandes primero: son los que hay que mirar.
  const visible = result
    ? [...result.changes].sort((a, b) => Number(b.bigChange) - Number(a.bigChange)).slice(0, MAX_VISIBLE)
    : [];
  const canApply = Boolean(file) && !loading && !applying && !error && !needsMarkup && selectedCount > 0;

  const toggle = (id: string) => setExcluded((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const apply = async () => {
    setApplying(true);
    try {
      const form = buildForm();
      form.append('excludedIds', JSON.stringify([...excluded]));
      const { data } = await api.post<{ count: number }>(`/suppliers/${supplier.id}/price-import/apply`, form);
      toast.success(`${data.count} ${data.count === 1 ? 'producto actualizado' : 'productos actualizados'}`);
      onApplied();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudieron actualizar los precios'));
      setApplying(false);
    }
  };

  const columnSelect = (label: string, key: 'codeCol' | 'nameCol' | 'priceCol', value: number | null) => (
    <div className="form-group" style={{ marginBottom: 0, flex: 1, minWidth: 160 }}>
      <label className="form-label">{label}</label>
      <select
        aria-label={label}
        value={mapping[key] ?? value ?? ''}
        disabled={applying}
        onChange={(e) => change(() => setMapping((m) => ({ ...m, [key]: e.target.value })))}
      >
        <option value="">{key === 'priceCol' ? 'Elegir...' : 'Ninguna'}</option>
        {preview?.availableColumns.map((c) => <option key={c.index} value={c.index}>{c.label}</option>)}
      </select>
    </div>
  );

  // Portal: dentro del contenido de la página la barra lateral lo taparía.
  return createPortal(
    <div className="modal-overlay">
      <div className="modal modal-xl" role="dialog" aria-modal="true" aria-label="Actualizar precios con Excel">
        <div className="modal-header">
          <span style={{ fontWeight: 800, fontSize: 15 }}>{supplier.name}: actualizar precios con Excel</span>
          <button onClick={onClose} disabled={applying} className="btn btn-ghost btn-xs" aria-label="Cerrar"><X size={14} /></button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="btn btn-secondary btn-sm" style={{ gap: 6, cursor: 'pointer', maxWidth: '100%' }}>
              <FileSpreadsheet size={14} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {file ? `${file.name} (cambiar)` : 'Elegir archivo de Excel'}
              </span>
              <input
                type="file"
                accept=".xlsx,.xls"
                disabled={applying}
                onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }}
                style={{ display: 'none' }}
              />
            </label>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 6 }}>
              Subí la lista tal como te la manda el proveedor (.xlsx). Los productos se reconocen por código (SKU) o, si no coincide, por nombre exacto.
              No se guarda nada hasta que confirmes.
            </div>
          </div>

          {preview && (
            <>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {preview.sheets.length > 1 && (
                  <div className="form-group" style={{ marginBottom: 0, flex: 1, minWidth: 160 }}>
                    <label className="form-label">Hoja</label>
                    <select
                      aria-label="Hoja"
                      value={mapping.sheet ?? preview.sheet}
                      disabled={applying}
                      onChange={(e) => change(() => setMapping({ sheet: e.target.value }))}
                    >
                      {preview.sheets.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                )}
                {columnSelect('Columna del código', 'codeCol', preview.columns.code)}
                {columnSelect('Columna del nombre', 'nameCol', preview.columns.name)}
                {columnSelect('Columna del precio', 'priceCol', preview.columns.price)}
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <div className="form-group" style={{ marginBottom: 0, flex: 1, minWidth: 160 }}>
                  <label className="form-label">El precio del archivo es</label>
                  <select aria-label="El precio del archivo es" value={target} disabled={applying} onChange={(e) => change(() => setTarget(e.target.value as typeof target))}>
                    <option value="cost">Mi costo de compra</option>
                    <option value="sale">Mi precio de venta</option>
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0, flex: 1, minWidth: 160 }}>
                  <label className="form-label">Sumar o restar %</label>
                  <input
                    type="number" step="any" aria-label="Sumar o restar %" value={adjustPct} disabled={applying}
                    onChange={(e) => change(() => setAdjustPct(e.target.value))}
                    placeholder="Ej: 21 si viene sin IVA"
                  />
                </div>
                {target === 'cost' && (
                  <div className="form-group" style={{ marginBottom: 0, flex: 1, minWidth: 200 }}>
                    <label className="form-label">Precio de venta</label>
                    <select aria-label="Precio de venta" value={saleMode} disabled={applying} onChange={(e) => change(() => setSaleMode(e.target.value as typeof saleMode))}>
                      <option value="keep">No cambiarlo</option>
                      <option value="proportional">Subirlo igual que el costo</option>
                      <option value="markup">Costo + ganancia fija</option>
                    </select>
                  </div>
                )}
                {target === 'cost' && saleMode === 'markup' && (
                  <div className="form-group" style={{ marginBottom: 0, width: 120 }}>
                    <label className="form-label">Ganancia %</label>
                    <input
                      type="number" step="any" aria-label="Ganancia %" value={markupPct} disabled={applying}
                      onChange={(e) => change(() => setMarkupPct(e.target.value))}
                      placeholder="Ej: 40"
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {error && <div role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>{error}</div>}
          {needsMarkup && <div style={{ fontSize: 13, color: 'var(--text2)' }}>Escribí el % de ganancia para ver los precios nuevos.</div>}
          {loading && !needsMarkup && !preview && <div style={{ display: 'grid', placeItems: 'center', height: 120 }}><div className="spinner" /></div>}
          {preview && !result && !loading && !error && (
            <div style={{ fontSize: 13, color: 'var(--text2)' }}>
              Elegí cuál es la columna del precio y la del código o el nombre para ver los cambios.
            </div>
          )}

          {result && !error && !needsMarkup && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, opacity: loading ? 0.5 : 1 }}>
              <div style={{ fontSize: 13 }}>
                <strong>{result.changes.length}</strong> con precio nuevo · {result.unchangedCount} sin cambios · {result.missingFromFile} de este proveedor no están en el archivo
              </div>

              {result.linkedCount === 0 && (
                <div style={{ fontSize: 13, color: 'var(--warn)' }}>
                  Este proveedor todavía no tiene productos vinculados. Vinculalos desde Proveedores → Productos y volvé a subir el archivo.
                </div>
              )}
              {bigCount > 0 && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, color: 'var(--warn)' }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                  {bigCount === 1 ? '1 producto cambia' : `${bigCount} productos cambian`} más de un 50%. Revisá que sea correcto (están primero en la lista).
                </div>
              )}

              {visible.length > 0 && (
                <div style={{ maxHeight: 320, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
                  {visible.map((c) => (
                    <label key={c.productId} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={!excluded.has(c.productId)}
                        disabled={applying}
                        onChange={() => toggle(c.productId)}
                        style={{ width: 'auto', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>
                          {c.bigChange && <AlertTriangle size={12} aria-label="Cambio grande" style={{ display: 'inline', color: 'var(--warn)', marginRight: 4, verticalAlign: -1 }} />}
                          {c.name}
                          <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text3)' }}>
                            {c.sku ? ` ${c.sku}` : ''}{c.matchedBy === 'name' ? ' · reconocido por nombre' : ''}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, display: 'flex', gap: '2px 16px', flexWrap: 'wrap' }}>
                          <span>Costo: <PriceCell current={c.currentCost} next={c.newCost} perKg={c.saleUnit === 'KG'} /></span>
                          <span>Venta: <PriceCell current={c.currentSale} next={c.newSale} perKg={c.saleUnit === 'KG'} /></span>
                        </div>
                      </div>
                    </label>
                  ))}
                  {result.changes.length > visible.length && (
                    <div style={{ padding: 10, fontSize: 12, color: 'var(--text3)' }}>
                      y {result.changes.length - visible.length} productos más, que también se actualizan
                    </div>
                  )}
                </div>
              )}

              <SkippedRows title="No encontrados" list={result.unmatched}
                hint="Ningún producto tuyo tiene ese código ni ese nombre. No se crean productos nuevos." />
              <SkippedRows title="De otro proveedor o sin proveedor" list={result.notLinked}
                hint="Existen en tus productos, pero no están vinculados a este proveedor. Vinculalos y volvé a subir el archivo." />
              <SkippedRows title="Repetidos con distinto precio" list={result.conflicts}
                hint="El mismo producto aparece más de una vez con precios diferentes, así que no se actualiza." />
              <SkippedRows title="Sin un precio válido" list={result.invalid}
                hint="La celda del precio está vacía, no es un número o está en dólares." />
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button onClick={onClose} disabled={applying} className="btn btn-secondary btn-sm">Cancelar</button>
          <button onClick={apply} disabled={!canApply} className="btn btn-primary btn-sm">
            {applying || (loading && file && !needsMarkup)
              ? <span className="spinner" style={{ width: 14, height: 14 }} />
              : `Actualizar ${selectedCount} ${selectedCount === 1 ? 'producto' : 'productos'}`}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
