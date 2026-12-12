const fs = require('fs'), vm = require('vm'), assert = require('assert');
const ctx = vm.createContext({console, Date, AbortController, setTimeout, clearTimeout, document:{readyState:'loading', addEventListener(){}}});
for (const path of ['conversion.js','utils.js','calendar-sync.js']) vm.runInContext(fs.readFileSync(path,'utf8'), ctx);
function nepali(n) { return String(n).replace(/[0-9]/g, n => String.fromCharCode(0x966 + +n)); }
function makeMonths(year, empty = false) {
    return Array.from({length: 12}, (_, index) => {
        const month = index + 1, days = [];
        for (let day = 1; day <= ctx.getDaysInBSMonth(year, month); day++) {
            const ad = ctx.bsToAd(year, month, day);
            days.push({n:nepali(day), d:ad.date.getDay()+1, e:String(ad.day), t:empty ? '' : 'प्रतिपदा', f:day === 3 && !empty ? 'स्थानीय पर्व' : '', h:ad.date.getDay() === 6});
        }
        // Upstream can place the final date at the beginning of the month grid.
        days.unshift(days.pop()); days.unshift({n:'',e:'',t:'',f:'',h:true,d:7});
        return {days};
    });
}
const months = makeMonths(2083);
const records = ctx.normalizeSourceYear(2083, months);
assert.equal(records.length, 365);
assert.equal(records.find(x => x.date_bs === '2083/02/31').tithi, 'प्रतिपदा');
assert.equal(records.find(x => x.date_bs === '2083/01/03').festival, 'स्थानीय पर्व');
assert.throws(() => ctx.normalizeSourceYear(2084, makeMonths(2084, true)), /not been published/);
const bad = makeMonths(2083); bad[1].days[1].e = '1';
assert.throws(() => ctx.normalizeSourceYear(2083, bad), /does not match/);
const missing = makeMonths(2083); missing[0].days.pop();
assert.throws(() => ctx.normalizeSourceYear(2083, missing), /incomplete/);
assert(!ctx.sourceDayHTML({tithi:'<img src=x onerror=alert(1)>', festival:'', holidayFlag:false}).includes('<img'));
console.log('Source year normalization, grid order, unavailable years and validation verified');
