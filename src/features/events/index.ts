// The public face of features/events: what the rest of the app uses from it. Anything
// else in this folder is internal; other features import from here, never from the files.
export { default as EventModal } from './EventModal';
export { type EventSlice } from './event-slice';
