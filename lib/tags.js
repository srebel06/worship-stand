// Sermon-theme tags: suggested automatically from a song's title and lyrics, editable by leaders.
// Each theme lists phrases; a phrase in the title counts extra. Seasonal tags need stronger evidence.

export const THEMES = [
  { tag: 'Redemption', words: ['redeem', 'redeemed', 'redeemer', 'redemption', 'ransom', 'ransomed', 'bought', 'purchased', 'rescued', 'rescue', 'set me free', 'set free', 'chains', 'delivered', 'deliverer', 'paid it all', 'paid the price', 'debt'] },
  { tag: 'Forgiveness', words: ['forgive', 'forgiven', 'forgiveness', 'pardon', 'pardoned', 'cleanse', 'cleansed', 'washed', 'white as snow', 'guilt', 'shame', 'my sin', 'our sin', 'sins', 'mercy', 'mercies', 'remember no more', 'not counted'] },
  { tag: "God's Love", words: ['your love', 'his love', 'thy love', 'love of god', 'love of christ', 'loved me', 'love so', 'steadfast love', 'love divine', 'reckless love', 'how deep the father', 'wonder of your love', 'great love', 'such love', 'love that', 'loving'] },
  { tag: 'The Cross', words: ['cross', 'calvary', 'crucified', 'nailed', 'the blood', 'his blood', 'precious blood', 'blood of jesus', 'lamb', 'slain', 'thorns', 'wounds', 'pierced', 'bled', 'died for', 'it is finished', 'old rugged', 'tree'] },
  { tag: 'Easter', words: ['risen', 'he rose', 'rose again', 'resurrection', 'empty tomb', 'the tomb', 'the grave', 'grave', 'conquered', 'death is dead', 'sting', 'alive', 'he lives', 'third day', 'easter', 'rolled away'], strict: 2 },
  { tag: 'Christmas', words: ['christmas', 'manger', 'bethlehem', 'emmanuel', 'immanuel', 'angels', 'shepherds', 'newborn', 'noel', 'virgin', 'christ is born', 'born a king', 'born the king', 'wise men', 'heavenly host', 'peace on earth', 'adore him', 'joy to the world', 'o holy night', 'silent night', 'swaddling', 'luke 2', 'a baby', 'savior is born'], strict: 2 },
  { tag: 'Grace', words: ['grace', 'gracious', 'undeserved', 'unmerited'] },
  { tag: 'Hope', words: ['hope', 'anchor', 'my hope', 'living hope', 'blessed assurance', 'assurance', 'future', 'promise'] },
  { tag: 'Faithfulness', words: ['faithfulness', 'is faithful', 'are faithful', 'faithful one', 'faithful god', 'ever faithful', 'faithful to', 'never fail', 'never failing', 'unfailing', 'never changes', 'unchanging', 'changest not', 'steadfast', 'keeps his promise', 'promises', 'goodness', 'all my life'] },
  { tag: 'Trust & Peace', words: ['trust', 'peace', 'fear not', 'do not fear', 'whom shall i fear', 'afraid', 'storm', 'storms', 'rest', 'it is well', 'comfort', 'be still', 'anxious', 'worry', 'shelter'] },
  { tag: 'Salvation', words: ['saved', 'salvation', 'savior', 'saviour', 'save', 'born again', 'new life', 'saving', 'gospel'] },
  { tag: "Christ's Work", words: ['he came', 'came to', 'took my place', 'in my place', 'for me', 'bore', 'carried', 'suffered', 'gave his life', 'laid down', 'finished', 'victory', 'son of god', 'became', 'humbled', 'he who'] },
  { tag: 'Praise & Worship', words: ['praise', 'praises', 'worship', 'hallelujah', 'alleluia', 'hosanna', 'magnify', 'exalt', 'exalted', 'bless the lord', 'bless his name', 'glorify', 'sing', 'adore'] },
  { tag: 'Holiness & Majesty', words: ['holy', 'holiness', 'majesty', 'majestic', 'king of kings', 'reign', 'reigns', 'throne', 'almighty', 'sovereign', 'awesome', 'mighty', 'how great', 'glory', 'ancient of days', 'worthy', 'lord of all'] },
  { tag: 'Creation', words: ['creation', 'creator', 'mountains', 'seas', 'oceans', 'stars', 'heavens declare', 'the earth', 'all creatures', 'made the', 'wonders', 'nature', 'universe', 'sun and moon'] },
  { tag: 'Surrender', words: ['surrender', 'i surrender', 'take my life', 'all to jesus', 'lay it down', 'i give', 'yield', 'have my way', 'cross have taken', 'deny', 'follow', 'not my will', 'your will be done', 'here i am'] },
  { tag: 'Holy Spirit', words: ['holy spirit', 'spirit of', 'your spirit', 'holy ghost', 'breath of', 'breathe', 'fire', 'pour out', 'fill me', 'come holy'] },
  { tag: 'Heaven & Return', words: ['heaven', 'eternity', 'forevermore', 'return', 'come again', 'coming again', 'he will come', 'trumpet', 'clouds', 'crown', 'that day', 'new jerusalem', 'face to face', 'home', 'shore'] },
  { tag: 'Strength & Refuge', words: ['strength', 'refuge', 'fortress', 'rock', 'tower', 'shield', 'stronghold', 'defender', 'stand', 'solid', 'firm', 'weakness', 'battle', 'enemy'] },
  { tag: 'Thanksgiving', words: ['thank', 'thanks', 'thankful', 'grateful', 'gratitude', 'give thanks', 'thanksgiving', 'reasons'] },
  { tag: 'Communion', words: ['bread', 'the cup', 'table', 'broken', 'body broken', 'remember', 'remembrance', 'new covenant'] },
  { tag: 'Identity in Christ', words: ['child of god', 'children of god', 'adopted', 'no longer slaves', 'chosen', 'sons and daughters', 'new creation', 'in christ alone', 'christ in me', 'i am yours', 'belong', 'my one comfort'] },
  { tag: 'Mission', words: ['nations', 'every tribe', 'every tongue', 'go and tell', 'proclaim', 'the lost', 'harvest', 'sent', 'to the ends', 'make him known', 'spread', 'task unfinished', 'arise'] },
  { tag: 'Scripture Song', words: ['psalm', 'psalms', 'luke 2', 'your word', 'thy word', 'word of god', 'speak o lord', 'scripture'], strict: 2 },
  { tag: 'Church & Unity', words: ['together', 'unity', 'one body', 'the church', 'church', 'family of god', 'brothers', 'one in', 'how good it is'] },
  { tag: 'Joy', words: ['joy', 'rejoice', 'glad', 'gladness', 'celebrate', 'dance', 'shout'] },
  { tag: 'Prayer', words: ['pray', 'prayer', 'hear my cry', 'speak o lord', 'speak, o lord', 'draw near', 'teach me', 'lead me', 'i ask', 'give me'] },
];
export const ALL_TAGS = THEMES.map((t) => t.tag);

