/** Third-party calendar metadata. Not an official holiday publication. */
const CALENDAR_SOURCE_URL = 'https://raw.githubusercontent.com/S4NKALP/nepali-calendar-api/main/data';
const CALENDAR_API_URL = 'https://api.github.com/repos/S4NKALP/nepali-calendar-api/contents/data';

function parseSourceNumber(value) {
    if (typeof value !== 'string' && typeof value !== 'number') return NaN;
    const text = String(value).trim().replace(/[०-९]/g, c => String(c.charCodeAt(0) - 0x0966));
    return /^\d+$/.test(text) ? Number(text) : NaN;
}

// The upstream grid can place its last date before day 1: use n, not grid order or d.
function normalizeSourceYear(year, months) {
    if (!Number.isInteger(year) || year < BS_MIN_YEAR || year > BS_MAX_YEAR || !Array.isArray(months) || months.length !== 12) throw new Error('Invalid year or incomplete source response.');
    const records = [];
    for (let m = 1; m <= 12; m++) {
        const payload = months[m - 1];
        if (!payload || !Array.isArray(payload.days)) throw new Error(`Source month ${m} has an invalid format.`);
        const seen = new Set();
        for (const row of payload.days) {
            if (!row || row.n === '' || row.n == null) continue; // empty calendar grid cells
            const day = parseSourceNumber(row.n);
            if (!isValidBsDate(year, m, day) || seen.has(day)) throw new Error(`Source dates for ${year}/${m} do not match this calendar.`);
            if (typeof row.t !== 'string' || typeof row.f !== 'string' || typeof row.h !== 'boolean') throw new Error(`Source metadata for ${year}/${m}/${day} is invalid.`);
            const ad = bsToAd(year, m, day);
            if (parseSourceNumber(row.e) !== ad.day || parseSourceNumber(row.d) !== ad.date.getDay() + 1) throw new Error(`Source date ${year}/${m}/${day} does not match BS/AD conversion.`);
            seen.add(day);
            records.push({date_bs: formatBsDate(year, m, day), bsYear: year, tithi: row.t.trim(), festival: row.f.trim(), holidayFlag: row.h});
        }
        if (seen.size !== getDaysInBSMonth(year, m)) throw new Error(`Source month ${year}/${m} is incomplete. Existing data was kept.`);
    }
    if (!records.some(r => r.tithi || r.festival || (r.holidayFlag && bsToAd(...r.date_bs.split('/').map(Number)).date.getDay() !== 6))) throw new Error(`Tithi and festival data for BS ${year} has not been published by the source yet. Existing data was kept.`);
    return records;
}

async function syncCalendarYear(year, fetcher = fetch) {
    if (!Number.isInteger(year) || year < BS_MIN_YEAR || year > BS_MAX_YEAR) throw new Error(`Enter a BS year between ${BS_MIN_YEAR} and ${BS_MAX_YEAR}.`);
    await waitForDB();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    let months;
    try {
        const responses = await Promise.all(Array.from({length: 12}, async (_, i) => {
            const path = `${year}/${i + 1}.json`;
            try {
                const response = await fetcher(`${CALENDAR_SOURCE_URL}/${path}`, {cache: 'no-store', signal: controller.signal});
                if (response.ok || response.status === 404) return response;
            } catch (error) { if (controller.signal.aborted) throw error; }
            // GitHub's content API is a fallback when the raw host is blocked.
            return fetcher(`${CALENDAR_API_URL}/${path}`, {cache: 'no-store', signal: controller.signal, headers: {Accept: 'application/vnd.github.raw+json'}});
        }));
        months = await Promise.all(responses.map((response, i) => {
            if (!response.ok) throw new Error(`Could not download BS ${year}, month ${i + 1} (HTTP ${response.status}). Existing data was kept.`);
            return response.json();
        }));
    } finally { clearTimeout(timeout); }
    const records = normalizeSourceYear(year, months);
    const syncedAt = new Date().toISOString();
    const metadata = {bsYear: year, syncedAt, days: records.length, tithiDays: records.filter(r => r.tithi).length, festivalDays: records.filter(r => r.festival).length};
    // Fetch and validate the whole year before one atomic transaction. Personal holidays are untouched.
    await new Promise((resolve, reject) => {
        const tx = db.transaction(['calendarSourceDays', 'calendarSourceSync'], 'readwrite');
        const store = tx.objectStore('calendarSourceDays');
        let failure;
        const existing = store.index('bsYear').getAll(year);
        existing.onsuccess = () => {
            const oldDays = new Map(existing.result.map(day => [day.date_bs, day]));
            // A partially published update must not silently erase previously saved details.
            if (records.some(day => {
                const old = oldDays.get(day.date_bs);
                return old && ((old.tithi && !day.tithi) || (old.festival && !day.festival));
            })) {
                failure = new Error('The source update is missing previously saved tithi or festival text. Existing data was kept.');
                tx.abort();
                return;
            }
            records.forEach(record => store.put(record));
            tx.objectStore('calendarSourceSync').put(metadata);
        };
        tx.oncomplete = resolve;
        tx.onabort = tx.onerror = () => reject(failure || tx.error || new Error('Could not save calendar data. Existing data was kept.'));
    });
    return metadata;
}

