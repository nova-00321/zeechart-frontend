import { useEffect } from 'react';
import { startLiveSync } from '../../store/live-sync';
import AddTaskBoard from './AddTaskBoard';
import ChartBoard from './ChartBoard';
import ProjectBoardSection from './ProjectBoardSection';
import TaskBoard from './TaskBoard';
import ThemeSwitch from './ThemeSwitch';
import { useProjectRoute } from './use-project-route';

const Board = () => {
  // Others' changes to the open project show up here without a reload (see live-sync).
  useEffect(() => startLiveSync(), []);
  // The selected project and the address (/board/<project id>) follow each other.
  useProjectRoute();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-page">
        <div className="flex items-center px-gutter py-2.5">
          <h1 className="text-title text-ink">
            Zee<span className="text-accent-strong">Chart</span>
          </h1>
          <div className="ml-auto">
            <ThemeSwitch />
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-gutter py-2 pb-6">
        <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,7fr)] xl:grid-cols-[minmax(0,4fr)_minmax(0,6fr)_minmax(0,10fr)] xl:gap-6">
          <ProjectBoardSection />
          <AddTaskBoard />
          <TaskBoard />
        </div>
        <ChartBoard />
      </main>
    </div>
  );
};

export default Board;
