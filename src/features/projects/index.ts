// The public face of features/projects: what the rest of the app uses from it. Anything
// else in this folder is internal; other features import from here, never from the files.
export { deletedHere, type LoadStatus, type ProjectSlice } from './project-slice';
export { default as ProjectBoardSection } from './ProjectBoardSection';
export { useProjectRoute } from './use-project-route';
