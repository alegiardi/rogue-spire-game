// =============================================================
// TEXT  (safe to edit)
// =============================================================
// Words shown on screen that aren't cards, enemies or rooms.

// The instructions screen: press I at any time to open or close it.
//   title     - the big heading
//   intro     - paragraphs of text, one string per paragraph
//   controls  - list of [keys, what they do]; delete the list to hide it
window.INSTRUCTIONS = {
  title: "Max's Basement Spire",
  intro: [
    "Welcome to Max's Basement Spire, a game just for him!",
    "You are playing as Max the wizard trying to defeat the final boss but there are some enemies between you and the final crown. " +
    "Become stronger by finding boosted cards in the throne room, or if you're in luck you might find an angel but watch out for the devil.",
  ],
  controls: [
    ['Arrow keys / WASD', 'Walk'],
    ['E or Space', 'Drop a bomb (bomb cracked walls to find secret rooms). Stand back: the blast costs a heart!'],
    ['In a fight', 'Drag or click cards to play them, E to end your turn'],
    ['I', 'Open or close these instructions'],
  ],
};
