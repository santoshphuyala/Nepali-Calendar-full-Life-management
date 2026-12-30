/**
 * Verifies the NotificationManager bug fixes and the Android lock-screen
 * bridge:
 *   - single, correct init() (the old duplicate init referenced missing helpers)
 *   - showNotification() exists on the public API (insurance.js depends on it)
 *   - native bridge calls: permission request, lock-screen BS+AD date card,
 *     reminders posted with lock-screen visibility, daily 8:00 alarm with the
 *     BS calendar table handed to Android
 *   - non-native (browser) fallback stays silent and returns false
 */
const assert = require('assert'), fs = require('fs');
const {JSDOM} = require('jsdom');
const {IDBFactory} = require('fake-indexeddb');
const html = fs.readFileSync('index.html', 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const dom = new JSDOM(html, {runScripts: 'dangerously', url: 'https://example.test', pretendToBeVisual: true});
const w = dom.window; w.indexedDB = new IDBFactory(); w.alert = () => {}; w.confirm = () => true;

const calls = [];
let nativeOn = true;
w.Capacitor = {
    isNativePlatform: () => nativeOn,
    nativePromise: async (plugin, method, options) => {
        calls.push({plugin, method, options: options || {}});
        return {granted: true, shown: true, scheduled: true, exact: true};
    },
};

for (const path of ['conversion.js', 'db.js', 'utils.js', 'notification.js']) {
    const script = w.document.createElement('script');
    script.textContent = fs.readFileSync(path, 'utf8');
    w.document.body.appendChild(script);
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
    await w.waitForDB(); await wait(20);
    const NM = w.NotificationManager;
    assert(NM, 'NotificationManager is exposed');

    // Public API surface (regression: insurance.js calls showNotification)
    for (const fn of ['init', 'showNotification', 'updateLockScreenDate',
                      'scheduleNativeDailyReminder', 'requestNativePermission', 'cleanup']) {
        assert.equal(typeof NM[fn], 'function', `public API has ${fn}`);
    }

    // init() must be safe to call repeatedly (previously declared twice, with
    // the first copy referencing non-existent helpers)
    NM.init(); NM.init(); await wait(30);

    // Android init → lock-screen "today" card (BS + AD) + daily alarm
    const today = w.getCurrentNepaliDate();
    const bsExpected = w.formatBsDate(today.year, today.month, today.day);
    const dateCall = calls.find(c => c.plugin === 'LockScreenNotification' && c.method === 'showToday');
    assert(dateCall, 'init posts the lock-screen date card');
    assert.match(dateCall.options.bsDate, /^\d{4}\/\d{2}\/\d{2}$/);
    assert.equal(dateCall.options.bsDate, bsExpected);
    assert(dateCall.options.monthName && dateCall.options.monthName.length > 0, 'BS month name included');
    assert(dateCall.options.adDate && dateCall.options.adDate.length > 5, 'AD date included');

    const sched = calls.find(c => c.plugin === 'LockScreenNotification' && c.method === 'scheduleDaily');
    assert(sched, 'init schedules the native daily alarm');
    assert.equal(sched.options.hour, 8);
    assert.equal(sched.options.minute, 0);
    const table = JSON.parse(sched.options.bsCalendarData);
    assert(table['2082'] && table['2199'], 'BS calendar table handed to Android');

    // Explicit reschedule with custom time
    assert.equal(await NM.scheduleNativeDailyReminder(7, 30), true);
    assert.equal(calls.at(-1).method, 'scheduleDaily');
    assert.equal(calls.at(-1).options.hour, 7);
    assert.equal(calls.at(-1).options.minute, 30);

    // Permission request + reminder path
    assert.equal(await NM.requestNativePermission(), true);
    NM.showNotification('Test reminder', 'Body text', 'warning');
    await wait(10);
    const reminder = calls.filter(c => c.method === 'showReminder').at(-1);
    assert(reminder, 'showNotification posts a native reminder');
    assert.equal(reminder.options.title, 'Test reminder');
    assert.equal(reminder.options.body, 'Body text');
    assert(NM.getInbox().some(n => n.title === 'Test reminder'), 'inbox entry added');
    assert.equal(await NM.updateLockScreenDate(), true);
    assert.equal(NM.isNative(), true);

    // Non-native (plain browser) fallback: silent, no crash, false results
    nativeOn = false;
    assert.equal(NM.isNative(), false);
    assert.equal(await NM.updateLockScreenDate(), false);
    assert.equal(await NM.requestNativePermission(), false);

    // Let pending init timers flush, then stop the scheduler so node can exit
    await wait(2300);
    NM.cleanup(); await wait(20);
    console.log('Notification lock-screen bridge, permissions and scheduler verified');
    process.exit(process.exitCode || 0);
})().catch(error => {
    console.error(error);
    try { w.NotificationManager.cleanup(); } catch (_) {}
    process.exit(1);
});
