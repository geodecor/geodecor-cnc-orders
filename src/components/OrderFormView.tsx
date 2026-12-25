import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileUp,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CncPart,
  FIELD_LIMITS,
  MACHINING_LABELS,
  MachiningType,
  OrderDraft,
  OrderPriority,
  PRIORITY_LABELS,
  SHEET_SIZE_PRESETS,
  StickerInstance,
} from '../types/cnc';
import { calculatePartsAreaSqm, calculateSheetsAreaSqm } from '../lib/cadExport';
import {
  buildDefinitionFromCustom,
  buildStarterDrawingForBuiltIn,
  CustomStickerRecord,
  useCustomStickers,
} from '../lib/customStickerStore';
import { DimensionStatsPanel } from './DimensionStatsPanel';
import { DrawingCanvas } from './DrawingCanvas';
import { PrintableOrderSheet } from './PrintableOrderSheet';
import { StickerPicker } from './StickerPicker';
import { STICKER_CATEGORIES, StickerCategory, StickerDefinition } from './StickerSvgs';

interface OrderFormViewProps {
  draft: OrderDraft;
  onChangeDraft: (next: OrderDraft) => void;
  onResetDraft: () => void;
  onSubmitOrder: (draft: OrderDraft) => Promise<boolean>;
  isSubmitting: boolean;
  draftSavedLabel: string;
}

