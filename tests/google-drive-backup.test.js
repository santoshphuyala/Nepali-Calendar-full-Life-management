const assert = require('assert'), fs = require('fs');
const {JSDOM, VirtualConsole} = require('jsdom');
const {IDBFactory} = require('fake-indexeddb');
const html = fs.readFileSync('index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
const virtualConsole = new VirtualConsole();
virtualConsole.on('jsdomError', error => { if (!/Not implemented: navigation/.test(error.message)) console.error(error); });
const dom = new JSDOM(html,{url:'https://calendar.example',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole});
const w = dom.window; w.indexedDB = new IDBFactory(); w.Blob = Blob;
for (const path of ['conversion.js','utils.js','db.js','import-export.js','google-drive-backup.js']) {
    const script = w.document.createElement('script'); script.textContent = fs.readFileSync(path,'utf8'); w.document.body.appendChild(script);
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
function smsDB() {
    return new Promise((resolve,reject) => {
        const req=w.indexedDB.open('SMSParserDB',2);
        req.onupgradeneeded=()=>{
            const db=req.result;
            for(const [name,key] of [['transactions','id'],['patterns','id'],['corrections','id'],['security','key'],['settings','key']]) db.createObjectStore(name,{keyPath:key});
        };
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
}
function operation(db, name, mode, fn) { return new Promise((resolve,reject)=>{const tx=db.transaction(name,mode); let result; const r=fn(tx.objectStore(name)); if(r)r.onsuccess=()=>{result=r.result};tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error)}); }
(async()=>{
    await w.waitForDB(); await wait(20);
    for(const name of ['calendar','tracker','financial','assets','notes','medicine']) {
        const view=w.document.getElementById(name+'View'), block=w.document.getElementById(name+'ExportBtn').closest('.data-transfer');
        assert.equal(view.lastElementChild,block, `${name} controls at bottom`);
        assert(block.contains(w.document.getElementById(name+'ImportBtn')));
    }
    assert.equal((await w.googleDriveBackup.captureSmsParser()).present,false);
    let sms=await smsDB();
    await operation(sms,'transactions','readwrite',store=>store.add({id:'t1',rawSMS:'sensitive, data',date:new Date('2026-04-14T12:00:00Z')}));
    await operation(sms,'security','readwrite',store=>store.add({key:'pin',value:'hash'})); sms.close();
    await w.enhancedVehicleDB.add({id:42,name:'Vehicle'});
    const snapshot = JSON.parse(JSON.stringify(await w.googleDriveBackup.makeCloudSnapshot()));
    assert.equal(snapshot.smsParser.present,true);
    sms=await smsDB(); await operation(sms,'transactions','readwrite',s=>s.add({id:'t2'})); sms.close();
    await w.enhancedVehicleDB.add({id:43,name:'New'});
    await w.googleDriveBackup.restoreCloudSnapshot(snapshot);
    await w.googleDriveBackup.restoreCloudSnapshot(snapshot);
    assert.equal((await w.enhancedVehicleDB.getAll()).length,1);
    sms=await smsDB(); const rows=await operation(sms,'transactions','readonly',s=>s.getAll());
    assert.equal(rows.length,1);assert.equal(rows[0].id,'t1');assert(rows[0].date instanceof Date);assert.equal(rows[0].date.toISOString(),'2026-04-14T12:00:00.000Z');sms.close();
    const bad=JSON.parse(JSON.stringify(snapshot));
    const txEntry=bad.smsParser.data[1].find(([name])=>name==='transactions');txEntry[1][1].push(txEntry[1][1][0]);
    await w.enhancedVehicleDB.add({id:44,name:'Keep'});
    await assert.rejects(w.googleDriveBackup.restoreCloudSnapshot(bad),/duplicate/);
    assert(await w.enhancedVehicleDB.get(44),'invalid SMS data cannot overwrite main DB');
    let calls=[];
    w.google={accounts:{oauth2:{initTokenClient(config){return {requestAccessToken(){config.callback({access_token:'test-secret',expires_in:3600,scope:'https://www.googleapis.com/auth/drive.appdata'})}}}}}};
    w.fetch=async (url, options)=>{calls.push({url,options});return {ok:true,json:async()=>url.includes('/upload/')?{name:'dated.json'}:{files:[]}}};
    w.document.getElementById('driveClientId').value='test.apps.googleusercontent.com';
    w.document.getElementById('driveConnectBtn').click(); await wait(30);
    assert(!w.document.getElementById('driveBackupBtn').disabled);
    w.document.getElementById('driveBackupBtn').click();
    for(let i=0;i<100&&!calls.length;i++)await wait(10);
    assert(calls.length); assert.match(calls[0].url,/uploadType=multipart/);
    assert.equal(calls[0].options.headers.Authorization,'Bearer test-secret');
    const body=await calls[0].options.body.text();assert(body.includes('appDataFolder'));assert(body.includes('nepali-calendar-drive-snapshot-v1'));assert(body.includes('sensitive, data'));
    assert(!Object.values(w.localStorage).includes('test-secret'),'token is never stored');
    w.fetch=async (url,options)=>{
        calls.push({url,options});
        if (url.includes('alt=media')) return {ok:true,json:async()=>snapshot};
        if (url.includes('pageToken=')) return {ok:true,json:async()=>({files:[{id:'file2',name:'second.json',createdTime:'2026-04-15T00:00:00Z'}]})};
        return {ok:true,json:async()=>({files:[{id:'file1',name:'first.json',createdTime:'2026-04-14T00:00:00Z'}],nextPageToken:'next'})};
    };
    w.document.getElementById('driveListBtn').click(); await wait(30);
    assert(calls.some(c=>c.url.includes('spaces=appDataFolder')));
    const restoreButtons = w.document.querySelectorAll('#driveBackupList button');
    assert.equal(restoreButtons.length,2,'pagination includes older backups');
    w.confirm=()=>false; restoreButtons[0].click(); await wait(10);
    assert(!calls.some(c=>c.url.includes('alt=media')),'cancel does not download');
    w.confirm=()=>true; restoreButtons[0].click(); await wait(100);
    assert(calls.some(c=>c.url.includes('file1?alt=media')),'selected snapshot downloaded');
    assert.equal((await w.enhancedVehicleDB.getAll()).length,1,'downloaded backup replaced current data');
    w.fetch=async()=>({ok:false,status:401});
    w.document.getElementById('driveListBtn').click(); await wait(20);
    assert.match(w.document.getElementById('driveBackupStatus').textContent,/401/);
    assert(w.document.getElementById('driveBackupBtn').disabled,'expired token disconnects');
    console.log('Drive OAuth mock, complete SMS snapshot, replacement restore, duplicate prevention and transfer layout verified');
    dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});