// Strip chords and labels, keep lowercase words.
function lyricsOf(body) {
  return (body || '').replace(/\[[^\]]*\]/g, '').replace(/^\s*[A-Za-z ]+\d*:\s*$/gm, ' ').replace(/[^\w'\s]/g, ' ').toLowerCase().replace(/\s+/g, ' ');
}

export function suggestTags(song, max = 5) {
  const title = ` ${(song.title || '').toLowerCase().replace(/[^\w'\s]/g, ' ')} `;
  const text = ` ${lyricsOf(song.body)} `;
  const scores = [];
  for (const th of THEMES) {
    let hits = 0, distinct = 0, inTitle = false;
    for (const w of th.words) {
      const re = new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
      const n = (text.match(re) || []).length;
      if (n) { hits += n; distinct++; }
      if (re.test(title)) inTitle = true;
    }
    let score = Math.min(hits, 6) + distinct * 1.5 + (inTitle ? 6 : 0);
    const need = th.strict || 1;
    if (!inTitle && distinct < need) score = 0;
    if (score >= 4.5) scores.push([th.tag, score]);
  }
  // Very common themes (praise, majesty) only make the cut when they're strong.
  return scores
    .filter(([t, sc]) => !['Praise & Worship', 'Holiness & Majesty', 'Joy'].includes(t) || sc >= 8)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([t]) => t);
}
