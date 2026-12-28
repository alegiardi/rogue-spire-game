// =============================================================
// INTRO: the opening story screen.
// =============================================================
// A scene like any other (see game.js), shown once when the game opens.
// The words are typed out letter by letter, then Enter starts the first run.
// The words and the typing speed are INTRO in data/text.js.

(() => {
  let rows = [];        // one per line: { line, shown, todo }
  let row = 0, letter = 0;
  let timer = null;
  let ready = false;    // all the text is showing
  let leaving = false;  // Enter was pressed, fading out

  const el = Game.addScene('intro', { enter, exit, onKeyDown });

  function enter() {
    row = letter = 0;
    ready = leaving = false;
    el.innerHTML = '<div class="intro"><div class="intro-text"></div><div class="intro-prompt"></div></div>';
    el.querySelector('.intro-prompt').textContent = INTRO.prompt;
    // Each line has a visible part and an invisible part. Typing moves letters
    // from one to the other, so the text already takes up its final space and
    // never jumps around while it appears.
    rows = INTRO.lines.map((line) => {
      const div = document.createElement('div');
      const shown = document.createElement('span');
      const todo = document.createElement('span');
      div.className = 'intro-line';
      todo.className = 'intro-todo';
      todo.textContent = line;
      div.append(shown, todo);
      el.querySelector('.intro-text').appendChild(div);
      return { line, shown, todo };
    });
    typeNext();
  }

  function exit() { clearTimeout(timer); }

  // Shows one more letter, then books itself again for the next one.
  function typeNext() {
    if (row >= rows.length) return showAll();
    const r = rows[row];
    letter++;
    r.shown.textContent = r.line.slice(0, letter);
    r.todo.textContent = r.line.slice(letter);
    let wait = INTRO.msPerLetter;
    if (letter >= r.line.length) { row++; letter = 0; wait = INTRO.msBetweenLines; }
    timer = setTimeout(typeNext, wait);
  }

  function showAll() {
    clearTimeout(timer);
    rows.forEach((r) => { r.shown.textContent = r.line; r.todo.textContent = ''; });
    ready = true;
    el.querySelector('.intro').classList.add('ready');
  }

  // First Enter skips the typing, the next one starts the game.
  function onKeyDown(e) {
    if (e.key !== 'Enter' || e.repeat || leaving) return;
    if (!ready) return showAll();
    leaving = true;
    el.querySelector('.intro').classList.add('leaving');
    timer = setTimeout(() => Game.newRun(), 600);   // same as the fade in style.css
  }
})();
