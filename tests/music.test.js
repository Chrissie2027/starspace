import test from 'node:test'; import assert from 'node:assert/strict';
import { ROOMS, room, hz, Player } from '../js/music.js';
test('Musik: jeder Abstand hat einen Raum, alle Töne aus einem Tonvorrat', () => { assert.equal(room(0).name, 'Erde'); assert.equal(room(12).name, 'Sonnensystem'); assert.equal(room(99).name, 'Rand'); assert.equal(hz(69), 440); for (const r of ROOMS) for (const c of r.chords) for (const m of c) assert.ok([2, 4, 6, 7, 9, 11].includes(m % 12), r.name + ' ' + m); });
test('Musik: beim ersten Besuch aus, kaputter Speicher stört nicht', () => { for (const s of [null, '{', '5', '{"on":"x","vol":9}']) { const p = new Player({ getItem: () => s, setItem() { throw 0; } }, () => {}); assert.equal(p.on, false); assert.equal(p.vol, .8); p.save(); } });
test('Musik: kein Ton läuft durch', () => { for (const r of ROOMS) for (const m of new Set(r.chords.flat())) assert.ok(r.chords.filter(c => c.includes(m)).length <= 2, `${r.name}: Ton ${m} zu oft`); });
