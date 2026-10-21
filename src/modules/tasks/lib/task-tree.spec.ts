import { describe, expect, it } from 'vitest';
import type { Task } from '../../../shared/api/types';
import { buildTaskTree, type TaskNode } from './task-tree';

// The board's tree: the API's flat list (each task knows its parent) as groups holding tasks, with
// outline numbers, in the API's order. Nothing may disappear from it, whatever the data says.

const task = (id: string, parentId: string | null = null) =>
  ({ id, name: id, parentId }) as unknown as Task;

/** The tree as "outline name" lines, children indented: easy to read and to compare. */
const lines = (nodes: TaskNode[], depth = 0): string[] =>
  nodes.flatMap((node) => [
    `${'  '.repeat(depth)}${node.outline} ${node.task.id}`,
    ...lines(node.children, depth + 1),
  ]);

describe('buildTaskTree', () => {
  it('nests tasks under their groups and numbers them in the order the API gave', () => {
    const tree = buildTaskTree([
      task('A'),
      task('G'),
      task('G1', 'G'),
      task('G2', 'G'),
      task('G1a', 'G1'),
      task('B'),
    ]);
    expect(lines(tree)).toEqual(['1 A', '2 G', '  2.1 G1', '    2.1.1 G1a', '  2.2 G2', '3 B']);
  });

  it('shows a task whose group is not in the list at the top level, instead of losing it', () => {
    expect(lines(buildTaskTree([task('A'), task('Lost', 'missing')]))).toEqual(['1 A', '2 Lost']);
  });

  it('is empty for no tasks', () => {
    expect(buildTaskTree([])).toEqual([]);
  });

  it('does not go round forever on groups that loop into each other, nor show a task twice', () => {
    // The server refuses a move that makes a loop; this is data from before that check.
    const tree = buildTaskTree([task('A'), task('P', 'Q'), task('Q', 'P'), task('R', 'R')]);
    const ids = lines(tree).map((line) => line.trim().split(' ')[1]);
    expect(ids).toContain('A');
    expect(new Set(ids).size).toBe(ids.length);
  });
});
