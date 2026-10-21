import type { Dependency, DependencyType } from '../../../shared/api/types';

/** A link into a task as edited in its dialog: `id` is missing for one added there. */
export interface LinkDraft {
  id?: string;
  fromTaskId: string;
  type: DependencyType;
  lagDays: number;
}

export const toDraft = (link: Dependency): LinkDraft => ({
  id: link.id,
  fromTaskId: link.fromTaskId,
  type: link.type as DependencyType,
  lagDays: link.lagDays,
});

export const LINK_TYPES: DependencyType[] = ['FS', 'SS', 'FF', 'SF'];
export const LINK_NAMES: Record<DependencyType, string> = {
  FS: 'finish to start',
  SS: 'start to start',
  FF: 'finish to finish',
  SF: 'start to finish',
};
export const MAX_LAG = 365;
