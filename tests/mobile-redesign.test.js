const fs = require('fs'), assert = require('assert');
const {JSDOM} = require('jsdom'), {indexedDB} = require('fake-indexeddb');
const html = fs.readFileSync('index.html', 'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const dom = new JSDOM(html, {runScripts:'dangerously', url:'https://example.test', pretendToBeVisual:true});
const w = dom.window; w.indexedDB = indexedDB;
w.HTMLCanvasElement.prototype.getContext = function () { return {clearRect(){}, canvas:this}; };
w.Chart = function () { this.destroy = () => {}; };
w.alert = () => {}; w.confirm = () => false;
for (const path of ['conversion.js','db.js','utils.js','performance-optimizer.js','charts.js','budget.js','insurance.js','vehicle.js','subscription.js','custom.js','import-export.js','medicine-tracker.js','nepali-date-picker.js','date-tools.js','calendar-sync.js','app.js','notification.js']) {
    const script = w.document.createElement('script'); script.textContent = fs.readFileSync(path, 'utf8'); w.document.body.appendChild(script);
}
const pause = () => new Promise(resolve => w.setTimeout(resolve, 40));
(async () => {
    await w.waitForDB(); await pause();
    const today = w.getCurrentNepaliDate();
    const bsDate = w.formatBsDate(today.year, today.month, today.day);
    const month = bsDate.slice(0, 7);
    await w.enhancedBudgetDB.add({month, category:'Food', amount:5000});
    await w.enhancedExpenseDB.add({date_bs:bsDate, category:'Food', amount:500, currency:'NPR'});
    await w.updateBudgetOverview(today.year, today.month);
    assert.equal(w.document.getElementById('budgetSpent').textContent, 'Rs. 500');
    assert.equal(w.document.getElementById('budgetTotal').textContent, 'Rs. 5,000');
    assert.equal(w.document.getElementById('trackerBudgetTotal').textContent, 'Rs. 5,000');
    assert.equal(w.document.getElementById('trackerBudgetPercentage').textContent, '10.0%');
    await w.switchView('financial');
    assert.match(w.document.getElementById('billsList').textContent, /No bills found/);
    const ids = Array.from(w.document.querySelectorAll('[id]'), el => el.id);
    assert.equal(new Set(ids).size, ids.length, 'page has no duplicate IDs');
    for (const [view, button, panel, hidden] of [
        ['financialView','goals','goalsModule','billsModule'],
        ['assetsView','vehicles','vehiclesModule','insuranceModule'],
        ['trackerView','budget','budgetModule','transactionsModule'],
        ['medicineView','family','familyModule','medicinesModule']
    ]) {
        const root = w.document.getElementById(view);
        root.querySelector(`[data-module="${button}"]`).click(); await pause();
        assert(w.document.getElementById(panel).classList.contains('active'), `${panel} selected`);
        assert(!w.document.getElementById(hidden).classList.contains('active'), `${hidden} deselected`);
        assert(root.querySelector(`[data-module="${button}"]`).classList.contains('active'));
    }
    const fab = w.document.getElementById('fab'), fabButton = fab.querySelector('.fab-button');
    assert.equal(fabButton.getAttribute('aria-expanded'), 'false');
    fabButton.click();
    assert(fab.classList.contains('active'));
    assert.equal(fabButton.getAttribute('aria-expanded'), 'true');
    w.document.body.click();
    assert(!fab.classList.contains('active'));
    assert.equal(fabButton.getAttribute('aria-expanded'), 'false');
    const css = fs.readFileSync('style.css','utf8');
    assert.match(css, /\.fab-menu\s*\{[^}]*width:\s*max-content;[^}]*max-width:/);
    assert.match(css, /\.fab-item\s*\{[^}]*width:\s*100%;[^}]*min-height:\s*44px/);
    assert.match(css, /nav\.nav-tabs\s*\{[^}]*grid-template-columns:\s*repeat\(3/);
    assert.match(css, /\.finance-module:not\(\.active\).*\.financial-module:not\(\.active\)/);
    assert.equal(w.document.querySelectorAll('nav.nav-tabs > .nav-tab').length, 8);
    const toolsNav = w.document.querySelector('[data-view="dateTools"]');
    assert.equal(toolsNav.nextElementSibling.dataset.view, 'settings');
    assert(!w.document.querySelector('#calendarView #toolBsDate'));
    toolsNav.click(); await pause();
    assert(w.document.getElementById('dateToolsView').classList.contains('active'));
    assert.equal(toolsNav.getAttribute('aria-current'), 'page');
    w.document.getElementById('toolBsDate').value = '2080/01/01';
    w.document.getElementById('toolBsToAd').click();
    assert.equal(w.document.getElementById('toolAdDate').value, '2023-04-14');
    w.document.getElementById('ageBirthDate').value = '2080/01/01';
    w.document.getElementById('ageAsOfDate').value = '2081/01/01';
    w.document.getElementById('calculateAge').click();
    assert.match(w.document.getElementById('dateToolResult').textContent, /^1 years, 0 months, 0 days/);
    console.log('Module switching and responsive navigation rules verified');
    dom.window.close();
})().catch(error => {console.error(error); dom.window.close(); process.exitCode = 1;});
