// =============================================================
// HUD: drawing helpers shared by several scenes (hearts, minimap...).
// =============================================================
// "HUD" (heads-up display) = the info drawn on top of the game: health,
// bombs, keys and the minimap. These functions only RETURN HTML strings;
// the scenes decide where to put them.

const Hud = (() => {
  // ---------- hearts ----------
  // Health is HP behind the scenes; on screen it's Isaac-style hearts
  // (1 heart = PLAYER.hpPerHeart HP). Red hearts first, then blue soul hearts.
  // `p` is anything with { hp, maxHp, soulHp }: the fight's player or the run.
  function heartsHtml(p) {
    const per = PLAYER.hpPerHeart;
    const heart = (value, soul) => {
      const kind = value >= per ? 'full' : value > 0 ? 'half' : 'empty';
      return `<span class="heart ${kind}${soul ? ' soul' : ''}">♥</span>`;
    };
    let html = '';
    for (let i = 0; i < Math.ceil(p.maxHp / per); i++) html += heart(p.hp - i * per, false);
    for (let i = 0; i < Math.ceil(p.soulHp / per); i++) html += heart(p.soulHp - i * per, true);
    return html;
  }

  // ---------- pictures ----------
  // An <img> of any pixel-art file, scaled up `scale` times with crisp pixels.
  // If the file can't be loaded, it swaps itself for `fallback` (e.g. an emoji).
  // Its size is only known once loaded, so onload sets it.
  function pixelArtHtml(src, scale, fallback = '', alt = '') {
    const s = scale || 1;
    return `<img class="pixel-art" src="${src}" alt="${alt}"
      onload="this.style.width=this.naturalWidth*${s}+'px';this.style.height=this.naturalHeight*${s}+'px'"
      onerror="this.replaceWith('${fallback}')">`;
  }

  // Does art/<file> exist? Returns 'loading', 'ok' or 'missing'. The first time
  // it's asked about a file it starts loading it, and calls onReady once it's in.
  const artCache = {};   // file -> 'loading' | 'ok' | 'missing'
  function artStatus(file, onReady) {
    if (!file) return 'missing';
    if (!artCache[file]) {
      artCache[file] = 'loading';
      const img = new Image();
      img.onload = () => { artCache[file] = 'ok'; if (onReady) onReady(); };
      img.onerror = () => { artCache[file] = 'missing'; };
      img.src = `art/${file}`;
    }
    return artCache[file];
  }

  // ---------- Max's picture ----------
  // An <img> of PLAYER.image, scaled up `scale` times with crisp pixels.
  // If the file can't be loaded, it swaps itself for the 🧑 emoji.
  function playerArtHtml(scale) {
    const s = scale || 1;
    return `<img class="pixel-art" src="${PLAYER.image}" alt="Max"
      style="width:${40 * s}px;height:${56 * s}px"
      onload="this.style.width=this.naturalWidth*${s}+'px';this.style.height=this.naturalHeight*${s}+'px'"
      onerror="this.replaceWith('🧑')">`;
  }

  // ---------- the exploring HUD: hearts, bombs, keys ----------
  function statsHtml(run) {
    return `
      <div class="hearts" title="${run.hp}/${run.maxHp} HP${run.soulHp ? ` + ${run.soulHp} soul` : ''}">${heartsHtml(run)}</div>
      <div class="counters">
        <span title="Bombs (E or Space)">💣 ${run.bombs}</span>
        <span title="Keys">🔑 ${run.keys}</span>
        ${run.items.map((id) => `<span title="${ITEMS[id].name}: ${ITEMS[id].text}">${ITEMS[id].emoji}</span>`).join('')}
        <span class="help-hint">I: instructions</span>
      </div>`;
  }

  // ---------- minimap (Isaac-style) ----------
  // What's shown:
  //   - rooms Max has been in: filled in
  //   - the room Max is in: highlighted
  //   - rooms next to a visited room (through a door Max can see): outline only
  //   - icons for the throne, boss and (once bombed open) secret rooms
  // Secret rooms never appear until their wall has been bombed.
  // In debug mode everything is shown.
  const ICONS = { throne: '👑', boss: '💀' };
  const SECRET_ICONS = { angel: '😇', devil: '😈' };
  const CELL_W = 20, CELL_H = 14, GAP = 3;   // pixel size of one minimap room

  function minimapHtml(run, debug) {
    const rooms = run.map.rooms;
    const doorVisible = (room, door) => door.kind !== 'secret' ||
      run.revealedSecrets.includes(room.type === 'secret' ? room.id : door.to);

    // Decide what each room looks like: 'visited', 'seen' (outline) or not shown.
    const shown = {};
    for (const id of run.visited) {
      shown[id] = 'visited';
      for (const door of rooms[id].doors) {
        if (doorVisible(rooms[id], door) && !shown[door.to]) shown[door.to] = 'seen';
      }
    }
    for (const id of run.visited) shown[id] = 'visited';   // visited wins over seen
    if (debug) for (const id of Object.keys(rooms)) if (!shown[id]) shown[id] = 'seen';

    // Only draw the part of the grid that has something in it.
    const ids = Object.keys(shown);
    const xs = ids.map((id) => rooms[id].x), ys = ids.map((id) => rooms[id].y);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const width = (Math.max(...xs) - minX + 1) * (CELL_W + GAP);
    const height = (Math.max(...ys) - minY + 1) * (CELL_H + GAP);

    const cells = ids.map((id) => {
      const r = rooms[id];
      const def = ROOMS[id];
      const icon = r.type === 'secret' ? SECRET_ICONS[def.secret] || '❔' : ICONS[r.type] || '';
      const classes = ['mm-room', shown[id], id === run.currentRoomId ? 'current' : '',
        run.clearedRooms.includes(id) ? 'cleared' : ''].join(' ');
      return `<div class="${classes}" title="${shown[id] === 'visited' || debug ? def.name : '?'}"
        style="left:${(r.x - minX) * (CELL_W + GAP)}px;top:${(r.y - minY) * (CELL_H + GAP)}px;width:${CELL_W}px;height:${CELL_H}px">${icon}</div>`;
    }).join('');
    return `<div class="minimap-grid" style="width:${width}px;height:${height}px">${cells}</div>`;
  }

  return { heartsHtml, pixelArtHtml, artStatus, playerArtHtml, statsHtml, minimapHtml };
})();
