import assert from 'node:assert/strict';
import data from './dist/shades.js';
import {shade,parseList} from './dist/dmc.js';
assert.equal(data.length,489);
for (const column of [0,3]) assert.equal(new Set(data.map(row=>row[column])).size,489);
for (const [code,label,color,symbol] of data) {
  assert.match(color,/^#[A-F0-9]{6}$/i);
  assert(label.length && symbol.length<=2);
  assert.equal(shade("dmc "+code).symbol,symbol);
}
assert.equal(shade("1").code,"01");
assert.equal(shade("White").code,"BLANC");
assert.equal(shade("Anchor 310"),undefined);
assert.equal(shade("DMC E310"),undefined);
const {items,invalid,duplicates}=parseList('01,2\nDMC 1,3\nB5200,0.25\n310,-1\n310,\n310,100001\n99999');
assert.deepEqual([...items],[['DMC 01',3],['DMC B5200',.25]]);
assert.deepEqual(duplicates,['01']);
assert.equal(invalid.length,4);
console.log('489 unique catalog codes and symbols, aliases and invalid quantities passed');
