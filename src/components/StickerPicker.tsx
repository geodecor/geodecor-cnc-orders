import React, { useMemo, useState } from 'react';
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  buildDefinitionFromCustom,
  CustomStickerRecord,
  useCustomStickers,
} from '../lib/customStickerStore';
import {
  isVerticalStickerDef,
  STICKER_CATEGORIES,
  STICKER_DEFINITIONS,
  StickerCategory,
  StickerDefinition,
  StickerSvg,
} from './StickerSvgs';

interface StickerPickerProps {
  onAddSticker: (def: StickerDefinition) => void;
  onEditSticker?: (
    def: StickerDefinition,
    isBuiltIn: boolean,
    existingCustom?: CustomStickerRecord,
  ) => void;
  disabled?: boolean;
  count: number;
  maxCount: number;
}

type PickerTab = 'all' | StickerCategory;

interface PickerEntry {
  def: StickerDefinition;
  effectiveCategory: StickerCategory;
  isBuiltIn: boolean;
  customRecord?: CustomStickerRecord;
  isOverridden: boolean;
}

export const StickerPicker: React.FC<StickerPickerProps> = ({
  onAddSticker,
  onEditSticker,
  disabled = false,
  count,
  maxCount,
}) => {
  const {
    customStickers,
    overridesByBuiltInId,
    categoryOverrides,
    setStickerCategory,
    deleteCustomOrOverride,
  } = useCustomStickers();
  const [activeCat, setActiveCat] = useState<PickerTab>('all');

  const allEntries = useMemo<PickerEntry[]>(() => {
    const customEntries: PickerEntry[] = customStickers.map((record) => {
      const def = buildDefinitionFromCustom(record);
      const effectiveCategory = categoryOverrides[record.id] || def.category;
      return {
        def: { ...def, category: effectiveCategory },
        effectiveCategory,
        isBuiltIn: false,
        customRecord: record,
        isOverridden: false,
      };
    });
    const builtInEntries: PickerEntry[] = STICKER_DEFINITIONS.map((def) => {
      const effectiveCategory = categoryOverrides[def.id] || def.category;
      return {
        def: { ...def, category: effectiveCategory },
        effectiveCategory,
        isBuiltIn: true,
        customRecord: overridesByBuiltInId[def.id],
        isOverridden: Boolean(overridesByBuiltInId[def.id]),
      };
    });
    return [...customEntries, ...builtInEntries];
  }, [customStickers, overridesByBuiltInId, categoryOverrides]);

  const counts = useMemo(() => {
    const map: Record<PickerTab, number> = {
      all: allEntries.length,
      facades: 0,
      fluted: 0,
      glass_facades: 0,
      doors: 0,
      handles: 0,
    };
    allEntries.forEach(({ effectiveCategory }) => {
      map[effectiveCategory] += 1;
    });
    return map;
  }, [allEntries]);

  const tabs: { id: PickerTab; label: string }[] = [
    { id: 'all', label: `ყველა (${counts.all})` },
    ...STICKER_CATEGORIES.map((cat) => ({
      id: cat.id,
      label: `${cat.label} (${counts[cat.id]})`,
    })),
  ];

  const visibleEntries = useMemo(() => {
    if (activeCat === 'all') return allEntries;
    return allEntries.filter((e) => e.effectiveCategory === activeCat);
  }, [activeCat, allEntries]);

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-[#E2E8F0] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#0F172A]">სტიკერების ბიბლიოთეკა</h2>
          <span className="font-mono tabular-nums text-[11px] text-[#64748B]">
            {count}/{maxCount} ფორმა
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveCat(tab.id)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                activeCat === tab.id
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#64748B] leading-relaxed">
          ამ კატეგორიაში ჯერ სტიკერი არ არის. სხვა სტიკერზე აირჩიეთ ეს კატეგორია ან დახაზეთ ახალი ფორმა ქვედა განყოფილებაში.
        </div>
      ) : (
        <div className="p-3 grid grid-cols-2 gap-2 max-h-[560px] overflow-y-auto">
          {visibleEntries.map(({ def, effectiveCategory, isBuiltIn, customRecord, isOverridden }) => {
            const isVertical = isVerticalStickerDef(def);
            return (
              <div
                key={def.id}
                className={`group relative bg-[#FBFDFE] hover:bg-white border rounded-md transition-colors flex flex-col ${
                  isOverridden || !isBuiltIn
                    ? 'border-[#BFDBFE] hover:border-[#1D4ED8]'
                    : 'border-[#E2E8F0] hover:border-[#1D4ED8]'
                }`}
              >
                {/* Hover action buttons (sibling to main add button, never nested) */}
                {(onEditSticker || isOverridden || !isBuiltIn) && (
                  <div className="absolute top-1 right-1 z-10 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity bg-white/95 border border-[#E2E8F0] rounded p-0.5">
                    {onEditSticker && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditSticker(def, isBuiltIn, customRecord);
                        }}
                        title="ვიზუალის რედაქტირება"
                        className="p-1 text-[#475569] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] rounded transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                    {isBuiltIn && isOverridden && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteCustomOrOverride(def.id);
                        }}
                        title="საწყისი ვიზუალის დაბრუნება"
                        className="p-1 text-[#475569] hover:text-[#B45309] hover:bg-[#FFFBEB] rounded transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                    {!isBuiltIn && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteCustomOrOverride(def.id);
                        }}
                        title="სტიკერის წაშლა"
                        className="p-1 text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onAddSticker(def)}
                  className="text-left p-2 pb-1.5 disabled:opacity-40 flex flex-col gap-1.5 w-full"
                >
                  <div
                    className={`w-full flex items-center justify-center ${
                      isVertical ? 'h-20' : 'h-12'
                    }`}
                  >
                    <StickerSvg
                      stickerId={def.id}
                      className={isVertical ? 'h-full w-auto' : 'w-full h-full'}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#F1F5F9]">
                    <span className="text-[10px] leading-tight text-[#475569] group-hover:text-[#0F172A] font-medium truncate">
                      {def.name}
                    </span>
                    <Plus className="w-3 h-3 text-[#94A3B8] group-hover:text-[#1D4ED8] shrink-0" />
                  </div>
                </button>

                {/* Per-sticker Category Assignment Selector (sibling outside button) */}
                <div className="px-2 pb-1.5">
                  <select
                    value={effectiveCategory}
                    onChange={(e) =>
                      setStickerCategory(def.id, e.target.value as StickerCategory)
                    }
                    title="კატეგორიის შეცვლა"
                    aria-label={`${def.name} კატეგორია`}
                    className="w-full text-[9.5px] text-[#64748B] hover:text-[#0F172A] bg-transparent border border-transparent hover:border-[#E2E8F0] focus:border-[#1D4ED8] focus:bg-white rounded px-1 py-0.5 focus:outline-none transition-colors"
                  >
                    {STICKER_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
