/**
 * Every number the recall system uses, in one place. None of them has been validated against student
 * results: they are starting values to adjust once real reviews exist.
 */
export const RATINGS = [
  { id: 'NO_RECALL', label: 'Couldn’t recall', score: 0, schedule: 'again', priority: 'high' },
  { id: 'PARTIAL_RECALL', label: 'Partial recall', score: 0.5, schedule: 'hard', priority: 'medium' },
  { id: 'CONFIDENT_RECALL', label: 'Confident recall', score: 1, schedule: 'good', priority: 'low' },
] as const;
export type RatingId = (typeof RATINGS)[number]['id'];
export const ratingOf = (id: RatingId) => RATINGS.find(r => r.id === id)!;

export const POLICY = {
  /** Days between reviews, the same steps the old scheduler uses. The last step is the longest wait. */
  intervals: [1, 3, 7, 14, 30, 60],
  /** A card not recalled comes back once, at the end of the same session. */
  requeueNoRecall: true,
  /** Weight of the newest rating in the recency-weighted strength of one card. */
  recencyAlpha: 0.5,
  /** Recall below this share is "low". Accuracy below `objectiveHigh` is "low". */
  recallHigh: 0.7,
  objectiveHigh: 0.6,
  /** Fewer rated cards than this is too little to describe a module's recall. */
  minCardsForRecall: 3,
  /** After this many confident ratings in a row with no questions answered, ask for a question check. */
  confidentRunBeforeCheck: 3,
  maxRelated: 12,
};
