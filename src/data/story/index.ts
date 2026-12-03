export * from './types';
export * from './storyRework';
export * from './storyEnhancementsV2';
import type { StoryChapter } from './types';
import { REWORKED_STORY_CHAPTERS } from './storyRework';
import { directStory } from './storyEnhancementsV2';

// One clean pipeline: preserve the existing story/cutscenes and only replace
// mission presentation with short, actionable objectives.
export const ALL_CHAPTERS: StoryChapter[] = directStory(REWORKED_STORY_CHAPTERS);

export function getTotalChapters(): number {
  return ALL_CHAPTERS.length;
}