export const OrderFormView: React.FC<OrderFormViewProps> = ({
  draft,
  onChangeDraft,
  onResetDraft,
  onSubmitOrder,
  isSubmitting,
  draftSavedLabel,
}) => {
  const {
    saveNewSticker,
    updateExistingSticker,
    deleteCustomOrOverride,
    overridesByBuiltInId,
    getVisualOverrideOrCustom,
  } = useCustomStickers();
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showExtras, setShowExtras] = useState(false);

  const [stickerName, setStickerName] = useState('');
  const [stickerCategory, setStickerCategory] = useState<StickerCategory>('facades');
  const [editingStickerTarget, setEditingStickerTarget] = useState<{
    id: string;
    isBuiltIn: boolean;
    name: string;
  } | null>(null);
  const [studioCanvasDims, setStudioCanvasDims] = useState<{
    widthMm: number;
    heightMm: number;
  } | null>(null);
  const [stickerFeedback, setStickerFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const stickerStudioRef = useRef<HTMLDivElement | null>(null);

  const update = <K extends keyof OrderDraft>(key: K, value: OrderDraft[K]) => {
    setValidationError(null);
    setSuccessMsg(null);
    onChangeDraft({ ...draft, [key]: value });
  };

  const partsAreaSqm = calculatePartsAreaSqm(draft.parts);
  const sheetsAreaSqm = calculateSheetsAreaSqm(
    draft.sheetWidthMm,
    draft.sheetHeightMm,
    draft.sheetCount,
  );

  const handleAddSticker = (def: StickerDefinition) => {
    if (draft.profileStickers.length >= FIELD_LIMITS.maxStickers) {
      setValidationError(`ერთ ფურცელზე მაქსიმუმ ${FIELD_LIMITS.maxStickers} ფორმა ემატება.`);
      return;
    }
    const defaultDims: Record<string, string> = {};
    def.fields.forEach((f) => {
      defaultDims[f.key] = '';
    });
    const nextItem: StickerInstance = {
      id: `stk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      stickerId: def.id,
      label: def.name,
      note: '',
      dims: defaultDims,
      span: 'half',
    };
    update('profileStickers', [...draft.profileStickers, nextItem]);
  };

  const handleStartEditSticker = (
    def: StickerDefinition,
    isBuiltIn: boolean,
    existingCustom?: CustomStickerRecord,
  ) => {
    setShowExtras(true);
    setEditingStickerTarget({ id: def.id, isBuiltIn, name: def.name });
    setStickerName(def.name);
    setStickerCategory(def.category);
    setStickerFeedback(null);

    const saved = existingCustom || getVisualOverrideOrCustom(def.id);
    if (saved) {
      setStudioCanvasDims({ widthMm: saved.widthMm, heightMm: saved.heightMm });
      update(
        'drawingElements',
        saved.elements.map((el) => ({
          ...el,
          points: el.points.map((p) => ({ ...p })),
        })),
      );
    } else {
      const starter = buildStarterDrawingForBuiltIn(def.id, def.category);
      setStudioCanvasDims({ widthMm: starter.widthMm, heightMm: starter.heightMm });
      update('drawingElements', starter.elements);
    }

    window.setTimeout(() => {
      stickerStudioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleCancelStickerEdit = () => {
    setEditingStickerTarget(null);
    setStickerName('');
    setStickerCategory('facades');
    setStudioCanvasDims(null);
    setStickerFeedback(null);
  };

  const activeCanvasWidth = studioCanvasDims?.widthMm ?? draft.sheetWidthMm;
  const activeCanvasHeight = studioCanvasDims?.heightMm ?? draft.sheetHeightMm;

  const handleSaveNewCustomSticker = (alsoAddToSheet = false) => {
    if (draft.drawingElements.length === 0) {
      setStickerFeedback({
        type: 'error',
        text: 'ჯერ ნახაზზე დაამატეთ მინიმუმ ერთი ხაზი ან ფიგურა.',
      });
      return;
    }
    const cleanName = stickerName.trim() || 'ახალი ფორმა';
    const created = saveNewSticker({
      name: cleanName,
      category: stickerCategory,
      elements: draft.drawingElements,
      widthMm: activeCanvasWidth,
      heightMm: activeCanvasHeight,
    });
    setStickerFeedback({
      type: 'success',
      text: `სტიკერი „${created.name}“ შენახულია ბიბლიოთეკაში (ჩემი).`,
    });
    if (alsoAddToSheet) {
      handleAddSticker(buildDefinitionFromCustom(created));
    }
  };

  const handleUpdateTargetSticker = (alsoAddToSheet = false) => {
    if (!editingStickerTarget) return;
    if (draft.drawingElements.length === 0) {
      setStickerFeedback({
        type: 'error',
        text: 'ვიზუალის განსაახლებლად ნახაზზე მინიმუმ ერთი ფიგურა უნდა იყოს.',
      });
      return;
    }
    const updated = updateExistingSticker({
      targetId: editingStickerTarget.id,
      isBuiltIn: editingStickerTarget.isBuiltIn,
      name: stickerName.trim() || editingStickerTarget.name,
      category: stickerCategory,
      elements: draft.drawingElements,
      widthMm: activeCanvasWidth,
      heightMm: activeCanvasHeight,
    });
    setEditingStickerTarget({
      ...editingStickerTarget,
      name: updated.name || editingStickerTarget.name,
    });
    setStickerFeedback({
      type: 'success',
      text: editingStickerTarget.isBuiltIn
        ? `სტიკერის „${editingStickerTarget.name}“ ვიზუალი განახლდა.`
        : `სტიკერი „${updated.name}“ განახლდა.`,
    });
    if (alsoAddToSheet) {
      const def = editingStickerTarget.isBuiltIn
        ? {
            id: editingStickerTarget.id,
            name: editingStickerTarget.name,
            category: stickerCategory,
            viewBox: `0 0 ${activeCanvasWidth} ${activeCanvasHeight}`,
            aspectClass:
              stickerCategory === 'doors' || stickerCategory === 'glass_facades'
                ? 'h-28'
                : 'h-16',
            fields:
              stickerCategory === 'doors' || stickerCategory === 'glass_facades'
                ? [
                    { key: 'size', label: 'ზომა', placeholder: '2000×800', unit: 'მმ' },
                    { key: 'frame', label: 'ჩარჩო', placeholder: '70', unit: 'მმ' },
                    { key: 'qty', label: 'ცალი', placeholder: '1' },
                  ]
                : [
                    { key: 'z0', label: 'Z0', placeholder: '6', unit: 'მმ' },
                    { key: 'width', label: 'სიგანე', placeholder: '40', unit: 'მმ' },
                    { key: 'count', label: 'რაოდ.', placeholder: '1', unit: 'ც.' },
                  ],
          }
        : buildDefinitionFromCustom(updated);
      handleAddSticker(def);
    }
  };

  const handleResetBuiltInSticker = () => {
    if (!editingStickerTarget?.isBuiltIn) return;
    deleteCustomOrOverride(editingStickerTarget.id);
    const starter = buildStarterDrawingForBuiltIn(editingStickerTarget.id, stickerCategory);
    setStudioCanvasDims({ widthMm: starter.widthMm, heightMm: starter.heightMm });
    update('drawingElements', starter.elements);
    setStickerFeedback({
      type: 'success',
      text: `„${editingStickerTarget.name}“ დაუბრუნდა საწყის ვიზუალს.`,
    });
  };

  const addPartRow = () => {
    if (draft.parts.length >= FIELD_LIMITS.maxParts) return;
    const nextPart: CncPart = {
      id: `pt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      label: `დეტალი ${draft.parts.length + 1}`,
      widthMm: 600,
      heightMm: 400,
      qty: 1,
      note: '',
    };
    update('parts', [...draft.parts, nextPart]);
  };

  const updatePart = (id: string, patch: Partial<CncPart>) => {
    update(
      'parts',
      draft.parts.map((part) => (part.id === id ? { ...part, ...patch } : part)),
    );
  };

  const removePart = (id: string) => {
    update(
      'parts',
      draft.parts.filter((part) => part.id !== id),
    );
  };

  const handleReferenceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    update('referenceFileName', file.name.slice(0, FIELD_LIMITS.referenceFileNameMax));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setSuccessMsg(null);

    if (draft.customerName.trim().length < FIELD_LIMITS.customerNameMin) {
      setValidationError('გთხოვთ, ფურცელზე შეიყვანოთ მომხმარებლის სახელი და გვარი.');
      return;
    }
    if (!draft.material.trim()) {
      setValidationError('გთხოვთ, მიუთითოთ მასალა.');
      return;
    }
    if (
      draft.thicknessMm < FIELD_LIMITS.minThickness ||
      draft.thicknessMm > FIELD_LIMITS.maxThickness
    ) {
      setValidationError('სისქე უნდა იყოს 1-დან 200 მმ-მდე.');
      return;
    }

    const ok = await onSubmitOrder(draft);
    if (ok) {
      setSuccessMsg(
        draft.editingOrderId
          ? `შეკვეთა ${draft.editingOrderNumber} წარმატებით განახლდა.`
          : 'შეკვეთა წარმატებით შეინახა.',
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Action Toolbar (Hidden when printing!) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            {draft.editingOrderNumber
              ? `შეკვეთის რედაქტირება · ${draft.editingOrderNumber}`
              : 'შეკვეთის ამოსაბეჭდი ფორმა (A4)'}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <span className="tabular-nums">{draft.profileStickers.length} ფორმა ფურცელზე</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {draft.sheetWidthMm} × {draft.sheetHeightMm} მმ
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{sheetsAreaSqm} მ²</span>
            {draftSavedLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{draftSavedLabel}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#0F172A] hover:bg-[#F1F5F9] rounded-md transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            ამობეჭდვა (A4)
          </button>
          <button
            type="button"
            onClick={onResetDraft}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#E2E8F0]/60 rounded-md transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            გასუფთავება
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {isSubmitting ? 'ინახება...' : 'შენახვა'}
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {validationError && (
        <div
          role="alert"
          className="no-print px-4 py-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
        >
          {validationError}
        </div>
      )}
      {successMsg && (
        <div className="no-print px-4 py-3 text-sm text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Main Split: Printable A4 Sheet (left/center) + Sticker Picker Library (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-4">
          <PrintableOrderSheet draft={draft} onChange={onChangeDraft} />

          {/* Live Dimension Statistics outside A4 (hidden on print!) */}
          <DimensionStatsPanel
            dimensionNotes={draft.dimensionNotes}
            parts={draft.parts}
            sheetWidthMm={draft.sheetWidthMm}
            sheetHeightMm={draft.sheetHeightMm}
            sheetCount={draft.sheetCount}
          />

          {/* Optional Collapsible Advanced Section (Hidden on print!) */}
          <div className="no-print bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowExtras((prev) => !prev)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] transition-colors"
            >
              <span>
                დამატებითი პარამეტრები, დეტალების ცხრილი და თავისუფალი ნახაზი
                {draft.parts.length > 0 || draft.drawingElements.length > 0
                  ? ` (${draft.parts.length} დეტალი · ${draft.drawingElements.length} ხაზი)`
                  : ''}
              </span>
              {showExtras ? (
                <ChevronUp className="w-4 h-4 text-[#64748B]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#64748B]" />
              )}
            </button>

            {showExtras && (
              <div className="p-5 border-t border-[#E2E8F0] space-y-6">
                {/* Extra metadata fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">ელ. ფოსტა</label>
                    <input
                      type="email"
                      value={draft.customerEmail}
                      onChange={(e) => update('customerEmail', e.target.value)}
                      placeholder="client@example.ge"
                      className="w-full px-3 py-2 border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">დამუშავება</label>
                    <select
                      value={draft.machiningType}
                      onChange={(e) => update('machiningType', e.target.value as MachiningType)}
                      className="w-full px-3 py-2 border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {(Object.keys(MACHINING_LABELS) as MachiningType[]).map((k) => (
                        <option key={k} value={k}>
                          {MACHINING_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">პრიორიტეტი</label>
                    <select
                      value={draft.priority}
                      onChange={(e) => update('priority', e.target.value as OrderPriority)}
                      className="w-full px-3 py-2 border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {(Object.keys(PRIORITY_LABELS) as OrderPriority[]).map((k) => (
                        <option key={k} value={k}>
                          {PRIORITY_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">სასურველი ვადა</label>
                    <input
                      type="date"
                      value={draft.dueDate}
                      onChange={(e) => update('dueDate', e.target.value)}
                      className="w-full px-3 py-2 border border-[#CBD5E1] rounded-md font-mono focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                {/* Sheet Dimensions */}
                <div className="flex flex-wrap items-end gap-3 text-xs">
                  <div>
                    <label className="block text-[#475569] font-medium mb-1">
                      ფილის ზომა (მმ)
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {SHEET_SIZE_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() =>
                            onChangeDraft({
                              ...draft,
                              sheetWidthMm: p.width,
                              sheetHeightMm: p.height,
                            })
                          }
                          className={`px-2 py-1.5 font-mono tabular-nums rounded border text-[11px] ${
                            draft.sheetWidthMm === p.width && draft.sheetHeightMm === p.height
                              ? 'bg-[#0F172A] text-white border-[#0F172A]'
                              : 'border-[#E2E8F0] text-[#475569]'
                          }`}
                        >
                          {p.width}×{p.height}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-dashed border-[#94A3B8] hover:border-[#1D4ED8] rounded-md cursor-pointer text-[#475569]">
                    <FileUp className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span className="truncate max-w-[180px]">
                      {draft.referenceFileName || 'DXF/SVG/PDF ფაილი'}
                    </span>
                    <input
                      type="file"
                      accept=".dxf,.svg,.pdf,.ai,.cdr,.dwg,.png,.jpg"
                      onChange={handleReferenceFile}
                      className="sr-only"
                    />
                  </label>
                </div>

                {/* Cut-List Parts */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      დეტალების ზომები ({partsAreaSqm} მ²)
                    </span>
                    <button
                      type="button"
                      onClick={addPartRow}
                      disabled={draft.parts.length >= FIELD_LIMITS.maxParts}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      დამატება
                    </button>
                  </div>
                  {draft.parts.length > 0 && (
                    <div className="border border-[#E2E8F0] rounded-md overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                            <th className="py-2 px-3">დასახელება</th>
                            <th className="py-2 px-2 w-20 text-right">სიგანე</th>
                            <th className="py-2 px-2 w-20 text-right">სიგრძე</th>
                            <th className="py-2 px-2 w-16 text-right">რაოდ.</th>
                            <th className="py-2 px-2">შენიშვნა</th>
                            <th className="py-2 px-2 w-8" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9]">
                          {draft.parts.map((part) => (
                            <tr key={part.id}>
                              <td className="p-1.5">
                                <input
                                  type="text"
                                  value={part.label}
                                  onChange={(e) => updatePart(part.id, { label: e.target.value })}
                                  className="w-full px-2 py-1 rounded border border-transparent hover:border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="number"
                                  value={part.widthMm}
                                  onChange={(e) =>
                                    updatePart(part.id, {
                                      widthMm: Math.max(1, Number(e.target.value) || 1),
                                    })
                                  }
                                  className="w-full px-2 py-1 font-mono tabular-nums text-right rounded border border-transparent hover:border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="number"
                                  value={part.heightMm}
                                  onChange={(e) =>
                                    updatePart(part.id, {
                                      heightMm: Math.max(1, Number(e.target.value) || 1),
                                    })
                                  }
                                  className="w-full px-2 py-1 font-mono tabular-nums text-right rounded border border-transparent hover:border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="number"
                                  value={part.qty}
                                  onChange={(e) =>
                                    updatePart(part.id, {
                                      qty: Math.max(1, Number(e.target.value) || 1),
                                    })
                                  }
                                  className="w-full px-2 py-1 font-mono tabular-nums text-right rounded border border-transparent hover:border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="text"
                                  value={part.note}
                                  onChange={(e) => updatePart(part.id, { note: e.target.value })}
                                  className="w-full px-2 py-1 rounded border border-transparent hover:border-[#CBD5E1] focus:border-[#1D4ED8] focus:outline-none"
                                />
                              </td>
                              <td className="p-1.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => removePart(part.id)}
                                  className="p-1 text-[#94A3B8] hover:text-[#B91C1C]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Extra Description */}
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    დამატებითი აღწერა
                  </label>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS.descriptionMax}
                    value={draft.description}
                    onChange={(e) => update('description', e.target.value)}
                    placeholder="ტექნიკური შენიშვნები ოპერატორისთვის..."
                    className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                {/* Freehand CAD Canvas & Sticker Studio */}
                <div ref={stickerStudioRef} className="space-y-3">
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                        {editingStickerTarget ? (
                          <>
                            <Pencil className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                            <span>
                              სტიკერის რედაქტირება: {editingStickerTarget.name}
                            </span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                            <span>ახალი სტიკერის შექმნა / დახაზვა</span>
                          </>
                        )}
                      </div>

                      {editingStickerTarget && (
                        <button
                          type="button"
                          onClick={handleCancelStickerEdit}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#E2E8F0] rounded transition-colors whitespace-nowrap shrink-0"
                        >
                          <X className="w-3 h-3" />
                          გაუქმება
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                      <input
                        type="text"
                        maxLength={48}
                        value={stickerName}
                        onChange={(e) => {
                          setStickerName(e.target.value);
                          setStickerFeedback(null);
                        }}
                        placeholder="სტიკერის დასახელება (მაგ: ტალღოვანი კვეთა #2)"
                        className="sm:col-span-6 px-3 py-1.5 bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <select
                        value={stickerCategory}
                        onChange={(e) => setStickerCategory(e.target.value as StickerCategory)}
                        className="sm:col-span-3 px-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      >
                        {STICKER_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const dims =
                            stickerCategory === 'doors' || stickerCategory === 'glass_facades'
                              ? { widthMm: 1000, heightMm: 2000 }
                              : { widthMm: 1200, heightMm: 400 };
                          setStudioCanvasDims(dims);
                          setStickerFeedback(null);
                        }}
                        className="sm:col-span-3 px-2.5 py-1.5 bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-[#475569] rounded-md text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors"
                        title="დაფის პროპორციის მორგება არჩეულ კატეგორიაზე"
                      >
                        დაფა: {activeCanvasWidth}×{activeCanvasHeight}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {editingStickerTarget ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleUpdateTargetSticker(false)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <Save className="w-3.5 h-3.5" />
                            არსებულის განახლება
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveNewCustomSticker(false)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-[#0F172A] bg-white border border-[#CBD5E1] hover:border-[#0F172A] rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            შენახვა ახალ სტიკერად
                          </button>
                          {editingStickerTarget.isBuiltIn &&
                            overridesByBuiltInId[editingStickerTarget.id] && (
                              <button
                                type="button"
                                onClick={handleResetBuiltInSticker}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] hover:bg-[#FEF3C7] rounded-md transition-colors whitespace-nowrap shrink-0"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                საწყისი ვიზუალის დაბრუნება
                              </button>
                            )}
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSaveNewCustomSticker(false)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <Save className="w-3.5 h-3.5" />
                            შენახვა ახალ სტიკერად
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveNewCustomSticker(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-[#0F172A] bg-white border border-[#CBD5E1] hover:border-[#1D4ED8] rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            შენახვა და დამატება ფურცელზე
                          </button>
                        </>
                      )}
                    </div>

                    {stickerFeedback && (
                      <p
                        className={`text-[11px] font-medium ${
                          stickerFeedback.type === 'error'
                            ? 'text-[#B91C1C]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        {stickerFeedback.text}
                      </p>
                    )}
                  </div>

                  <p className="text-[11px] text-[#64748B]">
                    დახაზეთ ფორმა ქვემოთ (მართკუთხედი, წრე, ხაზი ან თავისუფალი კალამი) — შენახვის შემდეგ ის მაშინვე გამოჩნდება მარჯვენა ბიბლიოთეკაში. არსებული სტიკერის შესაცვლელად დააჭირეთ მასზე ფანქრის ღილაკს.
                  </p>

                  <DrawingCanvas
                    sheetWidthMm={activeCanvasWidth}
                    sheetHeightMm={activeCanvasHeight}
                    elements={draft.drawingElements}
                    onChange={(els) => {
                      setStickerFeedback(null);
                      update('drawingElements', els);
                    }}
                    title={
                      stickerName.trim() ||
                      draft.editingOrderNumber ||
                      draft.customerName ||
                      'GeoDecor-CNC'
                    }
                    compact
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Sticky Sticker Library Panel (Hidden when printing!) */}
        <div className="no-print xl:col-span-4 xl:sticky xl:top-20">
          <StickerPicker
            onAddSticker={handleAddSticker}
            onEditSticker={handleStartEditSticker}
            disabled={draft.profileStickers.length >= FIELD_LIMITS.maxStickers}
            count={draft.profileStickers.length}
            maxCount={FIELD_LIMITS.maxStickers}
          />
        </div>
      </div>
    </form>
  );
};
