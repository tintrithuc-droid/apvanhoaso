/** Kiểu tối thiểu cho StPageFlip 2.0.7 (thư viện gốc không kèm tệp kiểu cho bản ESM). */
export interface CaiDatLat {
  width: number; height: number; size?: 'fixed' | 'stretch'; startPage?: number;
  minWidth?: number; maxWidth?: number; minHeight?: number; maxHeight?: number;
  drawShadow?: boolean; flippingTime?: number; usePortrait?: boolean; startZIndex?: number; autoSize?: boolean;
  maxShadowOpacity?: number; showCover?: boolean; mobileScrollSupport?: boolean; swipeDistance?: number;
  clickEventForward?: boolean; useMouseEvents?: boolean; showPageCorners?: boolean; disableFlipByClick?: boolean;
}
export type GocLat = 'top' | 'bottom';
export type TrangThaiLat = 'user_fold' | 'fold_corner' | 'flipping' | 'read';
export class PageFlip {
  constructor(phanTu: HTMLElement, caiDat: CaiDatLat);
  loadFromHTML(trang: HTMLElement[] | NodeListOf<HTMLElement>): void;
  on(su: 'flip', f: (e: { data: number }) => void): this;
  on(su: 'changeState', f: (e: { data: TrangThaiLat }) => void): this;
  on(su: 'init' | 'update', f: (e: { data: { page: number; mode: 'portrait' | 'landscape' } }) => void): this;
  on(su: 'changeOrientation', f: (e: { data: 'portrait' | 'landscape' }) => void): this;
  off(su: string): void;
  flipNext(goc?: GocLat): void;
  flipPrev(goc?: GocLat): void;
  flip(trang: number, goc?: GocLat): void;
  turnToPage(trang: number): void;
  getCurrentPageIndex(): number;
  getPageCount(): number;
  getState(): TrangThaiLat;
  getOrientation(): 'portrait' | 'landscape';
  update(): void;
  destroy(): void;
}
