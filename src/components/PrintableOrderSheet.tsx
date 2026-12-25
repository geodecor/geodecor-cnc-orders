import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Maximize2,
  Minimize2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  MATERIAL_OPTIONS,
  OrderDraft,
  StickerInstance,
} from '../types/cnc';
import { useCustomStickers } from '../lib/customStickerStore';
import { isVerticalStickerDef, STICKER_MAP, StickerSvg } from './StickerSvgs';

interface PrintableOrderSheetProps {
  draft: OrderDraft;
  onChange?: (next: OrderDraft) => void;
  orderNumber?: string;
  dateLabel?: string;
  readOnly?: boolean;
}

interface FigureStyle {
  color: string;
  bg: string;
  border: string;
  dash?: string;
}

const FIGURE_STYLES: FigureStyle[] = [
  { color: '#1D4ED8', bg: '#EFF6FF', border: '#1D4ED8' },
  { color: '#B45309', bg: '#FFFBEB', border: '#B45309', dash: '6 3' },
  { color: '#15803D', bg: '#F0FDF4', border: '#15803D', dash: '2 3' },
  { color: '#B91C1C', bg: '#FEF2F2', border: '#B91C1C', dash: '9 3 2 3' },
  { color: '#6D28D9', bg: '#F5F3FF', border: '#6D28D9', dash: '5 2' },
  { color: '#0F766E', bg: '#F0FDFA', border: '#0F766E', dash: '10 3' },
  { color: '#BE185D', bg: '#FDF2F8', border: '#BE185D', dash: '3 3' },
  { color: '#334155', bg: '#F1F5F9', border: '#334155', dash: '7 2 2 2' },
];

function getFigureStyle(num: number): FigureStyle {
  return FIGURE_STYLES[(num - 1) % FIGURE_STYLES.length];
}

// Encodes sticker link cleanly inside existing string[] dimensionNotes (e.g. "[1] 1200×600 — 4 ც.")
function parseDimensionNote(raw: string): { refNum: number | null; text: string } {
  const match = raw.match(/^\[(\d{1,2})\]\s*(.*)$/);
  if (!match) return { refNum: null, text: raw };
  const num = Number(match[1]);
  if (!Number.isInteger(num) || num < 1 || num > FIELD_LIMITS.maxStickers) {
    return { refNum: null, text: raw };
  }
  return { refNum: num, text: match[2] };
}

function formatDimensionNote(refNum: number | null, text: string): string {
  const clean = text.trim();
  if (!refNum) return clean.slice(0, FIELD_LIMITS.dimensionNoteMax);
  return `[${refNum}] ${clean}`.slice(0, FIELD_LIMITS.dimensionNoteMax);
}

