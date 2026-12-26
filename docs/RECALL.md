# Flashcard recall: data and calculations

## Stored in the browser (all included in backup and restore)
| Key | Holds |
|---|---|
| sukapha_recall_events_v1 | one event per card per attempt |
| sukapha_flashcard_bookmarks_v1 | bookmarked card IDs |
| sukapha_flashcard_session_v1 | the current study run: cards, place, side trips, language |
| sukapha_flashcards_v1 | unchanged: the review deck and its schedule |

An event has: ID (`recall:<attempt>:<card>`), schema version, card ID, source question ID, student ("local"), session
and attempt IDs, rating, score, times (reviewed, created, updated), subject, topic, microtopic and competency IDs,
where the review came from, and the card's schedule before the rating.

- The same rating again writes nothing. A different rating corrects the same event.
- A card flipped and left without a rating is stored with no score. It never lowers anything.
- A new attempt at the same card is a new event. Returning to the same place in a run is the same attempt.

## Calculations (packages/domain/recall)
- Scores: Couldn't recall 0, Partial 0.5, Confident 1.
- Recall strength = mean of each reviewed card's latest score x 100. Example: 12 confident, 5 partial and 3 not of 20
  cards is 72.5%. Coverage (reviewed / available) is shown separately.
- Weighted strength gives newer attempts more weight (alpha 0.5).
- A card listed twice (two competencies) counts once in a wider total.
- Priority: latest 0 is high, 0.5 medium, 1 low. Due cards are shown weakest first.
- Scheduling uses the existing intervals 1, 3, 7, 14, 30, 60 days (again, hard, good). A correction is worked out from
  the schedule before the attempt, so it is never counted twice. Rating does not add a card to the deck.
- A card not recalled returns once at the end of the run.
- By microtopic, recall is compared with question accuracy: both low = remediate; accuracy high, recall low =
  retention; recall high, accuracy low = application; both high = lower priority. After three confident ratings in a
  row with too few answers, the student is asked to practise. Thresholds are in `config.ts` and are provisional.

Ratings are never used as answers, and there is no combined "mastery" score.
