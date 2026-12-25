// An old newspaper page to tear and wrap things in, set in the app's own Kurdish proverbs.

const SAYINGS = [
  'Av dilop dilop dibe gol.',
  'Zimanê şîrîn mar ji qulê derdixe.',
  'Çiya çiqas bilind be, wê rê pê keve.',
  'Dost di roja teng de belû dibe.',
  'Destê xebitî li ser zikê têr e.',
  'Çiya rastî çiya nayê, meriv rastî merivan tê.',
  'Dinya gulek e, bêhn bike û bide hevalê xwe.',
  'Heta nîva destî reş nebe, tama devî xweş nabe.',
  'Şam şekir e, belê welat şîrîntir e.',
  'Bav ber bi zarok diçe, zarok ber bi çiya diçe.',
];

/** Text in columns with rules between them, headlines over some, covering a box in units. */
export function columns(g, { x, y, w, h, wide = 21, size = 1.95, ink = '#2b2520', heads = ['Zimanê şîrîn', 'Roj baş!', 'Dinya gulek e'], from = 0 }) {
  const count = Math.ceil(w / wide);
  let word = from;
  const words = SAYINGS.join(' ').split(' ');
  g.save();
  g.fillStyle = ink;
  g.strokeStyle = ink;
  g.textBaseline = 'alphabetic';
  for (let c = 0; c < count; c++) {
    const left = x + c * wide + 1;
    const room = wide - 2;
    let at = y + size;
    let since = 5 + ((c * 7) % 11);
    while (at < y + h) {
      if (since-- === 0) {
        // A headline over two lines, with a rule under it.
        g.font = `600 ${size * 2.1}px Lora`;
        at += size * 1.6;
        g.fillText(heads[(c + from) % heads.length], left, at, room);
        at += size * 0.7;
        g.fillRect(left, at, room, 0.14);
        at += size * 1.5;
        since = 13 + ((c * 5) % 9);
      }
      g.font = `500 ${size}px Lora`;
      const said = [];
      while (g.measureText([...said, words[word % words.length]].join(' ')).width < room) said.push(words[word++ % words.length]);
      const taken = said.reduce((sum, each) => sum + g.measureText(each).width, 0);
      const gap = said.length > 1 ? (room - taken) / (said.length - 1) : 0;
      let pen = left;
      for (const each of said) {
        g.fillText(each, pen, at);
        pen += g.measureText(each).width + gap;
      }
      at += size * 1.24;
    }
    g.fillRect(left + room + 0.9, y, 0.1, h);
  }
  g.restore();
}
