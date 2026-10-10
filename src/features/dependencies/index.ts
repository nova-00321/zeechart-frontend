// The public face of features/dependencies: what the rest of the app uses from it. Anything
// else in this folder is internal; other features import from here, never from the files.
export { isLinkBroken } from './dependency-format';
export { default as LinkControl } from './LinkControl';
export { default as LinkNotice, type LinkNoticeState } from './LinkNotice';
