'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_SHEET,
  PAPER_SIZES,
  sheetGrid,
  type LabelDesign,
  type LabelPaper,
  type LabelSheet,
} from '@/lib/labelDesign';

// Configuracion de la hoja donde se imprimen las etiquetas (papel, margenes,
// separacion, columnas/filas, etiquetas a saltear) + un dibujo de la hoja
// con la grilla resultante. Pensado para hojas precortadas (ej. A4
// autoadhesivas) que traen las etiquetas en posiciones fijas: se copian las
// medidas que dice el paquete y el PDF cae justo en cada etiqueta.

const PAPER_LABELS: Record<LabelPaper, string> = {
  A4: 'A4 (210 × 297 mm)',
  carta: 'Carta (216 × 279 mm)',
  oficio: 'Oficio (216 × 340 mm)',
  custom: 'Personalizado',
};

// Campo numerico que deja tipear libre (coma o punto, borrar, decimales) y
// recien aplica el valor cuando es valido; al salir vuelve al valor real.
export function NumberField({
  value, onChange, min, max, step = 0.1, integer = false, width = 70, ariaLabel, placeholder,
}: {
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  step?: number;
  integer?: boolean;
  width?: number;
  ariaLabel?: string;
  placeholder?: string;
}) {
  const shown = (n: number) => (placeholder && n === 0 ? '' : String(n).replace('.', ','));
  const [draft, setDraft] = useState(shown(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setDraft(shown(value)); }, [value, focused]); // eslint-disable-line react-hooks/exhaustive-deps

  const parse = (s: string) => {
    if (s.trim() === '') return placeholder ? 0 : NaN;
    const n = Number(s.replace(',', '.'));
    if (!Number.isFinite(n)) return NaN;
    return integer ? Math.floor(n) : Math.round(n * 10) / 10;
  };

  return (
    <input
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      value={draft}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = parse(e.target.value);
        if (Number.isFinite(n) && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => {
        setFocused(false);
        const n = parse(draft);
        if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        else setDraft(shown(value));
      }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const next = Math.min(max, Math.max(min, Math.round((value + (e.key === 'ArrowUp' ? step : -step)) * 10) / 10));
        onChange(next);
        setDraft(shown(next));
      }}
      style={{ width, textAlign: 'center' }}
    />
  );
}

