export type MachiningType =
  | 'contour'
  | 'milling_3d'
  | 'engraving'
  | 'pocket'
  | 'lattice'
  | 'combined';

export type OrderPriority = 'standard' | 'urgent' | 'scheduled';

export type OrderStatus =
  | 'new'
  | 'review'
  | 'in_production'
  | 'completed'
  | 'cancelled';

export type DrawingTool =
  | 'select'
  | 'rect'
  | 'circle'
  | 'line'
  | 'freehand'
  | 'dimension'
  | 'text';

export type DrawingLayer = 'cut' | 'pocket' | 'engrave' | 'note';

export interface DrawingPoint {
  x: number;
  y: number;
}

export interface DrawingElement {
  id: string;
  type: Exclude<DrawingTool, 'select'>;
  layer: DrawingLayer;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  text: string;
  points: DrawingPoint[];
}

export interface CncPart {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  qty: number;
  note: string;
}

export interface StickerInstance {
  id: string;
  stickerId: string;
  label: string;
  note: string;
  dims: Record<string, string>;
  span: 'half' | 'full';
}

export interface CncOrder {
  id: string;
  orderNumber: string;
  ownerId: string;
  ownerEmail: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  material: string;
  thicknessMm: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
  sheetCount: number;
  machiningType: MachiningType;
  priority: OrderPriority;
  status: OrderStatus;
  dueDate: string;
  cncNote: string;
  dimensionNotes: string[];
  description: string;
  referenceFileName: string;
  parts: CncPart[];
  profileStickers: StickerInstance[];
  drawingElements: DrawingElement[];
  totalAreaSqm: number;
  templateId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface OrderDraft {
  editingOrderId: string | null;
  editingOrderNumber: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  material: string;
  thicknessMm: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
  sheetCount: number;
  machiningType: MachiningType;
  priority: OrderPriority;
  dueDate: string;
  cncNote: string;
  dimensionNotes: string[];
  description: string;
  referenceFileName: string;
  parts: CncPart[];
  profileStickers: StickerInstance[];
  drawingElements: DrawingElement[];
  templateId: string;
}

export interface CncTemplate {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  material: string;
  thicknessMm: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
  machiningType: MachiningType;
  parts: CncPart[];
  profileStickers?: StickerInstance[];
  drawingElements: DrawingElement[];
  isPublic: boolean;
  isBuiltIn?: boolean;
  imageUrl?: string;
}

export const FIELD_LIMITS = {
  customerNameMin: 2,
  customerNameMax: 120,
  customerPhoneMax: 40,
  customerEmailMax: 160,
  materialMax: 80,
  cncNoteMax: 160,
  dimensionNoteMax: 140,
  maxDimensionNotes: 20,
  maxStickers: 16,
  stickerNoteMax: 200,
  stickerLabelMax: 120,
  descriptionMax: 2000,
  referenceFileNameMax: 180,
  partLabelMax: 120,
  partNoteMax: 200,
  maxParts: 25,
  maxDrawingElements: 120,
  maxFreehandPoints: 80,
  maxTextAnnotation: 160,
  templateTitleMax: 120,
  templateDescMax: 500,
  minThickness: 1,
  maxThickness: 200,
  minSheetDim: 100,
  maxSheetDim: 6000,
  minSheetCount: 1,
  maxSheetCount: 500,
} as const;

export const ADMIN_EMAIL = 'geodecorcnc@gmail.com';

export const MATERIAL_OPTIONS = [
  'MDF (უმი)',
  'ლამინირებული MDF',
  'ფანერა (არყის)',
  'მყარი ხე (მუხა)',
  'მყარი ხე (წიფელი)',
  'აკრილი / ორგმინა',
  'PVC ფილა',
  'ალუმინის კომპოზიტი',
  'სხვა მასალა',
] as const;

export const THICKNESS_PRESETS = [3, 6, 8, 10, 12, 16, 18, 22, 25, 30] as const;

export const SHEET_SIZE_PRESETS = [
  { label: '2800 × 2070 მმ', width: 2800, height: 2070 },
  { label: '2440 × 1220 მმ', width: 2440, height: 1220 },
  { label: '2500 × 1250 მმ', width: 2500, height: 1250 },
  { label: '1525 × 1525 მმ', width: 1525, height: 1525 },
] as const;

export const MACHINING_LABELS: Record<MachiningType, string> = {
  contour: 'კონტურული ჭრა',
  milling_3d: '3D ფრეზირება',
  engraving: 'გრავირება',
  pocket: 'ჩაღრმავება / ფრეზი',
  lattice: 'დეკორატიული ცხაური',
  combined: 'კომბინირებული',
};

export const PRIORITY_LABELS: Record<OrderPriority, string> = {
  standard: 'სტანდარტული',
  urgent: 'სასწრაფო',
  scheduled: 'დაგეგმილი',
};

export const STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'ახალი',
  review: 'განხილვაში',
  in_production: 'წარმოებაში',
  completed: 'დასრულებული',
  cancelled: 'გაუქმებული',
};

export const LAYER_META: Record<
  DrawingLayer,
  { label: string; color: string; strokeDash?: string }
> = {
  cut: { label: 'ჭრა', color: '#1D4ED8' },
  pocket: { label: 'ჩაღრმავება', color: '#B45309' },
  engrave: { label: 'გრავირება', color: '#15803D' },
  note: { label: 'ზომა / შენიშვნა', color: '#475569', strokeDash: '6 4' },
};

export const EMPTY_DRAFT: OrderDraft = {
  editingOrderId: null,
  editingOrderNumber: null,
  customerName: '',
  customerPhone: '',
  customerEmail: '',
  material: 'MDF (უმი)',
  thicknessMm: 18,
  sheetWidthMm: 2800,
  sheetHeightMm: 2070,
  sheetCount: 1,
  machiningType: 'contour',
  priority: 'standard',
  dueDate: '',
  cncNote: '',
  dimensionNotes: [],
  description: '',
  referenceFileName: '',
  parts: [],
  profileStickers: [],
  drawingElements: [],
  templateId: '',
};
