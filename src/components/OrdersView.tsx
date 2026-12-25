import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  Printer,
  Search,
  Trash2,
  X,
  Plus,
} from 'lucide-react';
import {
  CncOrder,
  MACHINING_LABELS,
  OrderStatus,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '../types/cnc';
import {
  buildBlueprintDxf,
  buildBlueprintSvg,
  downloadTextFile,
  exportOrdersToCsv,
} from '../lib/cadExport';
import { DrawingCanvas } from './DrawingCanvas';
import { DimensionStatsPanel } from './DimensionStatsPanel';
import { PrintableOrderSheet } from './PrintableOrderSheet';

interface OrdersViewProps {
  orders: CncOrder[];
  loading: boolean;
  onCreateNew: () => void;
  onEditOrder: (order: CncOrder) => void;
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
}

const STATUS_COLOR: Record<OrderStatus, string> = {
  new: 'text-[#1D4ED8]',
  review: 'text-[#B45309]',
  in_production: 'text-[#0F172A]',
  completed: 'text-[#15803D]',
  cancelled: 'text-[#B91C1C]',
};

function formatDate(ms: number): string {
  if (!ms) return '—';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  loading,
  onCreateNew,
  onEditOrder,
  onUpdateStatus,
  onDeleteOrder,
}) => {
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<CncOrder | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (order) =>
        order.orderNumber.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        (order.customerPhone || '').toLowerCase().includes(q) ||
        order.material.toLowerCase().includes(q) ||
        (order.cncNote || '').toLowerCase().includes(q) ||
        order.description.toLowerCase().includes(q),
    );
  }, [orders, search]);

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setBusyId(orderId);
    try {
      await onUpdateStatus(orderId, nextStatus);
      setSelectedOrder((prev) =>
        prev && prev.id === orderId ? { ...prev, status: nextStatus } : prev,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await onDeleteOrder(orderId);
      setConfirmDeleteId(null);
      setSelectedOrder(null);
    } finally {
      setBusyId(null);
    }
  };

  const exportOrderJson = (order: CncOrder) => {
    downloadTextFile(
      `${order.orderNumber}.json`,
      JSON.stringify(order, null, 2),
      'application/json;charset=utf-8',
    );
  };

  const exportOrderSvg = (order: CncOrder) => {
    downloadTextFile(
      `${order.orderNumber}.svg`,
      buildBlueprintSvg(order.sheetWidthMm, order.sheetHeightMm, order.drawingElements, order.orderNumber),
      'image/svg+xml;charset=utf-8',
    );
  };

  const exportOrderDxf = (order: CncOrder) => {
    downloadTextFile(
      `${order.orderNumber}.dxf`,
      buildBlueprintDxf(order.sheetWidthMm, order.sheetHeightMm, order.drawingElements),
      'application/dxf;charset=utf-8',
    );
  };


  return (
    <div className="space-y-4">
      {/* Compact Header with Search & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            შეკვეთები
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ძებნა ნომრით, სახელით, მასალით..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          {orders.length > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'geodecor-cnc-orders.csv',
                    exportOrdersToCsv(filtered),
                    'text/csv;charset=utf-8',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'geodecor-cnc-orders.json',
                    JSON.stringify(filtered, null, 2),
                    'application/json;charset=utf-8',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                JSON
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            ახალი შეკვეთა
          </button>
        </div>
      </div>

      {/* Orders Table */}
      {loading ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9]">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-12 px-5 flex items-center gap-4 animate-pulse">
              <div className="h-3 w-28 bg-[#E2E8F0] rounded" />
              <div className="h-3 w-40 bg-[#E2E8F0] rounded" />
              <div className="h-3 w-32 bg-[#F1F5F9] rounded ml-auto" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
          <p className="text-sm font-medium text-[#0F172A] mb-1">
            {orders.length === 0
              ? 'მონაცემთა ბაზაში შეკვეთები ჯერ არ არის'
              : 'ძებნის შედეგი ცარიელია'}
          </p>
          <p className="text-xs text-[#64748B] mb-5">
            {orders.length === 0
              ? 'შექმენით პირველი CNC შეკვეთა და იგი ავტომატურად გამოჩნდება აქ.'
              : 'სცადეთ სხვა საძიებო სიტყვა.'}
          </p>
          {orders.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md whitespace-nowrap"
            >
              პირველი შეკვეთის შექმნა
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#64748B] font-medium">
                <th className="py-3 px-4 whitespace-nowrap">ნომერი</th>
                <th className="py-3 px-4 whitespace-nowrap">მომხმარებელი</th>
                <th className="py-3 px-4 whitespace-nowrap">მასალა / სისქე</th>
                <th className="py-3 px-4 whitespace-nowrap">ფასი</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">ფილა</th>
                <th className="py-3 px-4 whitespace-nowrap">სტატუსი</th>
                <th className="py-3 px-4 whitespace-nowrap">თარიღი</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">ნახვა</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filtered.map((order) => (
                <tr
                  key={order.id}
                  onClick={() => setSelectedOrder(order)}
                  className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4 font-mono tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                    {order.orderNumber}
                  </td>
                  <td className="py-3 px-4 text-[#0F172A] font-medium whitespace-nowrap">
                    {order.customerName}
                  </td>
                  <td className="py-3 px-4 text-[#475569] whitespace-nowrap">
                    {order.material} · <span className="font-mono tabular-nums">{order.thicknessMm} მმ</span>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                    {order.cncNote || '—'}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-[#0F172A]">
                    {order.sheetCount}
                  </td>
                  <td className={`py-3 px-4 font-medium whitespace-nowrap ${STATUS_COLOR[order.status]}`}>
                    {STATUS_LABELS[order.status]}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                    {formatDate(order.createdAtMs)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOrder(order);
                      }}
                      title="დეტალების ნახვა"
                      className="p-1.5 text-[#64748B] hover:text-[#1D4ED8] rounded transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Order Detail Modal — Complete Order Details matching the New Order Page */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="w-full max-w-5xl bg-white border border-[#E2E8F0] rounded-lg my-6 overflow-hidden print:border-0 print:rounded-none print:my-0 print:max-w-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="no-print px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold font-mono text-[#0F172A]">
                  {selectedOrder.orderNumber}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {selectedOrder.customerName} · {selectedOrder.profileStickers.length} ფორმა ·{' '}
                  {selectedOrder.material} {selectedOrder.thicknessMm} მმ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 max-h-[76vh] overflow-y-auto print:p-0 print:max-h-none print:overflow-visible">
              {/* Reconstructed Printable A4 Sheet */}
              <PrintableOrderSheet
                readOnly
                orderNumber={selectedOrder.orderNumber}
                dateLabel={formatDate(selectedOrder.createdAtMs).replace(/\./g, '/')}
                draft={{
                  editingOrderId: selectedOrder.id,
                  editingOrderNumber: selectedOrder.orderNumber,
                  customerName: selectedOrder.customerName,
                  customerPhone: selectedOrder.customerPhone,
                  customerEmail: selectedOrder.customerEmail,
                  material: selectedOrder.material,
                  thicknessMm: selectedOrder.thicknessMm,
                  sheetWidthMm: selectedOrder.sheetWidthMm,
                  sheetHeightMm: selectedOrder.sheetHeightMm,
                  sheetCount: selectedOrder.sheetCount,
                  machiningType: selectedOrder.machiningType,
                  priority: selectedOrder.priority,
                  dueDate: selectedOrder.dueDate,
                  cncNote: selectedOrder.cncNote || '',
                  dimensionNotes: selectedOrder.dimensionNotes || [],
                  description: selectedOrder.description,
                  referenceFileName: selectedOrder.referenceFileName,
                  parts: selectedOrder.parts,
                  profileStickers: selectedOrder.profileStickers || [],
                  drawingElements: selectedOrder.drawingElements,
                  templateId: selectedOrder.templateId,
                }}
              />

              {/* Full Dimension Statistics outside A4 (hidden on print) */}
              <DimensionStatsPanel
                dimensionNotes={selectedOrder.dimensionNotes || []}
                parts={selectedOrder.parts}
              />

              {/* Full Extra Details matching the New Order Page (hidden on print) */}
              <div className="no-print bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-5 space-y-5 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <p className="text-[#64748B] mb-0.5">ელ. ფოსტა</p>
                    <p className="font-medium text-[#0F172A] break-all">
                      {selectedOrder.customerEmail || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B] mb-0.5">ტელეფონი</p>
                    <p className="font-mono tabular-nums font-medium text-[#0F172A]">
                      {selectedOrder.customerPhone || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B] mb-0.5">ფასი</p>
                    <p className="font-mono tabular-nums font-semibold text-[#0F172A]">
                      {selectedOrder.cncNote || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B] mb-0.5">ფილის ზომა</p>
                    <p className="font-mono tabular-nums font-medium text-[#0F172A]">
                      {selectedOrder.sheetWidthMm} × {selectedOrder.sheetHeightMm} მმ
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B] mb-0.5">დამუშავება</p>
                    <p className="font-medium text-[#0F172A]">
                      {MACHINING_LABELS[selectedOrder.machiningType]}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B] mb-0.5">პრიორიტეტი</p>
                    <p className="font-medium text-[#0F172A]">
                      {PRIORITY_LABELS[selectedOrder.priority]}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B] mb-0.5">სასურველი ვადა</p>
                    <p className="font-mono tabular-nums font-medium text-[#0F172A]">
                      {selectedOrder.dueDate || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748B] mb-0.5">მიმაგრებული ფაილი</p>
                    <p className="font-mono text-[#0F172A] truncate">
                      {selectedOrder.referenceFileName || '—'}
                    </p>
                  </div>
                </div>

                {/* Cut-List Parts Table */}
                {selectedOrder.parts.length > 0 && (
                  <div className="space-y-2">
                    <p className="font-semibold text-[#0F172A]">დეტალების ზომები</p>
                    <div className="bg-white border border-[#E2E8F0] rounded-md overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                            <th className="py-2 px-3">დასახელება</th>
                            <th className="py-2 px-2 text-right">სიგანე (მმ)</th>
                            <th className="py-2 px-2 text-right">სიგრძე (მმ)</th>
                            <th className="py-2 px-2 text-right">რაოდ.</th>
                            <th className="py-2 px-3">შენიშვნა</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9]">
                          {selectedOrder.parts.map((part) => (
                            <tr key={part.id}>
                              <td className="py-2 px-3 text-[#0F172A] font-medium">{part.label}</td>
                              <td className="py-2 px-2 font-mono tabular-nums text-right text-[#0F172A]">
                                {part.widthMm}
                              </td>
                              <td className="py-2 px-2 font-mono tabular-nums text-right text-[#0F172A]">
                                {part.heightMm}
                              </td>
                              <td className="py-2 px-2 font-mono tabular-nums text-right text-[#0F172A]">
                                {part.qty}
                              </td>
                              <td className="py-2 px-3 text-[#475569]">{part.note || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {selectedOrder.description && (
                  <div className="space-y-1 pt-2 border-t border-[#E2E8F0]">
                    <p className="font-semibold text-[#0F172A]">დამატებითი აღწერა</p>
                    <p className="text-[#475569] leading-relaxed whitespace-pre-wrap">
                      {selectedOrder.description}
                    </p>
                  </div>
                )}

                {/* Freehand Drawing Preview */}
                {selectedOrder.drawingElements.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                    <p className="font-semibold text-[#0F172A]">თავისუფალი ნახაზი</p>
                    <DrawingCanvas
                      sheetWidthMm={selectedOrder.sheetWidthMm}
                      sheetHeightMm={selectedOrder.sheetHeightMm}
                      elements={selectedOrder.drawingElements}
                      title={selectedOrder.orderNumber}
                      readOnly
                      compact
                    />
                  </div>
                )}

                {/* Status Control & Export */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-3 border-t border-[#E2E8F0]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#0F172A] mr-1">სტატუსი:</span>
                    {(['new', 'review', 'in_production', 'completed', 'cancelled'] as OrderStatus[]).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busyId === selectedOrder.id}
                          onClick={() => handleStatusChange(selectedOrder.id, st)}
                          className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
                            selectedOrder.status === st
                              ? 'bg-[#0F172A] text-white'
                              : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          {STATUS_LABELS[st]}
                        </button>
                      ),
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-white border border-[#0F172A] hover:bg-[#F1F5F9] rounded-md"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      ამობეჭდვა (A4)
                    </button>
                    <button
                      type="button"
                      onClick={() => exportOrderSvg(selectedOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-md"
                    >
                      <Download className="w-3.5 h-3.5" />
                      SVG
                    </button>
                    <button
                      type="button"
                      onClick={() => exportOrderDxf(selectedOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-md"
                    >
                      <Download className="w-3.5 h-3.5" />
                      DXF
                    </button>
                    <button
                      type="button"
                      onClick={() => exportOrderJson(selectedOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-md"
                    >
                      <Download className="w-3.5 h-3.5" />
                      JSON
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="no-print px-6 py-3.5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
              <div>
                {confirmDeleteId === selectedOrder.id ? (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#991B1B] font-medium">ნამდვილად წავშალოთ?</span>
                    <button
                      type="button"
                      disabled={busyId === selectedOrder.id}
                      onClick={() => handleConfirmDelete(selectedOrder.id)}
                      className="px-2.5 py-1 bg-[#B91C1C] text-white rounded font-medium"
                    >
                      დიახ
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 text-[#475569]"
                    >
                      არა
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedOrder.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C] hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    წაშლა
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const o = selectedOrder;
                    setSelectedOrder(null);
                    onEditOrder(o);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  რედაქტირება
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="px-3.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
                >
                  დახურვა
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
