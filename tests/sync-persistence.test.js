const fs = require('fs'), vm = require('vm'), assert = require('assert');
const {indexedDB} = require('fake-indexeddb');
const ctx = vm.createContext({console, indexedDB, Date, AbortController, setTimeout, clearTimeout, setInterval, clearInterval, window: {}, document: {readyState:'loading', addEventListener(){}}});
for (const file of ['conversion.js', 'utils.js', 'db.js', 'calendar-sync.js']) vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
function yearData(year) {
    return Array.from({length:12}, (_, i) => ({days: Array.from({length: ctx.getDaysInBSMonth(year, i+1)}, (_, j) => {
        const ad = ctx.bsToAd(year, i+1, j+1);
        return {n: String(j+1), d: ad.date.getDay()+1, e: String(ad.day), t: 'तिथि', f: j === 0 ? 'पर्व' : '', h: ad.date.getDay() === 6};
    })}));
}
function fetcher(months) { return async url => ({ok:true, json:async()=>months[Number(url.match(/\/(\d+)\.json$/)[1])-1]}); }
(async () => {
    await ctx.waitForDB();
    await ctx.window.enhancedHolidayDB.add({date_bs:'2083/01/01', name:'Personal holiday'});
    const months = yearData(2083);
    await ctx.syncCalendarYear(2083, fetcher(months));
    months[0].days[0].f = '';
    await assert.rejects(ctx.syncCalendarYear(2083, fetcher(months)), /missing previously saved/);
    assert.equal((await ctx.getSourceCalendarDay('2083/01/01')).festival, 'पर्व');
    assert.equal((await ctx.window.enhancedHolidayDB.getAll()).length, 1);
    assert.equal((await vm.runInContext('enhancedCalendarSyncDB.get(2083)', ctx)).festivalDays, 12);
    console.log('Atomic sync preserves richer source data and personal holidays');
})().catch(error => { console.error(error); process.exitCode = 1; });
