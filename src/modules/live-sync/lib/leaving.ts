import { useAppStore } from '../../../shared/store/app-store';
import { toast } from '../../../shared/store/toast-store';
import type { LiveMember } from '../live-sync-slice';

/**
 * Someone who closed the project is said to have left only if they are not back within this long:
 * a reload, or a dropped connection, is not leaving.
 */
const LEFT_MS = 3000;

/**
 * People (not tabs) who had the project open and are gone from it: told after LEFT_MS unless back.
 * `selected` is the project on screen.
 */
export function createLeavingWatcher(selected: () => string | null) {
  const leaving = new Map<string, ReturnType<typeof setTimeout>>();
  const forget = () => {
    leaving.forEach((wait) => clearTimeout(wait));
    leaving.clear();
  };
  const watch = (before: LiveMember[], now: LiveMember[]) => {
    const me = useAppStore.getState().user?.id;
    const here = new Set(now.map((member) => member.userId));
    here.forEach((userId) => {
      clearTimeout(leaving.get(userId));
      leaving.delete(userId);
    });
    for (const { userId, name } of before) {
      if (userId === me || here.has(userId) || leaving.has(userId)) continue;
      const projectId = selected();
      leaving.set(
        userId,
        setTimeout(() => {
          leaving.delete(userId);
          if (selected() === projectId)
            toast.info(`${name} left`, { description: 'They closed this project.' });
        }, LEFT_MS),
      );
    }
  };
  return { watch, forget };
}
