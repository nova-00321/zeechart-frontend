import AddTaskPlaceholder from './AddTaskPlaceholder';
import ChartBoardPlaceholder from './ChartBoardPlaceholder';
import ProjectBoardSection from './ProjectBoardSection';
import TaskBoardPlaceholder from './TaskBoardPlaceholder';

const Board = () => {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-page">
        <div className="flex items-center px-gutter py-2.5">
          <h1 className="text-title text-ink">
            Zee<span className="text-accent-strong">Chart</span>
          </h1>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-gutter py-2 pb-6">
        <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,7fr)] xl:grid-cols-[minmax(0,4fr)_minmax(0,6fr)_minmax(0,10fr)] xl:gap-6">
          <ProjectBoardSection />
          <AddTaskPlaceholder />
          <TaskBoardPlaceholder />
        </div>
        <ChartBoardPlaceholder />
      </main>
    </div>
  );
};

export default Board;
