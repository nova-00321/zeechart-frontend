import { useAppStore } from '../../../shared/store/app-store';
import type { LinkDraft } from './link-draft';

/** Where the links of a task stand after saving: what is stored, what is shown, and why it stopped. */
export interface LinksSaved {
  /** The links as saved. */
  saved: LinkDraft[];
  /** The links as shown: a link added now has its id. */
  drafts: LinkDraft[];
  /** The message under the links when a step was refused; the steps left were not tried. */
  error?: string;
}

/**
 * Saves the links into a task: the ones removed, then the ones changed, then the new ones. Each one
 * done is noted at once (saved: the base; added: its id), so a retry after a refusal only does the
 * rest.
 */
export async function saveLinks(
  taskId: string,
  initialLinks: LinkDraft[],
  links: LinkDraft[],
): Promise<LinksSaved> {
  const store = useAppStore.getState();
  let saved = initialLinks;
  let drafts = links;
  for (const old of initialLinks) {
    if (links.some((link) => link.id === old.id)) continue;
    const error = await store.removeDependency(old.id!);
    if (error) return { saved, drafts, error };
    saved = saved.filter((item) => item.id !== old.id);
  }
  for (const [index, link] of links.entries()) {
    const old = initialLinks.find((item) => item.id === link.id);
    if (link.id && old && (old.type !== link.type || old.lagDays !== link.lagDays)) {
      const error = await store.updateDependency(link.id, {
        type: link.type,
        lagDays: link.lagDays,
      });
      if (error) return { saved, drafts, error };
      saved = saved.map((item) => (item.id === link.id ? { ...link } : item));
    }
    if (!link.id) {
      const error = await store.createDependency(link.fromTaskId, taskId, link.type, link.lagDays);
      if (error) return { saved, drafts, error };
      const made = useAppStore
        .getState()
        .dependencies.find(
          (item) => item.fromTaskId === link.fromTaskId && item.toTaskId === taskId,
        );
      if (made) {
        const added = { ...link, id: made.id };
        saved = [...saved, added];
        drafts = drafts.map((item, at) => (at === index ? added : item));
      }
    }
  }
  return { saved, drafts };
}
