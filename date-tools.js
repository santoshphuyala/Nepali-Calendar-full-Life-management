/** Date tools use BS calendar anniversaries, clamping dates in shorter months. */
function calculateBsAge(birth, asOf) {
    if (!isValidBsDate(birth.year, birth.month, birth.day) || !isValidBsDate(asOf.year, asOf.month, asOf.day)) throw new RangeError('Enter valid BS dates');
    const start = bsToAd(birth.year, birth.month, birth.day);
    const end = bsToAd(asOf.year, asOf.month, asOf.day);
    const startUtc = Date.UTC(start.year, start.month - 1, start.day);
    const endUtc = Date.UTC(end.year, end.month - 1, end.day);
    if (startUtc > endUtc) throw new RangeError('Birth date must not be after the as-of date');
    function anniversary(totalMonths) {
        const index = birth.year * 12 + birth.month - 1 + totalMonths;
        const year = Math.floor(index / 12), month = index % 12 + 1;
        return { year, month, day: Math.min(birth.day, getDaysInBSMonth(year, month)) };
    }
    let months = (asOf.year - birth.year) * 12 + asOf.month - birth.month;
    let anchor = anniversary(months);
    if (anchor.day > asOf.day) anchor = anniversary(--months);
    const a = bsToAd(anchor.year, anchor.month, anchor.day);
    return {years: Math.floor(months / 12), months: months % 12,
        days: (endUtc - Date.UTC(a.year, a.month - 1, a.day)) / 86400000,
        totalDays: (endUtc - startUtc) / 86400000};
}
(function () {
    if (typeof document === 'undefined') return;
    const get = id => document.getElementById(id);
    const output = get('dateToolResult');
    function parse(value, separator) {
        const m = value.trim().match(separator === '/' ? /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/ : /^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (!m) throw new Error(separator === '/' ? 'Enter BS date as YYYY/MM/DD' : 'Enter AD date as YYYY-MM-DD');
        return m.slice(1).map(Number);
    }
    function run(fn) { try { output.textContent = fn(); } catch (e) { output.textContent = e.message; } }
    const today = getCurrentNepaliDate();
    get('ageAsOfDate').value = formatBsDate(today.year, today.month, today.day);
    get('toolBsToAd').onclick = () => run(() => { const a = bsToAd(...parse(get('toolBsDate').value, '/')); get('toolAdDate').value = formatAdDate(a.year,a.month,a.day); get('toolAdDate').dispatchEvent(new Event('change', {bubbles:true})); return 'Converted to AD.'; });
    get('toolAdToBs').onclick = () => run(() => { const b = adToBs(...parse(get('toolAdDate').value, '-')); get('toolBsDate').value = formatBsDate(b.year,b.month,b.day); get('toolBsDate').dispatchEvent(new Event('change', {bubbles:true})); return 'Converted to BS.'; });
    get('calculateAge').onclick = () => run(() => {
        const [y,m,d] = parse(get('ageBirthDate').value, '/');
        const [ey,em,ed] = parse(get('ageAsOfDate').value, '/');
        const age = calculateBsAge({year:y,month:m,day:d}, {year:ey,month:em,day:ed});
        return `${age.years} years, ${age.months} months, ${age.days} days (${age.totalDays} days total).`;
    });
})();
