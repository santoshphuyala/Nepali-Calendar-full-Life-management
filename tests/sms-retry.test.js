const fs = require('fs'), vm = require('vm'), assert = require('assert');
const app = fs.readFileSync('app.js', 'utf8');
const body = app.slice(app.indexOf('async function processPendingSMSTransactions()'), app.indexOf('// Helper function to open SMS parser IndexedDB'));
let queue = JSON.stringify([{id:1},{id:2}]);
const ctx = {
 console: {error(){}}, localStorage: {getItem:()=>queue, setItem:(k,v)=>queue=v, removeItem:()=>queue=null},
 safeShowNotification(){}, showNotification(){}, openSMSParserDB:async()=>null,
 showSMSImportPreview:async()=>true, incomeDB:{getAll:async()=>[],add:async(t)=>{if(t.id===1) throw Error('failed')}},
 expenseDB:{getAll:async()=>[],add:async()=>{}}, convertSMSTransactionToTracker:async t=>t,
 createTransactionSignature:t=>String(t.id), determineTransactionType:async()=>true,
 updateSMSProcessButton(){}, renderCalendar(){}, updateMonthlySummary(){}, updateAllCharts(){}, currentView:'calendar', currentBsYear:2082,currentBsMonth:1
};
vm.createContext(ctx); vm.runInContext(body,ctx);
ctx.processPendingSMSTransactions().then(()=>{ assert.deepStrictEqual(JSON.parse(queue),[{id:1}]); console.log('SMS import retains failed pending transactions'); }).catch(e=>{console.error(e);process.exitCode=1});

// Date-only SMS data is converted without a timezone shift; Date objects are supported.
const conv = vm.createContext({Date});
vm.runInContext(fs.readFileSync('conversion.js', 'utf8'), conv);
vm.runInContext(app.slice(app.indexOf('function convertToBSDate(isoDate)'), app.indexOf('// Helper function to map bank transaction')), conv);
assert.equal(conv.convertToBSDate('2026-04-14'), '2083/01/01');
assert.equal(conv.convertToBSDate(new Date(2026, 3, 14, 12)), '2083/01/01');
assert.throws(() => conv.convertToBSDate('not-a-date'));
