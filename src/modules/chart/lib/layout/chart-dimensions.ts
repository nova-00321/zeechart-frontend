import { editLocked, useAppStore } from '../../../../shared/store/app-store';
import { PHONE_QUERY } from '../../hooks/use-media-query';

// The chart's sizes, shared by ChartBoard and its hooks.

// Row height of the chart. A row of the left table and its bar share it, so they always line up.
// The toolbar's Half switch halves it, and the bars with it.
export const ROW_HEIGHT = 44;
export const HALF_ROW_HEIGHT = 22;
export const BAR_HEIGHT = 20;
export const HALF_BAR_HEIGHT = 12;
export const HEADER_HEIGHT = 48;
export const TABLE_WIDTH = 380;

// The handlers read the Half and Lock switches from the store when they run, so they stay the
// same functions (the chart library binds them once).
export const currentRowHeight = () =>
  useAppStore.getState().halfRows ? HALF_ROW_HEIGHT : ROW_HEIGHT;
export const isLocked = () => editLocked(useAppStore.getState());

/**
 * The library's own first column (drag handle, and fold arrow once there are groups) is 40px each.
 * It takes no room on screen (theme/chart.css), so the task column is that much narrower and the
 * list is TABLE_WIDTH in all.
 */
export const handlerWidth = (nested: boolean) => 40 + (nested ? 40 : 0);

/** How much of the chart's width the task list takes: none on a phone, where it is hidden. */
export const tableWidth = () => (window.matchMedia(PHONE_QUERY).matches ? 0 : TABLE_WIDTH);
