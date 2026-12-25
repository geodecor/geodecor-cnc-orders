import React, { useRef, useState } from 'react';
import {
  Circle,
  Download,
  Minus,
  MousePointer2,
  Pencil,
  Ruler,
  Square,
  Trash2,
  Type,
  Undo2,
  Magnet,
  Eraser,
} from 'lucide-react';
import {
  DrawingElement,
  DrawingLayer,
  DrawingPoint,
  DrawingTool,
  FIELD_LIMITS,
  LAYER_META,
} from '../types/cnc';
import { buildBlueprintDxf, buildBlueprintSvg, downloadTextFile } from '../lib/cadExport';

interface DrawingCanvasProps {
  sheetWidthMm: number;
  sheetHeightMm: number;
  elements: DrawingElement[];
  onChange?: (elements: DrawingElement[]) => void;
  title?: string;
  readOnly?: boolean;
  compact?: boolean;
}

const TOOLS: { id: DrawingTool; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'select', label: 'არჩევა', icon: MousePointer2 },
  { id: 'rect', label: 'მართკუთხ.', icon: Square },
  { id: 'circle', label: 'წრე', icon: Circle },
  { id: 'line', label: 'ხაზი', icon: Minus },
  { id: 'freehand', label: 'ფანქარი', icon: Pencil },
  { id: 'dimension', label: 'ზომა', icon: Ruler },
  { id: 'text', label: 'ტექსტი', icon: Type },
];

const LAYERS: DrawingLayer[] = ['cut', 'pocket', 'engrave', 'note'];