async function getSourceCalendarDay(date) {
    return (await enhancedCalendarSourceDB.get(date)) || null;
}
async function getSourceCalendarYear(year) {
    return await enhancedCalendarSourceDB.getByIndex('bsYear', year);
}
function sourceDayHTML(day) {
    if (!day) return '';
    const details = [];
    if (day.tithi) details.push(`<div><strong>Tithi:</strong> ${escapeHtml(day.tithi)}</div>`);
    if (day.festival) details.push(`<div><strong>Festival / observance:</strong> ${escapeHtml(day.festival)}</div>`);
    if (day.holidayFlag) details.push('<div><strong>Source holiday flag</strong> (may include Saturdays or local observances; not official)</div>');
    return details.length ? `<div class="source-day-detail"><h4>🌙 Calendar source</h4>${details.join('')}</div>` : '';
}

function initCalendarSync() {
    const input = document.getElementById('calendarSyncYear');
    const button = document.getElementById('calendarSyncButton');
    const status = document.getElementById('calendarSyncStatus');
    if (!input || !button || !status) return;
    input.value = getCurrentNepaliDate().year;
    async function showSaved() {
        const year = Number(input.value);
        try {
            const saved = await enhancedCalendarSyncDB.get(year);
            if (Number(input.value) !== year) return;
            status.textContent = saved ? `BS ${year}: saved on this browser ${new Date(saved.syncedAt).toLocaleString()} · ${saved.tithiDays} days with tithi, ${saved.festivalDays} with festival text.` : `BS ${year}: not synced on this browser.`;
        } catch (_) { status.textContent = 'Could not read sync status from this browser.'; }
    }
    input.addEventListener('change', showSaved);
    button.addEventListener('click', async () => {
        const year = Number(input.value);
        button.disabled = true;
        status.textContent = `Syncing BS ${year}…`;
        try {
            const result = await syncCalendarYear(year);
            if (Number(input.value) === year) status.textContent = `BS ${year} saved offline: ${result.tithiDays} days with tithi and ${result.festivalDays} with festival text${result.tithiDays < result.days ? ' (some tithi data is missing at the source)' : ''}.`;
            // Saving has already succeeded; a rendering problem must not be reported as a sync failure.
            try {
                if (typeof renderCalendar === 'function') renderCalendar();
                if (typeof currentCalendarView !== 'undefined') {
                    if (currentCalendarView === 'year') await renderYearView();
                    if (currentCalendarView === 'day') await renderDayView();
                    if (currentCalendarView === 'week') await renderWeekView();
                }
            } catch (renderError) { console.error('Calendar refresh failed after sync:', renderError); }
        } catch (error) {
            status.textContent = `Sync failed: ${error.message}. Check your connection or try again later.`;
        } finally { button.disabled = false; }
    });
    showSaved();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initCalendarSync);
else initCalendarSync();
