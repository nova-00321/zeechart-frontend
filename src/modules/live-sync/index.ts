// The public face of live-sync: what the rest of the app uses from it. Anything
// else in this folder is internal; other features import from here, never from the files.
export { onProjectChanged, startLiveSync } from './lib/live-sync';
export {
  registerChartAnchors,
  type ChartAnchors,
  type CursorAnchor,
  type Placed,
} from './lib/cursor-anchors';
export { default as LiveCursors } from './components/LiveCursors';
export { default as LiveMembers } from './components/LiveMembers';
export { ownsSelected } from './lib/sharing';