function formatDisplayDate(isoDate?: string): string {
  if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const [y, m, d] = isoDate.split('-');
    return `${d}/${m}/${y}`;
  }
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${now.getFullYear()}`;
}

export const PrintableOrderSheet: React.FC<PrintableOrderSheetProps> = ({
  draft,
  onChange,
  orderNumber,
  dateLabel,
  readOnly = false,
}) => {
  const { getStickerDefinition } = useCustomStickers();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const lenInputRef = useRef<HTMLInputElement | null>(null);
  const widInputRef = useRef<HTMLInputElement | null>(null);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  const [fitScale, setFitScale] = useState(1);
  const [dimLen, setDimLen] = useState('');
  const [dimWid, setDimWid] = useState('');
  const [dimQty, setDimQty] = useState('');
  const [selectedRefForNew, setSelectedRefForNew] = useState<number | null>(null);
  const [hoveredRef, setHoveredRef] = useState<number | null>(null);

  // Reset selected ref if that sticker no longer exists
  useEffect(() => {
    if (selectedRefForNew !== null && selectedRefForNew > draft.profileStickers.length) {
      setSelectedRefForNew(draft.profileStickers.length > 0 ? 1 : null);
    }
  }, [draft.profileStickers.length, selectedRefForNew]);

  // Measure unscaled natural height & auto-fit onto 1 exact A4 Landscape sheet
  const recalculateLayout = useCallback(() => {
    const sheetEl = sheetRef.current;
    const contentEl = contentRef.current;
    if (!sheetEl || !contentEl) return;

    const availableH = sheetEl.clientHeight;
    if (availableH <= 0) return;

    const prevTransform = contentEl.style.transform;
    const prevWidth = contentEl.style.width;
    const prevHeight = contentEl.style.height;
    contentEl.style.transform = 'none';
    contentEl.style.width = '100%';
    contentEl.style.height = 'auto';

    const naturalH = contentEl.scrollHeight;

    contentEl.style.transform = prevTransform;
    contentEl.style.width = prevWidth;
    contentEl.style.height = prevHeight;

    if (naturalH > availableH + 1) {
      setFitScale(Math.max(0.5, Number((availableH / naturalH).toFixed(3))));
    } else {
      setFitScale(1);
    }
  }, []);

  useLayoutEffect(() => {
    recalculateLayout();
    const raf = requestAnimationFrame(recalculateLayout);
    return () => cancelAnimationFrame(raf);
  }, [
    draft.dimensionNotes,
    draft.profileStickers,
    draft.parts,
    draft.customerName,
    draft.customerPhone,
    draft.cncNote,
    draft.material,
    recalculateLayout,
  ]);

  useEffect(() => {
    const sheetEl = sheetRef.current;
    if (!sheetEl) return;
    const observer = new ResizeObserver(() => recalculateLayout());
    observer.observe(sheetEl);
    window.addEventListener('beforeprint', recalculateLayout);
    window.addEventListener('resize', recalculateLayout);
    return () => {
      observer.disconnect();
      window.removeEventListener('beforeprint', recalculateLayout);
      window.removeEventListener('resize', recalculateLayout);
    };
  }, [recalculateLayout]);

  const update = <K extends keyof OrderDraft>(key: K, value: OrderDraft[K]) => {
    if (readOnly || !onChange) return;
    onChange({ ...draft, [key]: value });
  };

  const sanitizeDecimal = (val: string) => val.replace(/[^0-9.,]/g, '').slice(0, 10);
  const sanitizeQty = (val: string) => val.replace(/[^0-9]/g, '').slice(0, 5);

  const addDimensionNote = () => {
    if (readOnly || !onChange) return;
    const cleanLen = dimLen.trim().replace(',', '.');
    const cleanWid = dimWid.trim().replace(',', '.');
    if (!cleanLen || draft.dimensionNotes.length >= FIELD_LIMITS.maxDimensionNotes) return;

    const parsedQty = Math.floor(Number(dimQty.trim()));
    const qty = Number.isFinite(parsedQty) && parsedQty >= 1 ? Math.min(parsedQty, 9999) : 1;

    const lineBody = cleanWid
      ? `${cleanLen} × ${cleanWid} = ${qty} ც.`
      : `${cleanLen} = ${qty} ც.`;

    const formatted = formatDimensionNote(selectedRefForNew, lineBody);
    update('dimensionNotes', [...draft.dimensionNotes, formatted]);
    setDimLen('');
    setDimWid('');
    setDimQty('');
    lenInputRef.current?.focus();
  };

  const cycleNoteRef = (noteIndex: number) => {
    if (readOnly || !onChange || draft.profileStickers.length === 0) return;
    const { refNum, text } = parseDimensionNote(draft.dimensionNotes[noteIndex]);
    const nextRef =
      refNum === null
        ? 1
        : refNum < draft.profileStickers.length
          ? refNum + 1
          : null;
    const nextNotes = [...draft.dimensionNotes];
    nextNotes[noteIndex] = formatDimensionNote(nextRef, text);
    update('dimensionNotes', nextNotes);
  };

  const removeDimensionNote = (idx: number) => {
    if (readOnly || !onChange) return;
    update(
      'dimensionNotes',
      draft.dimensionNotes.filter((_, i) => i !== idx),
    );
  };

  const updateSticker = (id: string, patch: Partial<StickerInstance>) => {
    if (readOnly || !onChange) return;
    update(
      'profileStickers',
      draft.profileStickers.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const updateStickerDim = (id: string, key: string, value: string) => {
    if (readOnly || !onChange) return;
    const target = draft.profileStickers.find((item) => item.id === id);
    if (!target) return;
    updateSticker(id, {
      dims: {
        ...target.dims,
        [key]: value.slice(0, 32),
      },
    });
  };

  const duplicateSticker = (item: StickerInstance) => {
    if (readOnly || !onChange || draft.profileStickers.length >= FIELD_LIMITS.maxStickers) return;
    const clone: StickerInstance = {
      ...item,
      id: `stk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      dims: { ...item.dims },
    };
    const idx = draft.profileStickers.findIndex((s) => s.id === item.id);
    const next = [...draft.profileStickers];
    next.splice(idx + 1, 0, clone);
    update('profileStickers', next);
  };

  const moveSticker = (index: number, direction: -1 | 1) => {
    if (readOnly || !onChange) return;
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= draft.profileStickers.length) return;
    const next = [...draft.profileStickers];
    const temp = next[index];
    next[index] = next[nextIdx];
    next[nextIdx] = temp;
    update('profileStickers', next);
  };

  const removeSticker = (id: string) => {
    if (readOnly || !onChange) return;
    update(
      'profileStickers',
      draft.profileStickers.filter((item) => item.id !== id),
    );
  };

  const displayDate = dateLabel || formatDisplayDate(draft.dueDate);

  const noteCount = draft.dimensionNotes.length;

  // Group dimension notes by linked sticker number so each sticker gets its own horizontal column
  const groupedDimensionNotes: {
    key: string;
    refNum: number | null;
    items: { origIndex: number; text: string; refNum: number | null }[];
  }[] = [];
  const groupMap = new Map<string, { origIndex: number; text: string; refNum: number | null }[]>();

  draft.dimensionNotes.forEach((raw, idx) => {
    const { refNum, text } = parseDimensionNote(raw);
    const k = refNum ? `fig_${refNum}` : 'general';
    const list = groupMap.get(k) || [];
    list.push({ origIndex: idx, text, refNum });
    groupMap.set(k, list);
  });

  Array.from(groupMap.keys())
    .sort((a, b) => {
      if (a === 'general') return 1;
      if (b === 'general') return -1;
      return Number(a.slice(4)) - Number(b.slice(4));
    })
    .forEach((key) => {
      const refNum = key === 'general' ? null : Number(key.slice(4));
      groupedDimensionNotes.push({
        key,
        refNum,
        items: groupMap.get(key) || [],
      });
    });

  const stickerCount = draft.profileStickers.length;
  const stickerGridCols =
    stickerCount >= 9
      ? 'grid-cols-2 sm:grid-cols-4'
      : stickerCount >= 5
        ? 'grid-cols-2 sm:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2';

  const profileHeightClass =
    stickerCount >= 9
      ? 'max-h-11'
      : stickerCount >= 5
        ? 'max-h-14'
        : stickerCount >= 3
          ? 'max-h-16'
          : 'max-h-24';

  const facadeHeightClass =
    stickerCount >= 9
      ? 'max-h-16'
      : stickerCount >= 5
        ? 'max-h-20'
        : stickerCount >= 3
          ? 'max-h-28'
          : 'max-h-36';

  const isCompactMode = stickerCount >= 7 || noteCount >= 9;

  return (
    <div className="space-y-2">
      {/* Subtle A4 Fit Status Bar (hidden on print) */}
      {!readOnly && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] px-1">
          <span className="font-mono tabular-nums">
            A4 ჰორიზონტალური (297 × 210 მმ) · ამობეჭდვისას ციფრები შავ-თეთრად იბეჭდება
          </span>
          <span
            className={
              fitScale < 0.99
                ? 'text-[#B45309] font-medium tabular-nums'
                : 'text-[#15803D] font-medium'
            }
          >
            {fitScale < 0.99
              ? `ავტო-მორგება: ${Math.round(fitScale * 100)}% — 1 ფურცელი`
              : 'ეტევა 1 A4 ფურცელზე'}
          </span>
        </div>
      )}

      {/* Fixed A4 Landscape Sheet Frame */}
      <div
        ref={sheetRef}
        className="print-sheet bg-white border-[1.5px] border-[#0F172A] w-full aspect-[297/210] overflow-hidden relative"
      >
        <div
          ref={contentRef}
          className="print-sheet-inner relative flex flex-col justify-between p-4 sm:p-5 origin-top-left"
          style={{
            width: `${100 / fitScale}%`,
            minHeight: `${100 / fitScale}%`,
            transform: fitScale < 0.999 ? `scale(${fitScale})` : undefined,
          }}
        >

          {/* TOP HEADER */}
          <div className="relative z-20 space-y-4">
            <div className="flex flex-row items-start justify-between gap-4">
              {/* Top-Left: • ზომები with Figure Number Badges */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-base font-medium text-[#0F172A]">
                  <span aria-hidden="true" className="text-lg leading-none">•</span>
                  <span>ზომები</span>
                  {noteCount > 0 && (
                    <span className="no-print text-[10px] font-mono tabular-nums text-[#64748B] ml-1">
                      ({noteCount}/{FIELD_LIMITS.maxDimensionNotes})
                    </span>
                  )}
                </div>

                {groupedDimensionNotes.length > 0 && (
                  <div className="mt-1.5 pl-2 flex flex-wrap items-start gap-x-3.5 gap-y-2">
                    {groupedDimensionNotes.map((group, gIdx) => {
                      const isGroupActive = group.refNum !== null && hoveredRef === group.refNum;
                      return (
                        <div
                          key={group.key}
                          onMouseEnter={() => group.refNum && setHoveredRef(group.refNum)}
                          onMouseLeave={() => setHoveredRef(null)}
                          className={`print-group-col flex flex-col gap-0.5 min-w-0 max-w-full shrink-0 rounded transition-colors ${
                            gIdx > 0 ? 'pl-2.5 border-l border-[#E2E8F0]' : ''
                          } ${isGroupActive ? 'bg-[#F8FAFC]' : ''}`}
                        >
                          {group.items.map(({ origIndex, text, refNum }) => {
                            const fStyle = refNum ? getFigureStyle(refNum) : null;
                            return (
                              <div
                                key={origIndex}
                                className={`group flex items-center gap-1.5 rounded px-0.5 py-0.5 text-[#0F172A] ${
                                  noteCount >= 10 ? 'text-[10px]' : 'text-[11px]'
                                }`}
                              >
                                {refNum && fStyle ? (
                                  <button
                                    type="button"
                                    disabled={readOnly}
                                    onClick={() => cycleNoteRef(origIndex)}
                                    title={
                                      readOnly
                                        ? `ფიგურა ${refNum}`
                                        : 'დააჭირეთ სხვა ფიგურაზე მისაბმელად'
                                    }
                                    style={{
                                      backgroundColor: fStyle.color,
                                      borderColor: fStyle.color,
                                    }}
                                    className="print-figure-badge inline-flex items-center justify-center w-4 h-4 rounded-sm text-[9px] font-mono font-bold text-white shrink-0 border"
                                  >
                                    {refNum}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={readOnly || draft.profileStickers.length === 0}
                                    onClick={() => cycleNoteRef(origIndex)}
                                    title={
                                      draft.profileStickers.length > 0 && !readOnly
                                        ? 'დააჭირეთ ფიგურაზე მისაბმელად'
                                        : ''
                                    }
                                    className="inline-flex items-center justify-center w-4 h-4 rounded-sm text-[10px] font-mono text-[#64748B] border border-dashed border-[#CBD5E1] shrink-0 disabled:border-transparent"
                                  >
                                    –
                                  </button>
                                )}

                                <span className="leading-tight font-mono tabular-nums whitespace-nowrap">
                                  {text}
                                </span>

                                {!readOnly && (
                                  <button
                                    type="button"
                                    onClick={() => removeDimensionNote(origIndex)}
                                    className="no-print opacity-0 group-hover:opacity-100 text-[#94A3B8] hover:text-[#B91C1C] transition-opacity shrink-0"
                                    title="წაშლა"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Add Dimension Line with Target Sticker Selector */}
                {!readOnly && draft.dimensionNotes.length < FIELD_LIMITS.maxDimensionNotes && (
                  <div className="no-print mt-2 pl-2 space-y-1.5 max-w-md">
                    {draft.profileStickers.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        <span className="text-[#64748B] mr-0.5">მიაბი ფიგურას:</span>
                        <button
                          type="button"
                          onClick={() => setSelectedRefForNew(null)}
                          className={`px-1.5 py-0.5 rounded font-medium border transition-colors ${
                            selectedRefForNew === null
                              ? 'bg-[#0F172A] text-white border-[#0F172A]'
                              : 'bg-white text-[#64748B] border-[#CBD5E1] hover:border-[#0F172A]'
                          }`}
                        >
                          ზოგადი
                        </button>
                        {draft.profileStickers.map((stk, i) => {
                          const num = i + 1;
                          const st = getFigureStyle(num);
                          const active = selectedRefForNew === num;
                          return (
                            <button
                              key={stk.id}
                              type="button"
                              onClick={() => setSelectedRefForNew(num)}
                              title={stk.label}
                              style={
                                active
                                  ? { backgroundColor: st.color, borderColor: st.color, color: '#FFFFFF' }
                                  : { color: st.color, borderColor: st.border, backgroundColor: '#FFFFFF' }
                              }
                              className="w-5 h-5 rounded-sm font-mono font-bold border text-[10px] transition-colors"
                            >
                              {num}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="flex items-center gap-0.5 bg-[#F8FAFC] border border-dashed border-[#CBD5E1] focus-within:border-[#1D4ED8] focus-within:bg-white rounded px-1.5 py-1 transition-colors">
                        <input
                          ref={lenInputRef}
                          type="text"
                          inputMode="decimal"
                          value={dimLen}
                          onChange={(e) => setDimLen(sanitizeDecimal(e.target.value))}
                          onKeyDown={(e) => {
                            if (
                              e.key === 'Enter' ||
                              e.key === 'x' ||
                              e.key === 'X' ||
                              e.key === 'ხ' ||
                              e.key === '×' ||
                              e.key === '*'
                            ) {
                              e.preventDefault();
                              widInputRef.current?.focus();
                            }
                          }}
                          placeholder="სიგრძე"
                          aria-label="სიგრძე"
                          className="w-[62px] sm:w-[68px] bg-transparent text-center font-mono tabular-nums text-[11px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                        />
                        <span
                          aria-hidden="true"
                          className="text-[11px] font-mono font-bold text-[#475569] select-none px-0.5"
                        >
                          ×
                        </span>
                        <input
                          ref={widInputRef}
                          type="text"
                          inputMode="decimal"
                          value={dimWid}
                          onChange={(e) => setDimWid(sanitizeDecimal(e.target.value))}
                          onKeyDown={(e) => {
                            if (e.key === '=' || e.key === ' ') {
                              e.preventDefault();
                              qtyInputRef.current?.focus();
                            } else if (e.key === 'Enter') {
                              e.preventDefault();
                              addDimensionNote();
                            } else if (e.key === 'Backspace' && !dimWid) {
                              lenInputRef.current?.focus();
                            }
                          }}
                          placeholder="სიგანე"
                          aria-label="სიგანე"
                          className="w-[62px] sm:w-[68px] bg-transparent text-center font-mono tabular-nums text-[11px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                        />
                        <span
                          aria-hidden="true"
                          className="text-[11px] font-mono font-bold text-[#475569] select-none px-0.5"
                        >
                          =
                        </span>
                        <input
                          ref={qtyInputRef}
                          type="text"
                          inputMode="numeric"
                          value={dimQty}
                          onChange={(e) => setDimQty(sanitizeQty(e.target.value))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addDimensionNote();
                            } else if (e.key === 'Backspace' && !dimQty) {
                              widInputRef.current?.focus();
                            }
                          }}
                          placeholder="1"
                          aria-label="რაოდენობა"
                          title="რაოდენობა (ცარიელზე ავტომატურად 1 ცალი)"
                          className="w-[38px] bg-transparent text-center font-mono tabular-nums text-[11px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
                        />
                        <span className="text-[10px] text-[#64748B] select-none shrink-0 pr-0.5">
                          ც.
                        </span>
                        <button
                          type="button"
                          onClick={addDimensionNote}
                          disabled={!dimLen.trim()}
                          className="ml-auto inline-flex items-center justify-center p-0.5 text-[#1D4ED8] hover:bg-[#EFF6FF] disabled:opacity-35 rounded transition-colors shrink-0"
                          title="ზომის დამატება"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[9.5px] text-[#94A3B8] pl-0.5">
                        {selectedRefForNew
                          ? `ფიგურა #${selectedRefForNew} · რაოდენობა ცარიელი = 1 ც.`
                          : 'რაოდენობა ცარიელი = 1 ც. · Enter-ით დამატება'}
                      </p>
                    </div>
                  </div>
                )}

                {draft.dimensionNotes.length === 0 && readOnly && (
                  <p className="pl-3 mt-1 text-[11px] text-[#64748B]">—</p>
                )}
              </div>

              {/* Top-Right: Compact Customer / Sheet / CNC Block */}
              <div className="w-[240px] sm:w-[265px] shrink-0 space-y-1 text-xs text-[#0F172A]">
                <div className="grid grid-cols-[88px_1fr] items-end gap-1.5">
                  <label className="text-right text-[11px] font-medium whitespace-nowrap pb-0.5">
                    სახელი გვარი
                  </label>
                  <div className="print-underline border-b border-[#0F172A]">
                    {readOnly ? (
                      <p className="text-[11px] font-medium pb-0.5 truncate">
                        {draft.customerName || '\u00A0'}
                      </p>
                    ) : (
                      <input
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.customerNameMax}
                        value={draft.customerName}
                        onChange={(e) => update('customerName', e.target.value)}
                        placeholder="სახელი გვარი"
                        className="w-full bg-transparent text-[11px] font-medium pb-0.5 focus:outline-none"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-[88px_1fr] items-end gap-1.5">
                  <label className="text-right text-[11px] font-medium whitespace-nowrap pb-0.5">
                    ტელეფონი
                  </label>
                  <div className="print-underline border-b border-[#0F172A]">
                    {readOnly ? (
                      <p className="text-[11px] font-mono tabular-nums pb-0.5 truncate">
                        {draft.customerPhone || '\u00A0'}
                      </p>
                    ) : (
                      <input
                        type="tel"
                        maxLength={FIELD_LIMITS.customerPhoneMax}
                        value={draft.customerPhone}
                        onChange={(e) => update('customerPhone', e.target.value)}
                        placeholder="5XX XX XX XX"
                        className="w-full bg-transparent text-[11px] font-mono tabular-nums pb-0.5 focus:outline-none"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-[88px_1fr] items-end gap-1.5">
                  <div className="flex items-end justify-end gap-1">
                    <div className="print-underline border-b border-[#0F172A] w-8">
                      {readOnly ? (
                        <p className="text-center font-mono tabular-nums text-[11px] font-semibold pb-0.5">
                          {draft.sheetCount}
                        </p>
                      ) : (
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={draft.sheetCount}
                          onChange={(e) =>
                            update('sheetCount', Math.max(1, Number(e.target.value) || 1))
                          }
                          className="w-full bg-transparent text-center font-mono tabular-nums text-[11px] font-semibold pb-0.5 focus:outline-none"
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-medium whitespace-nowrap pb-0.5">
                      ფილა
                    </span>
                  </div>
                  <div className="print-underline border-b border-[#0F172A] flex items-end gap-1">
                    {readOnly ? (
                      <p className="text-[11px] pb-0.5 truncate">
                        {draft.material} {draft.thicknessMm}მმ
                      </p>
                    ) : (
                      <>
                        <select
                          value={
                            MATERIAL_OPTIONS.slice(0, -1).includes(
                              draft.material as (typeof MATERIAL_OPTIONS)[number],
                            )
                              ? draft.material
                              : 'სხვა მასალა'
                          }
                          onChange={(e) => update('material', e.target.value)}
                          className="flex-1 min-w-0 bg-transparent text-[11px] pb-0.5 focus:outline-none"
                        >
                          {MATERIAL_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={draft.thicknessMm}
                          onChange={(e) =>
                            update('thicknessMm', Math.max(1, Number(e.target.value) || 1))
                          }
                          className="w-8 bg-transparent text-right font-mono tabular-nums text-[11px] pb-0.5 focus:outline-none"
                          title="სისქე (მმ)"
                        />
                        <span className="text-[10px] pb-0.5 shrink-0">მმ</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-[88px_1fr] items-end gap-1.5">
                  <label className="text-right text-[11px] font-medium whitespace-nowrap pb-0.5">
                    ფასი
                  </label>
                  <div className="print-underline border-b border-[#0F172A]">
                    {readOnly ? (
                      <p className="text-[11px] font-mono tabular-nums font-medium pb-0.5 truncate">
                        {draft.cncNote || '\u00A0'}
                      </p>
                    ) : (
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.cncNoteMax}
                        value={draft.cncNote}
                        onChange={(e) => update('cncNote', e.target.value)}
                        placeholder="მაგ: 450 ₾"
                        className="w-full bg-transparent text-[11px] font-mono tabular-nums pb-0.5 focus:outline-none"
                      />
                    )}
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums text-[11px] pt-0.5">
                  {displayDate}
                </div>
              </div>
            </div>

            {/* MIDDLE AREA: Placed Stickers with Bold Matching Number Badge */}
            <div className="pt-2">
              {draft.profileStickers.length === 0 ? (
                <div
                  className={`border border-dashed border-[#CBD5E1] rounded px-4 py-16 text-center text-xs text-[#64748B] ${
                    readOnly ? 'hidden' : 'no-print'
                  }`}
                >
                  მარჯვნივ ბიბლიოთეკიდან აირჩიეთ სასურველი ფორმები — თითოეულს ავტომატურად მიენიჭება ნომერი (1, 2, 3...), რომლითაც მარტივად მიაბამთ ზომებს.
                </div>
              ) : (
                <div className={`grid gap-2.5 ${stickerGridCols}`}>
                  {draft.profileStickers.map((item, idx) => {
                    const num = idx + 1;
                    const fStyle = getFigureStyle(num);
                    const def = STICKER_MAP[item.stickerId] || getStickerDefinition(item.stickerId);
                    const isFacade = isVerticalStickerDef(def);
                    const colSpanClass =
                      item.span === 'full' && stickerCount < 5 ? 'sm:col-span-2' : '';
                    const isHighlighted = hoveredRef === num;

                    return (
                      <div
                        key={item.id}
                        onMouseEnter={() => setHoveredRef(num)}
                        onMouseLeave={() => setHoveredRef(null)}
                        style={{
                          borderColor: isHighlighted ? fStyle.color : undefined,
                          backgroundColor: isHighlighted ? fStyle.bg : '#FFFFFF',
                        }}
                        className={`print-sticker-card border transition-colors flex flex-col ${
                          isHighlighted ? 'border-[1.5px]' : 'border-[#CBD5E1] print:border-[#0F172A]/60'
                        } ${isCompactMode ? 'p-1.5 gap-1' : 'p-2.5 gap-1.5'} ${colSpanClass}`}
                      >
                        {/* Title Bar with Unmistakable Figure Number Badge */}
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <span
                              style={{ backgroundColor: fStyle.color, borderColor: fStyle.color }}
                              className="print-figure-badge inline-flex items-center justify-center w-5 h-5 rounded-sm text-[10px] font-mono font-bold text-white border shrink-0"
                            >
                              {num}
                            </span>
                            {readOnly ? (
                              <span className="text-[10.5px] font-semibold text-[#0F172A] truncate">
                                {item.label}
                              </span>
                            ) : (
                              <input
                                type="text"
                                value={item.label}
                                maxLength={FIELD_LIMITS.stickerLabelMax}
                                onChange={(e) => updateSticker(item.id, { label: e.target.value })}
                                className="text-[10.5px] font-semibold text-[#0F172A] bg-transparent border-b border-transparent hover:border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none flex-1 min-w-0"
                              />
                            )}
                          </div>

                          {!readOnly && (
                            <div className="no-print flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => moveSticker(idx, -1)}
                                disabled={idx === 0}
                                title="ზემოთ"
                                className="p-0.5 text-[#64748B] hover:text-[#0F172A] disabled:opacity-25"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveSticker(idx, 1)}
                                disabled={idx === draft.profileStickers.length - 1}
                                title="ქვემოთ"
                                className="p-0.5 text-[#64748B] hover:text-[#0F172A] disabled:opacity-25"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              {stickerCount < 5 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSticker(item.id, {
                                      span: item.span === 'full' ? 'half' : 'full',
                                    })
                                  }
                                  title="ზომა"
                                  className="p-0.5 text-[#64748B] hover:text-[#1D4ED8]"
                                >
                                  {item.span === 'full' ? (
                                    <Minimize2 className="w-3 h-3" />
                                  ) : (
                                    <Maximize2 className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => duplicateSticker(item)}
                                title="დუბლირება"
                                className="p-0.5 text-[#64748B] hover:text-[#1D4ED8]"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeSticker(item.id)}
                                title="წაშლა"
                                className="p-0.5 text-[#64748B] hover:text-[#B91C1C]"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Vector + Dimensions */}
                        <div className={`flex gap-2 items-center ${isFacade ? 'flex-row' : 'flex-col'}`}>
                          <div className={isFacade ? 'w-14 sm:w-16 shrink-0 flex items-center justify-center' : 'w-full'}>
                            <StickerSvg
                              stickerId={item.stickerId}
                              dims={item.dims}
                              className={isFacade ? `w-full ${facadeHeightClass}` : `w-full ${profileHeightClass}`}
                            />
                          </div>

                          <div className="w-full flex flex-wrap gap-x-2 gap-y-0.5">
                            {(def?.fields || []).map((field) => (
                              <div key={field.key} className="flex items-center gap-0.5 text-[10px]">
                                <span className="text-[#475569] whitespace-nowrap">{field.label}:</span>
                                {readOnly ? (
                                  <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                                    {item.dims[field.key] || '—'}
                                    {item.dims[field.key] && field.unit ? field.unit : ''}
                                  </span>
                                ) : (
                                  <div className="print-underline flex items-center border-b border-[#94A3B8]">
                                    <input
                                      type="text"
                                      value={item.dims[field.key] || ''}
                                      onChange={(e) =>
                                        updateStickerDim(item.id, field.key, e.target.value)
                                      }
                                      placeholder={field.placeholder}
                                      className="w-11 bg-transparent font-mono tabular-nums text-[10px] text-[#0F172A] px-0.5 focus:outline-none"
                                    />
                                    {field.unit && (
                                      <span className="text-[9px] text-[#64748B]">{field.unit}</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Optional compact note */}
                        {(!readOnly || item.note) &&
                          (readOnly ? (
                            <p className="text-[9.5px] text-[#475569] leading-tight">
                              {item.note}
                            </p>
                          ) : (
                            <input
                              type="text"
                              value={item.note}
                              maxLength={FIELD_LIMITS.stickerNoteMax}
                              onChange={(e) => updateSticker(item.id, { note: e.target.value })}
                              placeholder="შენიშვნა..."
                              className="w-full text-[9.5px] text-[#475569] bg-transparent border-t border-[#F1F5F9] pt-0.5 focus:outline-none focus:text-[#0F172A]"
                            />
                          ))}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Compact parts summary */}
              {draft.parts.length > 0 && (
                <div className="mt-2 pt-1.5 border-t border-[#E2E8F0] text-[10px] text-[#0F172A] leading-tight">
                  <span className="font-semibold mr-1.5">დეტალები:</span>
                  {draft.parts.map((p, i) => (
                    <span key={p.id} className="font-mono tabular-nums mr-2.5">
                      {i + 1}) {p.label}: {p.widthMm}×{p.heightMm} ({p.qty}ც)
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* BOTTOM ROW: Signature Line */}
          <div className="relative z-20 pt-3 flex items-end justify-between gap-4 text-[11px] text-[#0F172A]">
            <div className="text-[10px] text-[#64748B] font-mono tabular-nums">
              {orderNumber || draft.editingOrderNumber || 'GeoDecor CNC'} · {draft.sheetWidthMm}×{draft.sheetHeightMm} მმ · {draft.sheetCount} ფილა
            </div>
            <div className="flex items-end gap-2">
              <span className="font-medium whitespace-nowrap">ხელმოწერა:</span>
              <span className="inline-block w-44 border-b border-[#0F172A]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
