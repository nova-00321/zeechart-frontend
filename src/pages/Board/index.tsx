import { useEffect } from 'react';
import { LiveCursors, startLiveSync } from '../../modules/live-sync';
import { AddTaskBoard, TaskBoard } from '../../modules/tasks';
import { ChartBoard } from '../../modules/chart';
import { ProjectBoardSection, useProjectRoute } from '../../modules/projects';

import ThemeSwitch from '../../shared/ui/components/ThemeSwitch';

import { UserMenu } from '../../modules/auth';
import { NotificationMenu } from '../../modules/members';
import { ConflictDialog } from '../../modules/revisions';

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
          <div className="ml-auto flex items-center gap-3">
            <ThemeSwitch />
            <NotificationMenu />
            <UserMenu />
          </div>
        </div>
      </header>

      {/* The others' pointers are drawn over this area, at the same place of it (live-sync). */}
      <main
        data-live-cursor-area
        className="relative flex flex-1 flex-col gap-4 px-gutter py-2 pb-6"
      >
        <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,7fr)] xl:grid-cols-[minmax(0,4fr)_minmax(0,6fr)_minmax(0,10fr)] xl:gap-6">
          <ProjectBoardSection />
          <AddTaskBoard />
          <TaskBoard />
        </div>
        <ChartBoard />
        <LiveCursors />
      </main>
      {/* A save refused because someone changed the same thing meanwhile (backend #21). */}
      <ConflictDialog />
    </div>
  );
};

export default Board;
