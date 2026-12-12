const assert = require('assert'), fs = require('fs');
const {JSDOM} = require('jsdom');
const {IDBFactory} = require('fake-indexeddb');
const html = fs.readFileSync('index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
const dom = new JSDOM(html,{runScripts:'dangerously',url:'https://example.test',pretendToBeVisual:true});
const w = dom.window; w.indexedDB = new IDBFactory(); w.alert = () => {}; w.confirm = () => true;
w.HTMLCanvasElement.prototype.getContext = function () { return {clearRect(){},canvas:this}; }; w.Chart = function(){this.destroy=()=>{}};
for (const path of ['conversion.js','db.js','utils.js','performance-optimizer.js','charts.js','budget.js','insurance.js','vehicle.js','subscription.js','custom.js','json-export.js','import-export.js','medicine-tracker.js','nepali-date-picker.js','date-tools.js','calendar-sync.js','app.js','notification.js']) {
    const script=w.document.createElement('script'); script.textContent=fs.readFileSync(path,'utf8');w.document.body.appendChild(script);
}
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function choose(action) { for(let i=0;i<100;i++){const button=w.document.querySelector(`[data-export="${action}"]`);if(button){button.click();return;}await wait(5);}throw new Error('Export dialog not shown'); }
(async()=>{
    await w.waitForDB(); await wait(30);
    assert(!w.document.getElementById('driveConnectBtn'));
    let calls=[];
    w.Capacitor={isNativePlatform:()=>true,nativePromise:async(plugin,method,options)=>{calls.push({plugin,method,options});return {};}};
    await w.enhancedNoteDB.add({id:1,title:'Private note',date_bs:'2080/01/01'});
    const run=async(fn,action='share')=>{const before=calls.length;const pending=fn();await choose(action);await pending;assert.equal(calls.length,before+1);const c=calls.at(-1);assert.equal(c.plugin,'JsonExport');assert.equal(c.method,action);assert.match(c.options.filename,/\.json$/);return JSON.parse(c.options.content);};
    let data=await run(()=>w.exportData('notes','json')); assert.equal(data.data.notes[0].title,'Private note');
    data=await run(()=>w.exportCalendarData('complete')); assert.equal(data.data.notes[0].title,'Private note');
    data=await run(()=>w.exportTrackerData('monthly')); assert(data.data.income);
    data=await run(()=>w.exportAllData('json'),'save'); assert.equal(data.format,'nepali-calendar-snapshot-v1');
    data=await run(()=>w.backupData(),'share'); assert.equal(data.format,'nepali-calendar-snapshot-v1');
    data=await run(()=>w.exportMedicineData('complete','json')); assert(data.medicines || data.data.medicines);
    const count=calls.length;let p=w.exportData('notes','json');await choose('cancel');await p;assert.equal(calls.length,count);
    w.Capacitor.nativePromise=async()=>{throw new Error('native failed')};
    p=w.exportJsonFile('{}','x.json');await choose('share');await assert.rejects(p,/native failed/);
    w.Capacitor.nativePromise=async()=>({cancelled:true}); p=w.exportJsonFile('{}','x.json');await choose('save');assert.equal(await p,'cancelled');
    delete w.Capacitor;
    let shared; w.navigator.canShare=opts=>opts.files[0].name==='test.json';w.navigator.share=async opts=>{shared=opts};
    p=w.exportJsonFile('{"ok":true}','test.json'); await choose('share'); assert.equal(await p,'share-opened');assert.equal(shared.files[0].type,'application/json');
    let written='',closed=false;w.showSaveFilePicker=async opts=>{assert.equal(opts.suggestedName,'test.json');return {createWritable:async()=>({write:async file=>{written=await new Promise((resolve,reject)=>{const r=new w.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(file)})},close:async()=>{closed=true}})}};
    p=w.exportJsonFile('{"ok":true}','test.json');await choose('save');assert.equal(await p,'saved');assert.equal(written,'{"ok":true}');assert(closed);
    w.navigator.canShare=()=>false;p=w.exportJsonFile('{}','test.json');await choose('share');await assert.rejects(p,/not supported/);
    const sms=fs.readFileSync('nepali_bank_sms_parser_mobile.html','utf8');assert.match(sms, /src="json-export.js"/);assert.match(sms,/return await exportJsonFile\(jsonString, filename\)/);
    const java=fs.readFileSync('android/app/src/main/java/com/santoshphuyala/nepalicalendar/JsonExportPlugin.java','utf8');assert.match(java,/Intent.ACTION_CREATE_DOCUMENT/);assert.match(java,/Intent.ACTION_SEND/);assert.match(java,/FLAG_GRANT_READ_URI_PERMISSION/);
    console.log('JSON exports route actual backup, calendar, tracker, notes and medicine data through share/save; cancellation and errors verified');dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});
