/* Scratch verification: executes the EXACT algorithm from BsDateCalculator.java
 * against conversion.js for every day of the supported range. Not committed logic —
 * the source of truth is android/.../BsDateCalculator.java */
const fs = require('fs');
const vm = require('vm');
const ctx = { console, Date, setTimeout, clearTimeout, setInterval, clearInterval };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('conversion.js', 'utf8'), ctx);

const data = vm.runInContext('BS_CALENDAR_DATA', ctx); // top-level const lives in the context's lexical scope

// ── 1:1 port of BsDateCalculator.java ──
const BS_MIN_YEAR = 2000, BS_MAX_YEAR = 2199;
const EPOCH_UTC_MS = Date.UTC(1943, 3, 14); // Calendar(UTC).set(1943, APRIL, 14)

function monthLengths(d, bsYear) {
    if (d == null || d === '') return null;
    const arr = d[String(bsYear)];
    if (!arr || arr.length < 12) return null;
    return arr;
}
const totalDays = l => l.reduce((a, b) => a + b, 0);
function todayBs(d, adY, adM, adD) {
    const utcMidnight = Date.UTC(adY, adM - 1, adD);
    let days = (utcMidnight - EPOCH_UTC_MS) / 86400000;
    if (days < 0) return null;
    let year = BS_MIN_YEAR;
    while (year <= BS_MAX_YEAR) {
        const lengths = monthLengths(d, year);
        if (lengths == null) return null;
        if (days < totalDays(lengths)) break;
        days -= totalDays(lengths);
        year++;
    }
    if (year > BS_MAX_YEAR) return null;
    const lengths = monthLengths(d, year);
    let month = 1;
    while (month <= 12 && days >= lengths[month - 1]) { days -= lengths[month - 1]; month++; }
    if (month > 12) return null;
    return [year, month, days + 1];
}

// ── Verify every BS date 2000-01-01 .. 2199-12-31 round-trips through the
//    ported algorithm exactly like conversion.js ──
let count = 0;
for (let y = 2000; y <= 2199; y++) {
    for (let m = 1; m <= 12; m++) {
        for (let d = 1; d <= data[String(y)][m - 1]; d++) {
            const ad = ctx.bsToAd(y, m, d);          // conversion.js: BS → AD
            const back = todayBs(data, ad.year, ad.month, ad.day);  // Java algorithm: AD → BS
            if (!back || back[0] !== y || back[1] !== m || back[2] !== d) {
                console.error(`MISMATCH at BS ${y}/${m}/${d}: got ${back}`);
                process.exit(1);
            }
            count++;
        }
    }
}
console.log(`Java BsDateCalculator algorithm verified against conversion.js for ${count} dates (2000-2199)`);