function makeElementId(): string {
  return `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  sheetWidthMm,
  sheetHeightMm,
  elements,
  onChange,
  title = 'CNC-ნახაზი',
  readOnly = false,
  compact = false,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeTool, setActiveTool] = useState<DrawingTool>('rect');
  const [activeLayer, setActiveLayer] = useState<DrawingLayer>('cut');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cursorMm, setCursorMm] = useState<DrawingPoint | null>(null);
  const [draftEl, setDraftEl] = useState<DrawingElement | null>(null);
  const [dragState, setDragState] = useState<{
    id: string;
    startX: number;
    startY: number;
    original: DrawingElement;
  } | null>(null);
  const [pendingText, setPendingText] = useState<{ x: number; y: number } | null>(null);
  const [textInput, setTextInput] = useState('');

  const safeW = Math.max(100, sheetWidthMm || 2800);
  const safeH = Math.max(100, sheetHeightMm || 2070);
  const maxDim = Math.max(safeW, safeH);
  const pad = Math.round(maxDim * 0.08);
  const strokeUnit = Math.max(2, maxDim / 340);
  const fontSize = Math.max(30, Math.round(maxDim / 34));
  const rulerFontSize = Math.max(24, Math.round(maxDim / 42));
  const gridStep = safeW > 1800 ? 100 : 50;

  const clientToMm = (clientX: number, clientY: number): DrawingPoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const vbX = -pad;
    const vbY = -pad;
    const vbW = safeW + pad * 2;
    const vbH = safeH + pad * 2;

    // Account for preserveAspectRatio="xMidYMid meet"
    const scale = Math.min(rect.width / vbW, rect.height / vbH);
    const renderedW = vbW * scale;
    const renderedH = vbH * scale;
    const offsetX = (rect.width - renderedW) / 2;
    const offsetY = (rect.height - renderedH) / 2;

    let x = (clientX - rect.left - offsetX) / scale + vbX;
    let y = (clientY - rect.top - offsetY) / scale + vbY;

    if (snapToGrid && activeTool !== 'freehand') {
      const step = gridStep / 2;
      x = Math.round(x / step) * step;
      y = Math.round(y / step) * step;
    } else {
      x = Math.round(x);
      y = Math.round(y);
    }

    return {
      x: Math.max(-pad, Math.min(safeW + pad, x)),
      y: Math.max(-pad, Math.min(safeH + pad, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly || !onChange) return;
    if (e.button !== 0) return;

    const pt = clientToMm(e.clientX, e.clientY);

    if (activeTool === 'select') {
      const target = (e.target as Element).closest('[data-el-id]');
      const elId = target?.getAttribute('data-el-id') || null;
      setSelectedId(elId);
      if (elId) {
        const found = elements.find((item) => item.id === elId);
        if (found) {
          setDragState({ id: elId, startX: pt.x, startY: pt.y, original: found });
          svgRef.current?.setPointerCapture(e.pointerId);
        }
      }
      return;
    }

    if (elements.length >= FIELD_LIMITS.maxDrawingElements) {
      return;
    }

    if (activeTool === 'text') {
      setPendingText(pt);
      setTextInput('');
      return;
    }

    const layer: DrawingLayer = activeTool === 'dimension' ? 'note' : activeLayer;
    setSelectedId(null);
    setDraftEl({
      id: makeElementId(),
      type: activeTool,
      layer,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
      text: '',
      points: activeTool === 'freehand' ? [pt] : [],
    });
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToMm(e.clientX, e.clientY);
    setCursorMm(pt);

    if (readOnly || !onChange) return;

    if (dragState) {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      const orig = dragState.original;
      const moved: DrawingElement = {
        ...orig,
        x1: orig.x1 + dx,
        y1: orig.y1 + dy,
        x2: orig.x2 + dx,
        y2: orig.y2 + dy,
        points: orig.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      };
      onChange(elements.map((item) => (item.id === dragState.id ? moved : item)));
      return;
    }

    if (!draftEl) return;

    if (draftEl.type === 'freehand') {
      const last = draftEl.points[draftEl.points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= Math.max(12, maxDim / 180)) {
        if (draftEl.points.length < FIELD_LIMITS.maxFreehandPoints - 2) {
          setDraftEl({
            ...draftEl,
            x2: pt.x,
            y2: pt.y,
            points: [...draftEl.points, pt],
          });
        }
      }
    } else {
      setDraftEl({ ...draftEl, x2: pt.x, y2: pt.y });
    }
  };

  const handlePointerUp = () => {
    if (dragState) {
      setDragState(null);
      return;
    }
    if (!draftEl || !onChange) return;

    const minMove = Math.max(15, maxDim / 150);
    const dist = Math.hypot(draftEl.x2 - draftEl.x1, draftEl.y2 - draftEl.y1);
    const validFreehand = draftEl.type === 'freehand' && draftEl.points.length >= 2;
    const validShape = draftEl.type !== 'freehand' && dist >= minMove;

    if (validFreehand || validShape) {
      const finalEl: DrawingElement =
        draftEl.type === 'dimension'
          ? { ...draftEl, text: `${Math.round(dist)} მმ` }
          : draftEl;
      onChange([...elements, finalEl]);
      setSelectedId(finalEl.id);
    }
    setDraftEl(null);
  };

  const commitText = () => {
    if (!pendingText || !onChange) return;
    const clean = textInput.trim().slice(0, FIELD_LIMITS.maxTextAnnotation);
    if (clean) {
      const el: DrawingElement = {
        id: makeElementId(),
        type: 'text',
        layer: activeLayer,
        x1: pendingText.x,
        y1: pendingText.y,
        x2: pendingText.x,
        y2: pendingText.y,
        text: clean,
        points: [],
      };
      onChange([...elements, el]);
      setSelectedId(el.id);
    }
    setPendingText(null);
    setTextInput('');
  };

  const handleUndo = () => {
    if (!onChange || elements.length === 0) return;
    onChange(elements.slice(0, -1));
    setSelectedId(null);
  };

  const handleDeleteSelected = () => {
    if (!onChange || !selectedId) return;
    onChange(elements.filter((el) => el.id !== selectedId));
    setSelectedId(null);
  };

  const handleClear = () => {
    if (!onChange || elements.length === 0) return;
    onChange([]);
    setSelectedId(null);
  };

  const handleExportSvg = () => {
    const svg = buildBlueprintSvg(safeW, safeH, elements, title);
    const safeName = title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'cnc_blueprint';
    downloadTextFile(`${safeName}.svg`, svg, 'image/svg+xml;charset=utf-8');
  };

  const handleExportDxf = () => {
    const dxf = buildBlueprintDxf(safeW, safeH, elements);
    const safeName = title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'cnc_blueprint';
    downloadTextFile(`${safeName}.dxf`, dxf, 'application/dxf;charset=utf-8');
  };

  const renderElement = (el: DrawingElement, isDraft = false) => {
    const meta = LAYER_META[el.layer] || LAYER_META.cut;
    const isSelected = !readOnly && !isDraft && selectedId === el.id;
    const sw = isSelected ? strokeUnit * 1.9 : strokeUnit * 1.25;
    const dash =
      el.layer === 'note' ? `${strokeUnit * 3.5} ${strokeUnit * 2.5}` : undefined;
    const commonProps = {
      'data-el-id': el.id,
      opacity: isDraft ? 0.72 : 1,
      style: { cursor: activeTool === 'select' && !readOnly ? 'move' : 'crosshair' },
    };

    if (el.type === 'rect') {
      const x = Math.min(el.x1, el.x2);
      const y = Math.min(el.y1, el.y2);
      const w = Math.abs(el.x2 - el.x1);
      const h = Math.abs(el.y2 - el.y1);
      return (
        <g key={el.id} {...commonProps}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={isSelected ? 'rgba(29, 78, 216, 0.08)' : 'rgba(29, 78, 216, 0.025)'}
            stroke={meta.color}
            strokeWidth={sw}
            strokeDasharray={dash}
          />
          {(isDraft || isSelected) && w > maxDim * 0.08 && h > maxDim * 0.06 && (
            <text
              x={x + w / 2}
              y={y + h / 2}
              fill="#0F172A"
              fontSize={rulerFontSize}
              fontFamily="JetBrains Mono, monospace"
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {Math.round(w)}×{Math.round(h)}
            </text>
          )}
        </g>
      );
    }

    if (el.type === 'circle') {
      const r = Math.hypot(el.x2 - el.x1, el.y2 - el.y1);
      return (
        <g key={el.id} {...commonProps}>
          <circle
            cx={el.x1}
            cy={el.y1}
            r={r}
            fill={isSelected ? 'rgba(29, 78, 216, 0.08)' : 'rgba(29, 78, 216, 0.025)'}
            stroke={meta.color}
            strokeWidth={sw}
            strokeDasharray={dash}
          />
          {(isDraft || isSelected) && r > maxDim * 0.04 && (
            <text
              x={el.x1}
              y={el.y1}
              fill="#0F172A"
              fontSize={rulerFontSize}
              fontFamily="JetBrains Mono, monospace"
              textAnchor="middle"
              dominantBaseline="middle"
            >
              Ø{Math.round(r * 2)}
            </text>
          )}
        </g>
      );
    }

    if (el.type === 'line') {
      return (
        <line
          key={el.id}
          {...commonProps}
          x1={el.x1}
          y1={el.y1}
          x2={el.x2}
          y2={el.y2}
          stroke={meta.color}
          strokeWidth={sw}
          strokeDasharray={dash}
          strokeLinecap="round"
        />
      );
    }

    if (el.type === 'freehand' && el.points.length > 1) {
      const pts = el.points.map((p) => `${p.x},${p.y}`).join(' ');
      return (
        <polyline
          key={el.id}
          {...commonProps}
          points={pts}
          fill="none"
          stroke={meta.color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    }

    if (el.type === 'dimension') {
      const dist = Math.round(Math.hypot(el.x2 - el.x1, el.y2 - el.y1));
      const mx = (el.x1 + el.x2) / 2;
      const my = (el.y1 + el.y2) / 2;
      const label = el.text || `${dist} მმ`;
      return (
        <g key={el.id} {...commonProps}>
          <line
            x1={el.x1}
            y1={el.y1}
            x2={el.x2}
            y2={el.y2}
            stroke={isSelected ? '#1D4ED8' : '#475569'}
            strokeWidth={strokeUnit}
            strokeDasharray={`${strokeUnit * 3} ${strokeUnit * 2}`}
          />
          <circle cx={el.x1} cy={el.y1} r={strokeUnit * 1.8} fill="#475569" />
          <circle cx={el.x2} cy={el.y2} r={strokeUnit * 1.8} fill="#475569" />
          <text
            x={mx}
            y={my - strokeUnit * 4}
            fill="#0F172A"
            fontSize={rulerFontSize}
            fontWeight={600}
            fontFamily="JetBrains Mono, monospace"
            textAnchor="middle"
          >
            {label}
          </text>
        </g>
      );
    }

    if (el.type === 'text') {
      return (
        <text
          key={el.id}
          {...commonProps}
          x={el.x1}
          y={el.y1}
          fill={isSelected ? '#1D4ED8' : meta.color}
          fontSize={fontSize}
          fontWeight={600}
          fontFamily="Noto Sans Georgian, sans-serif"
        >
          {el.text}
        </text>
      );
    }

    return null;
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden flex flex-col">
      {!readOnly && (
        <div className="border-b border-[#E2E8F0] px-4 py-3 flex flex-col gap-3">
          {/* Tools Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {TOOLS.map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(tool.id);
                      setPendingText(null);
                    }}
                    title={tool.label}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0F172A] text-white'
                        : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{tool.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSnapToGrid((prev) => !prev)}
                title="ბადეზე მიბმა"
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  snapToGrid
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#64748B] hover:bg-[#F1F5F9]'
                }`}
              >
                <Magnet className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={elements.length === 0}
                title="უკან დაბრუნება"
                className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-md disabled:opacity-30 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              {selectedId && (
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  title="არჩეულის წაშლა"
                  className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleClear}
                disabled={elements.length === 0}
                title="გასუფთავება"
                className="p-1.5 text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md disabled:opacity-30 transition-colors"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Layer Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1">
              {LAYERS.map((layer) => {
                const meta = LAYER_META[layer];
                const active = activeLayer === layer;
                return (
                  <button
                    key={layer}
                    type="button"
                    onClick={() => setActiveLayer(layer)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#F1F5F9] text-[#0F172A] font-semibold'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    {meta.label}
                  </button>
                );
              })}
            </div>
            <span className="font-mono tabular-nums text-[#64748B]">
              {elements.length}/{FIELD_LIMITS.maxDrawingElements} ელემენტი
            </span>
          </div>

          {/* Inline Text Tool Input */}
          {pendingText && (
            <div className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0]">
              <input
                type="text"
                autoFocus
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitText();
                  } else if (e.key === 'Escape') {
                    setPendingText(null);
                  }
                }}
                placeholder="შეიყვანეთ წარწერა ნახაზზე (მაგ: Ø35 ანჯამა)..."
                className="flex-1 px-3 py-1.5 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
              <button
                type="button"
                onClick={commitText}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md whitespace-nowrap"
              >
                დამატება
              </button>
              <button
                type="button"
                onClick={() => setPendingText(null)}
                className="px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap"
              >
                გაუქმება
              </button>
            </div>
          )}
        </div>
      )}

      {/* Drafting Viewport */}
      <div
        className={`cad-grid-bg relative select-none ${
          compact ? 'h-[260px]' : 'h-[380px] lg:h-[460px]'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox={`${-pad} ${-pad} ${safeW + pad * 2} ${safeH + pad * 2}`}
          className="w-full h-full touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => setCursorMm(null)}
        >
          {/* Sheet Outer Frame */}
          <rect
            x={0}
            y={0}
            width={safeW}
            height={safeH}
            fill="#FFFFFF"
            fillOpacity={0.82}
            stroke="#0F172A"
            strokeWidth={strokeUnit * 1.6}
          />

          {/* Subtle internal drafting guide lines */}
          <line
            x1={safeW / 2}
            y1={0}
            x2={safeW / 2}
            y2={safeH}
            stroke="#CBD5E1"
            strokeWidth={strokeUnit * 0.6}
            strokeDasharray={`${strokeUnit * 4} ${strokeUnit * 4}`}
          />
          <line
            x1={0}
            y1={safeH / 2}
            x2={safeW}
            y2={safeH / 2}
            stroke="#CBD5E1"
            strokeWidth={strokeUnit * 0.6}
            strokeDasharray={`${strokeUnit * 4} ${strokeUnit * 4}`}
          />

          {/* Top Width Dimension Label */}
          <text
            x={safeW / 2}
            y={-pad * 0.36}
            fill="#475569"
            fontSize={rulerFontSize}
            fontFamily="JetBrains Mono, monospace"
            textAnchor="middle"
          >
            {safeW} მმ
          </text>

          {/* Left Height Dimension Label */}
          <text
            x={-pad * 0.42}
            y={safeH / 2}
            fill="#475569"
            fontSize={rulerFontSize}
            fontFamily="JetBrains Mono, monospace"
            textAnchor="middle"
            transform={`rotate(-90 ${-pad * 0.42} ${safeH / 2})`}
          >
            {safeH} მმ
          </text>

          {/* Rendered Shapes */}
          {elements.map((el) => renderElement(el, false))}
          {draftEl && renderElement(draftEl, true)}
        </svg>

        {elements.length === 0 && !draftEl && !readOnly && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <p className="text-xs sm:text-sm text-[#64748B] text-center max-w-xs">
              აირჩიეთ ინსტრუმენტი ზემოთ და დახაზეთ სასურველი ფორმა, ჭრილი ან ზომა პირდაპირ ფილაზე
            </p>
          </div>
        )}
      </div>

      {/* Footer Coordinate Bar & Export */}
      <div className="border-t border-[#E2E8F0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
        <div className="font-mono tabular-nums flex items-center gap-3">
          <span>
            ფილა: {safeW} × {safeH} მმ
          </span>
          {cursorMm && !readOnly && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                X:{Math.round(cursorMm.x)} Y:{Math.round(cursorMm.y)}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1 font-medium text-[#475569] hover:text-[#1D4ED8] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            SVG
          </button>
          <button
            type="button"
            onClick={handleExportDxf}
            className="inline-flex items-center gap-1 font-medium text-[#475569] hover:text-[#1D4ED8] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            DXF
          </button>
        </div>
      </div>
    </div>
  );
};