export default function SheetSettings({
  sheet, onChange, design, sizeName,
}: {
  sheet: LabelSheet;
  onChange: (s: LabelSheet) => void;
  design: LabelDesign; // tamano que se dibuja en la hoja de ejemplo
  sizeName: string;
}) {
  const set = (patch: Partial<LabelSheet>) => onChange({ ...sheet, ...patch });
  const grid = sheetGrid(sheet, design.widthMm, design.heightMm);

  const setPaper = (paper: LabelPaper) => {
    if (paper === 'custom') set({ paper });
    else set({ paper, pageWidthMm: PAPER_SIZES[paper].widthMm, pageHeightMm: PAPER_SIZES[paper].heightMm });
  };

  const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text2)', flexWrap: 'wrap' };
  const lbl: React.CSSProperties = { minWidth: 150 };

  // Dibujo de la hoja (escala para que entre en ~220px de ancho).
  const scale = 220 / sheet.pageWidthMm;
  const cells: { x: number; y: number; skipped: boolean }[] = [];
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const i = r * grid.cols + c;
      cells.push({
        x: sheet.marginLeftMm + c * (design.widthMm + sheet.gapXMm),
        y: sheet.marginTopMm + r * (design.heightMm + sheet.gapYMm),
        skipped: i < sheet.skip,
      });
    }
  }

  return (
    <div className="lbl-sheet" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 16, alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        <label style={row}>
          <span style={lbl}>Papel</span>
          <select value={sheet.paper} onChange={(e) => setPaper(e.target.value as LabelPaper)}>
            {(Object.keys(PAPER_LABELS) as LabelPaper[]).map((p) => <option key={p} value={p}>{PAPER_LABELS[p]}</option>)}
          </select>
        </label>
        {sheet.paper === 'custom' && (
          <div style={row}>
            <span style={lbl}>Medida del papel</span>
            <NumberField value={sheet.pageWidthMm} min={50} max={500} onChange={(n) => set({ pageWidthMm: n })} ariaLabel="Ancho del papel en mm" />
            ×
            <NumberField value={sheet.pageHeightMm} min={50} max={500} onChange={(n) => set({ pageHeightMm: n })} ariaLabel="Alto del papel en mm" />
            mm
          </div>
        )}
        <div style={row}>
          <span style={lbl}>Margen superior</span>
          <NumberField value={sheet.marginTopMm} min={0} max={100} onChange={(n) => set({ marginTopMm: n })} ariaLabel="Margen superior en mm" /> mm
        </div>
        <div style={row}>
          <span style={lbl}>Margen izquierdo</span>
          <NumberField value={sheet.marginLeftMm} min={0} max={100} onChange={(n) => set({ marginLeftMm: n })} ariaLabel="Margen izquierdo en mm" /> mm
        </div>
        <div style={row}>
          <span style={lbl}>Separación entre columnas</span>
          <NumberField value={sheet.gapXMm} min={0} max={50} onChange={(n) => set({ gapXMm: n })} ariaLabel="Separación horizontal en mm" /> mm
        </div>
        <div style={row}>
          <span style={lbl}>Separación entre filas</span>
          <NumberField value={sheet.gapYMm} min={0} max={50} onChange={(n) => set({ gapYMm: n })} ariaLabel="Separación vertical en mm" /> mm
        </div>
        <div style={row}>
          <span style={lbl}>Columnas por hoja</span>
          <NumberField value={sheet.columns} min={0} max={30} step={1} integer placeholder="Auto" onChange={(n) => set({ columns: n })} ariaLabel="Columnas por hoja (vacío = automático)" />
          <span style={{ fontSize: 11, color: 'var(--text3)' }}>vacío = las que entren</span>
        </div>
        <div style={row}>
          <span style={lbl}>Filas por hoja</span>
          <NumberField value={sheet.rows} min={0} max={60} step={1} integer placeholder="Auto" onChange={(n) => set({ rows: n })} ariaLabel="Filas por hoja (vacío = automático)" />
          <span style={{ fontSize: 11, color: 'var(--text3)' }}>vacío = las que entren</span>
        </div>
        <div style={row}>
          <span style={lbl}>Saltear las primeras</span>
          <NumberField value={sheet.skip} min={0} max={500} step={1} integer onChange={(n) => set({ skip: n })} ariaLabel="Etiquetas a saltear" />
          <span>etiquetas</span>
          <span style={{ fontSize: 11, color: 'var(--text3)', flexBasis: '100%' }}>
            Para aprovechar una hoja ya usada: se dejan vacías esas posiciones (de izquierda a derecha, de arriba hacia abajo).
          </span>
        </div>
        <div>
          <button className="btn btn-ghost btn-xs" onClick={() => onChange(DEFAULT_SHEET)}>Volver a los valores de fábrica</button>
        </div>
        <p style={{ fontSize: 11, color: 'var(--text3)', margin: 0 }}>
          Tip: copiá las medidas que trae el paquete de etiquetas. El ancho y alto de cada etiqueta se cambian en el paso 2
          (si son precortadas, conviene sacar el &quot;Borde para cortar&quot;). Al imprimir, elegí &quot;Tamaño real&quot; / escala 100% (no &quot;Ajustar a la página&quot;).
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <svg
          width={sheet.pageWidthMm * scale}
          height={sheet.pageHeightMm * scale}
          viewBox={`0 0 ${sheet.pageWidthMm} ${sheet.pageHeightMm}`}
          style={{ background: '#fff', boxShadow: '0 1px 6px rgba(0,0,0,0.25)', borderRadius: 2 }}
          role="img"
          aria-label={`Hoja con ${grid.cols} columnas y ${grid.rows} filas`}
        >
          <defs>
            <clipPath id="lbl-sheet-clip"><rect x={0} y={0} width={sheet.pageWidthMm} height={sheet.pageHeightMm} /></clipPath>
          </defs>
          <g clipPath="url(#lbl-sheet-clip)">
            {cells.map((c, i) => (
              <rect
                key={i}
                x={c.x}
                y={c.y}
                width={design.widthMm}
                height={design.heightMm}
                rx={1}
                fill={c.skipped ? '#f3f4f6' : '#dbeafe'}
                stroke={c.skipped ? '#d1d5db' : '#3b82f6'}
                strokeWidth={0.5}
                strokeDasharray={c.skipped ? '2 1.5' : undefined}
              />
            ))}
          </g>
        </svg>
        <div style={{ fontSize: 12, color: 'var(--text2)', textAlign: 'center', maxWidth: 240 }}>
          <b>{grid.cols} × {grid.rows}</b> = {grid.perPage} por hoja
          <div style={{ fontSize: 11, color: 'var(--text3)' }}>con etiquetas {sizeName} ({design.widthMm}×{design.heightMm} mm)</div>
          {(grid.overflowX || grid.overflowY) && (
            <div style={{ fontSize: 11, color: 'var(--warn)', marginTop: 4 }}>
              Las etiquetas se salen del papel {grid.overflowX && grid.overflowY ? 'a lo ancho y a lo alto' : grid.overflowX ? 'a lo ancho' : 'a lo alto'}. Revisá las medidas, márgenes o columnas/filas.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
