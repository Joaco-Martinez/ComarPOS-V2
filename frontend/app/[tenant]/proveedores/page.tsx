/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import AppLayout from '@/components/AppLayout';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import type { Supplier, Product } from '@/types';
import { normalizeArray, fmtMoney, num } from '@/lib/helpers';
import ResponsiveTable, { type ResponsiveTableColumn } from '@/components/mobile/ResponsiveTable';
import FilterBar from '@/components/mobile/FilterBar';
import SupplierPriceImportModal from '@/components/SupplierPriceImportModal';
import { Truck, Plus, Edit2, Trash2, X, CreditCard, Package, Search, FileSpreadsheet } from 'lucide-react';

const emptyForm = { name: '', cuit: '', contactName: '', phone: '', email: '', address: '', notes: '' };

export default function ProveedoresPage() {
  const { tenant } = useParams<{ tenant: string }>();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<'create' | 'edit' | null>(null);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Supplier | null>(null);

  const [detail, setDetail] = useState<Supplier | null>(null);
  const [importing, setImporting] = useState<Supplier | null>(null);
  const [detailSearch, setDetailSearch] = useState('');
  const [bulkPct, setBulkPct] = useState('');
  const [bulkTarget, setBulkTarget] = useState<'sale' | 'cost' | 'both'>('sale');
  const [applyingBulk, setApplyingBulk] = useState(false);
  const [linking, setLinking] = useState<string | null>(null);
  const [linkSelected, setLinkSelected] = useState<Record<string, boolean>>({});
  const [onlyUnassigned, setOnlyUnassigned] = useState(true);
  const [linkingMany, setLinkingMany] = useState(false);
  const [rowPct, setRowPct] = useState<Record<string, string>>({});
  const [applyingRow, setApplyingRow] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [sr, pr] = await Promise.all([
        api.get('/suppliers'),
        api.get('/products', { params: { limit: 500 } }).catch(() => null),
      ]);
      setSuppliers(normalizeArray<Supplier>(sr.data));
      if (pr) setProducts(normalizeArray<Product>(pr.data));
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const openDetail = (s: Supplier) => { setDetail(s); setDetailSearch(''); setBulkPct(''); setBulkTarget('sale'); setRowPct({}); setLinkSelected({}); setOnlyUnassigned(true); };

  const linkedProducts = products.filter((p) => p.supplierId === detail?.id);
  // Candidatos a vincular: un producto tiene un solo proveedor, así que se
  // listan todos los que no son de este (por defecto solo los que no tienen
  // ninguno). Las variantes heredan el proveedor del padre, no se listan.
  const searchResults = products
    .filter((p) => !p.parentId && p.supplierId !== detail?.id)
    .filter((p) => !onlyUnassigned || !p.supplierId)
    .filter((p) => !detailSearch.trim() || p.name.toLowerCase().includes(detailSearch.toLowerCase()) || p.sku?.toLowerCase().includes(detailSearch.toLowerCase()));
  const linkSelectedIds = searchResults.filter((p) => linkSelected[p.id]).map((p) => p.id);
  const replacingCount = searchResults.filter((p) => linkSelected[p.id] && p.supplierId).length;

  const linkSelectedProducts = async () => {
    if (!detail || linkSelectedIds.length === 0) return;
    setLinkingMany(true);
    try {
      await api.post(`/suppliers/${detail.id}/link-products`, { productIds: linkSelectedIds });
      const ids = new Set(linkSelectedIds);
      setProducts((prev) => prev.map((x) => (ids.has(x.id) || (x.parentId && ids.has(x.parentId)) ? { ...x, supplierId: detail.id, supplier: detail } : x)));
      toast.success(`${linkSelectedIds.length} productos vinculados a ${detail.name}`);
      setLinkSelected({});
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'No se pudieron vincular los productos');
    } finally { setLinkingMany(false); }
  };

  const unlinkProduct = async (p: Product) => {
    setLinking(p.id);
    try {
      await api.put(`/products/${p.id}`, { supplierId: '' });
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, supplierId: null, supplier: null } : x)));
    } catch {
      toast.error('No se pudo quitar el producto');
    } finally { setLinking(null); }
  };

  const applyBulk = async () => {
    if (!detail || bulkPct === '') return;
    setApplyingBulk(true);
    try {
      const { data } = await api.post(`/suppliers/${detail.id}/bulk-price-update`, { percentage: num(bulkPct), target: bulkTarget });
      toast.success(`${data.count} productos actualizados con ${num(bulkPct) >= 0 ? '+' : ''}${bulkPct}%`);
      const { data: pr } = await api.get('/products', { params: { limit: 500 } });
      setProducts(normalizeArray<Product>(pr));
      setBulkPct('');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'No se pudo aplicar el aumento');
    } finally { setApplyingBulk(false); }
  };

  // Mismo % que el aumento en bloque, pero para un solo producto — así el
  // dueño puede corregir puntualmente un producto que aumentó distinto al
  // resto del proveedor, sin tener que ir a Productos y tipear el precio
  // final a mano.
  const applyRowPct = async (p: Product) => {
    const pctStr = rowPct[p.id];
    if (pctStr === undefined || pctStr === '') return;
    const pct = num(pctStr);
    if (!Number.isFinite(pct) || pct <= -100) { toast.error('Porcentaje inválido'); return; }
    const factor = 1 + pct / 100;
    const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
    const isKg = p.saleUnit === 'KG';
    const body: Record<string, number> = {};
    if (bulkTarget === 'sale' || bulkTarget === 'both') {
      const nextPrice = isKg ? 0 : round2(p.price * factor);
      const nextPricePerKg = !isKg ? 0 : round2((p.pricePerKg ?? 0) * factor);
      body.price = nextPrice;
      body.clientPrice = nextPrice;
      body.wholesalePrice = nextPrice;
      if (isKg) {
        body.pricePerKg = nextPricePerKg;
        body.clientPricePerKg = nextPricePerKg;
        body.wholesalePricePerKg = nextPricePerKg;
      }
    }
    if (bulkTarget === 'cost' || bulkTarget === 'both') {
      body.purchasePrice = round2((p.purchasePrice ?? 0) * factor);
    }
    setApplyingRow(p.id);
    try {
      await api.put(`/products/${p.id}`, body);
      toast.success(`"${p.name}" actualizado ${pct >= 0 ? '+' : ''}${pct}%`);
      const { data: pr } = await api.get('/products', { params: { limit: 500 } });
      setProducts(normalizeArray<Product>(pr));
      setRowPct((prev) => ({ ...prev, [p.id]: '' }));
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'No se pudo actualizar el producto');
    } finally { setApplyingRow(null); }
  };


  const openCreate = () => { setForm(emptyForm); setEditing(null); setModal('create'); };
  const openEdit = (s: Supplier) => {
    setEditing(s);
    setForm({ name: s.name, cuit: s.cuit ?? '', contactName: s.contactName ?? '', phone: s.phone ?? '', email: s.email ?? '', address: s.address ?? '', notes: s.notes ?? '' });
    setModal('edit');
  };

  const f = (k: keyof typeof emptyForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  const save = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''));
      if (modal === 'create') {
        await api.post('/suppliers', body);
        toast.success('Proveedor creado');
      } else if (editing) {
        await api.put(`/suppliers/${editing.id}`, body);
        toast.success('Proveedor actualizado');
      }
      setModal(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Error al guardar');
    } finally { setSaving(false); }
  };

  const del = async (s: Supplier) => {
    try {
      await api.delete(`/suppliers/${s.id}`);
      toast.success('Proveedor eliminado');
      load();
    } catch { toast.error('Error al eliminar'); }
    setConfirmDelete(null);
  };

  const filtered = search.trim()
    ? suppliers.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()) || s.cuit?.includes(search))
    : suppliers;

  return (
    <AppLayout
      title="Proveedores"
      subtitle={`${suppliers.length} proveedores`}
      actions={
        <button onClick={openCreate} className="btn btn-primary btn-sm" style={{ gap: 6 }}>
          <Plus size={13} /> Nuevo proveedor
        </button>
      }
    >
      <div style={{ marginBottom: 14 }}>
        <FilterBar search={search} onSearchChange={setSearch} searchPlaceholder="Buscar proveedor..." />
      </div>

      <div className="card">
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200 }}><div className="spinner" /></div>
        ) : (
          <ResponsiveTable
            data={filtered}
            keyFor={(s) => s.id}
            emptyIcon={Truck}
            emptyMessage="Sin proveedores"
            columns={[
              { key: 'nombre', header: 'Nombre', render: (s) => <span style={{ fontWeight: 600, color: 'var(--text)', fontSize: 13 }}>{s.name}</span> },
              { key: 'cuit', header: 'CUIT', render: (s) => <span style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>{s.cuit ?? '—'}</span> },
              { key: 'contacto', header: 'Contacto', render: (s) => <span style={{ fontSize: 12 }}>{s.contactName ?? '—'}</span> },
              { key: 'telefono', header: 'Teléfono', render: (s) => <span style={{ fontSize: 12 }}>{s.phone ?? '—'}</span> },
              { key: 'email', header: 'Email', render: (s) => <span style={{ fontSize: 12, color: 'var(--text3)' }}>{s.email ?? '—'}</span> },
              { key: 'estado', header: 'Estado', render: (s) => <span className={`badge ${s.isActive ? 'badge-green' : 'badge-gray'}`}>{s.isActive ? 'Activo' : 'Inactivo'}</span> },
              {
                key: 'deuda', header: 'Deuda', style: { textAlign: 'right' },
                render: (s) => (
                  <span style={{ fontFamily: 'var(--mono)', fontWeight: 700, fontSize: 12, color: s.currentBalance > 0 ? 'var(--warn)' : 'var(--text3)' }}>
                    {fmtMoney(s.currentBalance)}
                  </span>
                ),
              },
              {
                key: 'acciones', header: '', render: (s) => (
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button onClick={() => openDetail(s)} className="btn btn-ghost btn-xs" title="Productos y aumento de precios"><Package size={12} /></button>
                    <button onClick={() => setImporting(s)} className="btn btn-ghost btn-xs" title="Actualizar precios con Excel"><FileSpreadsheet size={12} /></button>
                    <a href={`/${tenant}/cuentas-corrientes`} className="btn btn-ghost btn-xs" title="Cuenta corriente"><CreditCard size={12} /></a>
                    <button onClick={() => openEdit(s)} className="btn btn-ghost btn-xs"><Edit2 size={12} /></button>
                    <button onClick={() => setConfirmDelete(s)} className="btn btn-ghost btn-xs" style={{ color: 'var(--danger)' }}><Trash2 size={12} /></button>
                  </div>
                ),
              },
            ] as ResponsiveTableColumn<Supplier>[]}
            renderMobileCard={(s) => (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="mobile-card-head">
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{s.name}</span>
                  <span className={`badge ${s.isActive ? 'badge-green' : 'badge-gray'}`}>{s.isActive ? 'Activo' : 'Inactivo'}</span>
                </div>
                <div className="mobile-card-row">
                  <span>CUIT</span>
                  <span style={{ fontFamily: 'var(--mono)' }}>{s.cuit ?? '—'}</span>
                </div>
                <div className="mobile-card-row">
                  <span>Contacto</span>
                  <span>{s.contactName ?? '—'}</span>
                </div>
                <div className="mobile-card-row">
                  <span>Teléfono</span>
                  <span>{s.phone ?? '—'}</span>
                </div>
                <div className="mobile-card-row">
                  <span>Email</span>
                  <span>{s.email ?? '—'}</span>
                </div>
                <div className="mobile-card-row">
                  <span>Deuda</span>
                  <span style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: s.currentBalance > 0 ? 'var(--warn)' : 'var(--text3)' }}>{fmtMoney(s.currentBalance)}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <button onClick={(e) => { e.stopPropagation(); openDetail(s); }} className="btn btn-ghost btn-xs" style={{ gap: 4 }}>
                    <Package size={12} /> Productos
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); setImporting(s); }} className="btn btn-ghost btn-xs" style={{ gap: 4 }}>
                    <FileSpreadsheet size={12} /> Precios con Excel
                  </button>
                  <a href={`/${tenant}/cuentas-corrientes`} onClick={(e) => e.stopPropagation()} className="btn btn-ghost btn-xs" style={{ gap: 4 }}>
                    <CreditCard size={12} /> Cta. cte.
                  </a>
                  <button onClick={(e) => { e.stopPropagation(); openEdit(s); }} className="btn btn-ghost btn-xs" style={{ gap: 4 }}>
                    <Edit2 size={12} /> Editar
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); setConfirmDelete(s); }} className="btn btn-ghost btn-xs" style={{ color: 'var(--danger)', gap: 4 }}>
                    <Trash2 size={12} /> Eliminar
                  </button>
                </div>
              </div>
            )}
          />
        )}
      </div>

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ fontWeight: 800, fontSize: 15 }}>{modal === 'create' ? 'Nuevo proveedor' : 'Editar proveedor'}</span>
              <button onClick={() => setModal(null)} className="btn btn-ghost btn-xs"><X size={14} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-row">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Nombre *</label>
                  <input value={form.name} onChange={f('name')} placeholder="Razón social" autoFocus />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">CUIT</label>
                  <input value={form.cuit} onChange={f('cuit')} placeholder="20-12345678-9" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Contacto</label>
                  <input value={form.contactName} onChange={f('contactName')} placeholder="Nombre del contacto" />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Teléfono</label>
                  <input value={form.phone} onChange={f('phone')} placeholder="+54 351 000-0000" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Email</label>
                  <input type="email" value={form.email} onChange={f('email')} placeholder="proveedor@empresa.com" />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Dirección</label>
                  <input value={form.address} onChange={f('address')} placeholder="Av. Colón 1234, Córdoba" />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Notas</label>
                <textarea value={form.notes} onChange={f('notes')} rows={2} placeholder="Notas internas" style={{ resize: 'vertical' }} />
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setModal(null)} className="btn btn-secondary btn-sm">Cancelar</button>
              <button onClick={save} disabled={saving || !form.name.trim()} className="btn btn-primary btn-sm">
                {saving ? <span className="spinner" style={{ width: 14, height: 14 }} /> : modal === 'create' ? 'Crear' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {detail && (
        <div className="modal-overlay" onClick={() => setDetail(null)}>
          <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ fontWeight: 800, fontSize: 15 }}>{detail.name} — Productos</span>
              <button onClick={() => setDetail(null)} className="btn btn-ghost btn-xs"><X size={14} /></button>
            </div>
            <div className="modal-body">
              <button onClick={() => { setImporting(detail); setDetail(null); }} className="btn btn-secondary btn-sm" style={{ gap: 6, marginBottom: 12 }}>
                <FileSpreadsheet size={14} /> Actualizar precios con Excel
              </button>
              <div style={{ padding: 10, background: 'var(--bg2)', borderRadius: 8, marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Aumentar (o bajar) precios en bloque</div>
                <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 8 }}>
                  Aplica el % sobre {linkedProducts.length} productos de este proveedor. Positivo = aumento (ej. 10), negativo = descuento (ej. -10).
                  Elegí si el % se aplica al costo de compra, al precio de venta, o a ambos — el mismo criterio se usa después para aplicar un % a un producto individual, más abajo.
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select value={bulkTarget} onChange={(e) => setBulkTarget(e.target.value as 'sale' | 'cost' | 'both')} style={{ width: 170 }}>
                    <option value="sale">Precio de venta</option>
                    <option value="cost">Costo de compra</option>
                    <option value="both">Costo y venta</option>
                  </select>
                  <input
                    type="number" step="any"
                    value={bulkPct}
                    onChange={(e) => setBulkPct(e.target.value)}
                    placeholder="Ej: 10"
                    style={{ width: 100 }}
                  />
                  <span style={{ fontSize: 12, color: 'var(--text3)' }}>%</span>
                  <button
                    onClick={applyBulk}
                    disabled={applyingBulk || bulkPct === '' || linkedProducts.length === 0}
                    className="btn btn-primary btn-xs"
                  >
                    {applyingBulk ? <span className="spinner" style={{ width: 12, height: 12 }} /> : 'Aplicar a todos'}
                  </button>
                </div>
              </div>

              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Productos vinculados ({linkedProducts.length})</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto', marginBottom: 14 }}>
                {linkedProducts.length === 0 && (
                  <div style={{ fontSize: 12, color: 'var(--text3)', padding: '10px 0' }}>Todavía no hay productos vinculados a este proveedor.</div>
                )}
                {linkedProducts.map((p) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 8, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text3)' }}>
                        Costo: {fmtMoney(p.purchasePrice ?? 0)} · Venta: {fmtMoney(p.saleUnit === 'KG' ? (p.pricePerKg ?? 0) : p.price)}{p.saleUnit === 'KG' ? '/kg' : ''}
                      </div>
                    </div>
                    <input
                      type="number" step="any"
                      value={rowPct[p.id] ?? ''}
                      onChange={(e) => setRowPct((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      placeholder="%"
                      title="Aplicar % solo a este producto"
                      style={{ width: 64, fontSize: 12 }}
                    />
                    <button
                      onClick={() => applyRowPct(p)}
                      disabled={applyingRow === p.id || !rowPct[p.id]}
                      className="btn btn-secondary btn-xs"
                      title="Aplicar % a este producto"
                    >
                      {applyingRow === p.id ? <span className="spinner" style={{ width: 12, height: 12 }} /> : 'Aplicar'}
                    </button>
                    <button onClick={() => unlinkProduct(p)} disabled={linking === p.id} className="btn btn-ghost btn-xs" title="Quitar del proveedor"><X size={12} /></button>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>Vincular productos</span>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text2)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={onlyUnassigned} onChange={(e) => setOnlyUnassigned(e.target.checked)} />
                  Solo productos sin proveedor
                </label>
              </div>
              <div style={{ position: 'relative', marginBottom: 8 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text3)' }} />
                <input
                  value={detailSearch}
                  onChange={(e) => setDetailSearch(e.target.value)}
                  placeholder="Filtrar por nombre o SKU..."
                  style={{ paddingLeft: 30 }}
                />
              </div>
              {searchResults.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text3)', padding: '10px 0' }}>
                  {onlyUnassigned ? 'No hay productos sin proveedor que coincidan.' : 'No hay productos que coincidan.'}
                </div>
              ) : (
                <>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text2)', marginBottom: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={searchResults.every((p) => linkSelected[p.id])}
                      onChange={(e) => {
                        const next = { ...linkSelected };
                        searchResults.forEach((p) => { next[p.id] = e.target.checked; });
                        setLinkSelected(next);
                      }}
                    />
                    Seleccionar todos ({searchResults.length})
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 260, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: 4 }}>
                    {searchResults.map((p) => (
                      <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={!!linkSelected[p.id]}
                          onChange={(e) => setLinkSelected((prev) => ({ ...prev, [p.id]: e.target.checked }))}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                          {(p.sku || p.supplier) && (
                            <div style={{ fontSize: 11, color: 'var(--text3)' }}>
                              {p.sku && <span style={{ fontFamily: 'var(--mono)' }}>{p.sku}</span>}
                              {p.supplier && `${p.sku ? ' · ' : ''}Actualmente: ${p.supplier.name}`}
                            </div>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                    {replacingCount > 0 && (
                      <span style={{ fontSize: 11, color: 'var(--text3)' }}>
                        {replacingCount} ya tienen otro proveedor: se reemplaza (cada producto tiene un solo proveedor).
                      </span>
                    )}
                    <button
                      onClick={linkSelectedProducts}
                      disabled={linkingMany || linkSelectedIds.length === 0}
                      className="btn btn-primary btn-sm"
                    >
                      {linkingMany ? <span className="spinner" style={{ width: 12, height: 12 }} /> : `Vincular seleccionados (${linkSelectedIds.length})`}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {importing && (
        <SupplierPriceImportModal
          supplier={importing}
          onClose={() => setImporting(null)}
          onApplied={() => { setImporting(null); load(); }}
        />
      )}

      {confirmDelete && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: 340 }}>
            <div className="modal-header">
              <span style={{ fontWeight: 700 }}>Eliminar proveedor</span>
              <button onClick={() => setConfirmDelete(null)} className="btn btn-ghost btn-xs"><X size={14} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 14, color: 'var(--text2)' }}>¿Eliminar <strong style={{ color: 'var(--text)' }}>{confirmDelete.name}</strong>?</p>
            </div>
            <div className="modal-footer">
              <button onClick={() => setConfirmDelete(null)} className="btn btn-secondary btn-sm">Cancelar</button>
              <button onClick={() => del(confirmDelete)} className="btn btn-danger btn-sm">Eliminar</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
