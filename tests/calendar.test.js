const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const context = vm.createContext({Date, console});
vm.runInContext(fs.readFileSync('conversion.js', 'utf8'), context);
const {bsToAd, adToBs, isValidBsDate} = context;
const rows = fs.readFileSync('bs_calendar_2000_2199.csv', 'utf8').trim().split(/\r?\n/).slice(1);
let count = 0;
for (const row of rows) {
    const [ys,ms,,,ds,,,first] = row.split(',');
    const y = +ys, m = +ms, days = +ds;
    let offset = 0;
    for (const previous of rows.slice((y-2000)*12, (y-2000)*12+m-1)) offset += +previous.split(',')[4];
    for (let d = 1; d <= days; d++) {
        const expected = new Date(Date.parse(first+'T00:00:00Z') + (offset+d-1)*86400000).toISOString().slice(0,10);
        const a = bsToAd(y,m,d);
        assert.strictEqual(`${a.year}-${String(a.month).padStart(2,'0')}-${String(a.day).padStart(2,'0')}`, expected);
        const b = adToBs(a.year,a.month,a.day);
        assert.deepStrictEqual([b.year,b.month,b.day], [y,m,d]);
        count++;
    }
    assert.strictEqual(isValidBsDate(y,m,days+1), false);
}
assert.throws(() => bsToAd(1999,12,30));
assert.throws(() => bsToAd(2200,1,1));
assert.throws(() => adToBs(2025,2,30));
assert.throws(() => adToBs(1943,4,13));
assert.throws(() => adToBs(2143,4,16));
console.log(`Verified ${count} dates against CSV and round trips`);
vm.runInContext(fs.readFileSync('date-tools.js', 'utf8'), context);
const age = context.calculateBsAge({year: 2000, month: 1, day: 1}, {year: 2001, month: 1, day: 1});
assert.deepStrictEqual([age.years, age.months, age.days, age.totalDays], [1, 0, 0, 365]);
const shortMonth = context.calculateBsAge({year: 2000, month: 2, day: 32}, {year: 2000, month: 3, day: 31});
assert.deepStrictEqual([shortMonth.years, shortMonth.months, shortMonth.days], [0, 1, 0]);
assert.throws(() => context.calculateBsAge({year: 2001, month: 1, day: 1}, {year: 2000, month: 1, day: 1}));
console.log('Age calculations verified');
