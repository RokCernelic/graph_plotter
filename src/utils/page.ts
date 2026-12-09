import { GraphConfig, PageSize, PageOrient } from '@/types';

export const MM_TO_PX = 96 / 25.4;
const SIZES: Record<PageSize, [number, number]> = { A3: [297, 420], A4: [210, 297], A5: [148, 210] };
export const PAGE_SIZES: PageSize[] = ['A3', 'A4', 'A5'];

export function getPage(c: Pick<GraphConfig, 'page_size' | 'page_orient'>) {
  const size = c.page_size ?? 'A4';
  const orient: PageOrient = c.page_orient ?? 'portrait';
  const [w, h] = SIZES[size];
  return { size, orient, wMm: orient === 'portrait' ? w : h, hMm: orient === 'portrait' ? h : w };
}
