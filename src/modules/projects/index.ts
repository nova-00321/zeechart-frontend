// The public face of projects: what the rest of the app uses from it. Anything
// else in this folder is internal; other features import from here, never from the files.
export { deletedHere, type LoadStatus, type ProjectSlice } from './project-slice';
export { default as ProjectBoardSection } from './components/ProjectBoardSection';
export { useProjectRoute } from './hooks/use-project-route';
