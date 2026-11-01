import { describe, expect, it } from 'vitest';
import { copyName, fitName, nameLength, TASK_NAME_MAX } from './task-rules';

describe('task-rules (#104)', () => {
  it('is the same limit as the backend: 40', () => {
    expect(TASK_NAME_MAX).toBe(40);
  });

  it('counts an emoji as one character, as the server does', () => {
    expect(nameLength('Launch 🚀')).toBe(8);
  });

  it('keeps a name of up to 40 characters and cuts a longer one to 40', () => {
    expect(fitName('x'.repeat(40))).toBe('x'.repeat(40));
    expect(fitName('x'.repeat(60))).toBe('x'.repeat(40));
  });

  it('cuts by characters, never leaving half an emoji', () => {
    const cut = fitName(`${'x'.repeat(39)}🚀🚀`);
    expect(nameLength(cut)).toBe(40);
    expect(cut.endsWith('🚀')).toBe(true);
  });

  it('names a copy "<name> (copy)" within 40, shortening the name when needed', () => {
    expect(copyName('Design review')).toBe('Design review (copy)');
    const long = copyName('y'.repeat(40));
    expect(nameLength(long)).toBe(40);
    expect(long).toBe(`${'y'.repeat(33)} (copy)`);
    // Before #104 a 34-character name became 41 with " (copy)" and the server refused it.
    expect(nameLength(copyName('z'.repeat(34)))).toBeLessThanOrEqual(40);
  });

  it('does not leave a space before " (copy)" when the cut lands after a space', () => {
    expect(copyName(`${'a'.repeat(32)} bbbbbbbb`)).toBe(`${'a'.repeat(32)} (copy)`);
  });
});
