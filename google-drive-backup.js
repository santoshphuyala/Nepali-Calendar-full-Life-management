/* Optional Google Drive snapshots. OAuth tokens are held only in memory. */
(() => {
    'use strict';
    const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
    const API = 'https://www.googleapis.com/drive/v3/files';
    const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime';
    const CLIENT_KEY = 'googleDriveClientId';
    const CLOUD_FORMAT = 'nepali-calendar-drive-snapshot-v1';
    const SMS_STORES = {
        transactions: {key:'id', indexes:['type','bank','date','createdAt']},
        patterns: {key:'id', indexes:['name']},
        corrections: {key:'id', indexes:['usageCount']},
        security: {key:'key', indexes:[]},
        settings: {key:'key', indexes:[]}
    };
    let accessToken = null, expiresAt = 0, tokenClient = null, loadPromise = null;
    const el = id => document.getElementById(id);
    function status(text) { const node = el('driveBackupStatus'); if (node) node.textContent = text; }
    function connected() { return !!accessToken && Date.now() < expiresAt; }
    function updateControls() {
        const ready = connected();
        for (const id of ['driveBackupBtn','driveListBtn','driveDisconnectBtn']) if (el(id)) el(id).disabled = !ready;
    }
    function requireToken() {
        if (!connected()) { accessToken = null; updateControls(); throw new Error('Google Drive session expired. Connect again.'); }
        return accessToken;
    }
    async function driveFetch(url, options = {}) {
        const response = await fetch(url, {...options, headers:{...(options.headers || {}), Authorization:`Bearer ${requireToken()}`}});
        if (!response.ok) {
            if (response.status === 401) { accessToken = null; updateControls(); }
            throw new Error(`Google Drive request failed (HTTP ${response.status}). ${response.status === 401 ? 'Connect again.' : 'Check permissions, quota and connection.'}`);
        }
        return response;
    }
    function loadIdentity() {
        if (window.google?.accounts?.oauth2) return Promise.resolve();
        if (loadPromise) return loadPromise;
        loadPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client'; script.async = true;
            script.onload = () => window.google?.accounts?.oauth2 ? resolve() : reject(new Error('Google Identity did not initialize.'));
            script.onerror = () => { script.remove(); reject(new Error('Could not load Google sign-in. Check your connection or content blocker.')); };
            document.head.appendChild(script);
        }).catch(error => { loadPromise = null; throw error; });
        return loadPromise;
    }
    async function connect() {
        const clientId = el('driveClientId').value.trim();
        if (!/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(clientId)) throw new Error('Enter a valid Google OAuth web client ID.');
        localStorage.setItem(CLIENT_KEY, clientId);
        await loadIdentity();
        return new Promise((resolve, reject) => {
            tokenClient = google.accounts.oauth2.initTokenClient({
                client_id: clientId, scope: SCOPE,
                callback: result => {
                    if (result.error || !result.access_token) { reject(new Error('Google authorization was cancelled or denied.')); return; }
                    if (!String(result.scope || '').split(/\s+/).includes(SCOPE)) { reject(new Error('Google Drive app-data permission was not granted.')); return; }
                    accessToken = result.access_token;
                    expiresAt = Date.now() + Math.max(0, Number(result.expires_in || 0) - 30) * 1000;
                    updateControls(); resolve();
                },
                error_callback: result => reject(new Error(`Google sign-in failed (${result.type || 'popup error'}). Allow pop-ups and try again.`))
            });
            tokenClient.requestAccessToken({prompt:'consent'});
        });
    }
    // Encode SMS records as tagged JSON values so Date and undefined values round-trip.
    function encode(value, seen = new Set()) {
        if (value === undefined) return ['u'];
        if (value === null || typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return ['p', value];
        if (Object.prototype.toString.call(value) === '[object Date]') {
            if (!Number.isFinite(value.getTime())) throw new Error('SMS parser contains an invalid date.');
            return ['d', value.toISOString()];
        }
        if (typeof value !== 'object' || seen.has(value)) throw new Error('SMS parser contains unsupported or circular data; backup was not uploaded.');
        seen.add(value);
        let result;
        if (Array.isArray(value)) result = ['a', value.map(item => encode(item, seen))];
        else {
            if (Object.prototype.toString.call(value) !== '[object Object]') throw new Error('SMS parser contains unsupported data; backup was not uploaded.');
            result = ['o', Object.entries(value).map(([k,v]) => [k, encode(v, seen)])];
        }
        seen.delete(value); return result;
    }
    function decode(node, depth = 0) {
        if (depth > 100 || !Array.isArray(node) || typeof node[0] !== 'string') throw new Error('Invalid SMS parser backup.');
        if (node[0] === 'u' && node.length === 1) return undefined;
        if (node[0] === 'p' && node.length === 2 && (node[1] === null || typeof node[1] === 'string' || typeof node[1] === 'boolean' || (typeof node[1] === 'number' && Number.isFinite(node[1])))) return node[1];
        if (node[0] === 'd' && node.length === 2 && typeof node[1] === 'string') { const date = new Date(node[1]); if (Number.isFinite(date.getTime())) return date; }
        if (node[0] === 'a' && node.length === 2 && Array.isArray(node[1])) return node[1].map(item => decode(item, depth + 1));
        if (node[0] === 'o' && node.length === 2 && Array.isArray(node[1])) {
            const result = {};
            for (const pair of node[1]) {
                if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || Object.prototype.hasOwnProperty.call(result, pair[0])) throw new Error('Invalid SMS parser backup.');
                Object.defineProperty(result, pair[0], {value:decode(pair[1], depth + 1), enumerable:true, writable:true, configurable:true});
            }
            return result;
        }
        throw new Error('Invalid SMS parser backup.');
    }
    function openExistingSms() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open('SMSParserDB'); let absent = false, done = false;
            req.onupgradeneeded = event => { if (event.oldVersion === 0) { absent = true; req.transaction.abort(); } };
            req.onblocked = () => { done = true; reject(new Error('Close the SMS parser in other tabs and try again.')); };
            req.onerror = () => { if (done) return; if (absent) resolve(null); else reject(req.error || new Error('Unable to read SMS parser database.')); };
            req.onsuccess = () => { if (done) req.result.close(); else resolve(req.result); };
        });
    }
    async function captureSmsParser() {
        const sms = await openExistingSms();
        if (!sms) return {present:false};
        try {
            const names = Array.from(sms.objectStoreNames);
            if (names.some(name => !Object.prototype.hasOwnProperty.call(SMS_STORES, name))) throw new Error('SMS parser has unsupported stores; update the app before backing up.');
            if (!names.length) return {present:false};
            return await new Promise((resolve, reject) => {
                const tx = sms.transaction(names, 'readonly'), data = {};
                names.forEach(name => { const store = tx.objectStore(name); if (store.keyPath !== SMS_STORES[name].key) { tx.abort(); return; } const req = store.getAll(); req.onsuccess = () => { data[name] = req.result; }; });
                tx.oncomplete = () => { try { resolve({present:true, data:encode(data)}); } catch (error) { reject(error); } };
                tx.onerror = tx.onabort = () => reject(tx.error || new Error('Could not read SMS parser data.'));
            });
        } finally { sms.close(); }
    }
    function validateSms(snapshot) {
        if (!snapshot || typeof snapshot.present !== 'boolean') throw new Error('Backup is missing SMS parser information.');
        if (!snapshot.present) return null;
        const data = decode(snapshot.data);
        if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.keys(data).length) throw new Error('Invalid SMS parser backup.');
        for (const [name, records] of Object.entries(data)) {
            if (!Object.prototype.hasOwnProperty.call(SMS_STORES, name) || !Array.isArray(records)) throw new Error('Unsupported SMS parser backup.');
            const keys = new Set();
            for (const record of records) {
                const key = record && record[SMS_STORES[name].key];
                if ((typeof key !== 'string' && !(typeof key === 'number' && Number.isFinite(key))) || keys.has(`${typeof key}:${key}`)) throw new Error(`Invalid or duplicate SMS parser key in ${name}.`);
                keys.add(`${typeof key}:${key}`);
            }
        }
        return data;
    }
    async function openSmsForRestore() {
        const existing = await openExistingSms();
        if (existing) return existing;
        return new Promise((resolve, reject) => {
            const req = indexedDB.open('SMSParserDB', 2); let done = false;
            req.onupgradeneeded = () => {
                const db = req.result;
                for (const [name, schema] of Object.entries(SMS_STORES)) {
                    if (!db.objectStoreNames.contains(name)) { const store = db.createObjectStore(name, {keyPath:schema.key}); schema.indexes.forEach(key => store.createIndex(key,key)); }
                }
            };
            req.onblocked = () => { done = true; reject(new Error('Close the SMS parser in other tabs before restoring.')); };
            req.onerror = () => { if (!done) reject(req.error || new Error('Could not create SMS parser database.')); };
            req.onsuccess = () => { if (done) req.result.close(); else resolve(req.result); };
        });
    }
    async function restoreCloudSnapshot(snapshot) {
        if (!snapshot || snapshot.cloudFormat !== CLOUD_FORMAT || !isFullBackup(snapshot.main) || snapshot.main.format !== BACKUP_FORMAT) throw new Error('This is not a compatible Google Drive backup.');
        const smsData = validateSms(snapshot.smsParser);
        const sms = smsData ? await openSmsForRestore() : await openExistingSms();
        try {
            const names = sms ? Array.from(sms.objectStoreNames) : [];
            if (sms && (names.some(name => !Object.prototype.hasOwnProperty.call(SMS_STORES, name)) || (smsData && Object.keys(smsData).some(name => !sms.objectStoreNames.contains(name))))) throw new Error('This device has an incompatible SMS parser database. Main app data was not changed.');
            if (sms && names.length) {
                const check = sms.transaction(names, 'readonly');
                if (names.some(name => check.objectStore(name).keyPath !== SMS_STORES[name].key)) throw new Error('Incompatible SMS parser store. Main app data was not changed.');
            }
            await restoreFullBackup(snapshot.main);
            if (sms && names.length) {
                try {
                    await new Promise((resolve, reject) => {
                        const tx = sms.transaction(names,'readwrite'); let failure;
                        try { names.forEach(name => { const store = tx.objectStore(name); if (store.keyPath !== SMS_STORES[name].key) throw new Error('Incompatible SMS parser store.'); store.clear(); (smsData?.[name] || []).forEach(record => store.add(record)); }); }
                        catch (error) { failure = error; tx.abort(); }
                        tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(failure || tx.error || new Error('SMS parser restore failed.'));
                    });
                } catch (error) { throw new Error('Main app data was restored, but SMS parser data was not: ' + error.message); }
            }
        } finally { if (sms) sms.close(); }
    }
    async function makeCloudSnapshot() {
        const main = await createFullBackup();
        const smsParser = await captureSmsParser();
        return {cloudFormat:CLOUD_FORMAT, createdAt:new Date().toISOString(), main, smsParser};
    }
    async function uploadSnapshot(snapshot) {
        const stamp = snapshot.createdAt.replace(/[:.]/g, '-');
        const name = `nepali-calendar-backup-${stamp}.json`;
        const metadata = {name, mimeType:'application/json', parents:['appDataFolder'], appProperties:{kind:'nepali-calendar-backup', format:'1'}};
        const boundary = `nepali_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`, JSON.stringify(metadata), `\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`, JSON.stringify(snapshot), `\r\n--${boundary}--\r\n`], {type:`multipart/related; boundary=${boundary}`});
        return (await driveFetch(UPLOAD, {method:'POST', headers:{'Content-Type':`multipart/related; boundary=${boundary}`}, body})).json();
    }
    async function listSnapshots() {
        const query = new URLSearchParams({spaces:'appDataFolder', q:"trashed = false and appProperties has { key='kind' and value='nepali-calendar-backup' }", fields:'nextPageToken,files(id,name,createdTime,size)', orderBy:'createdTime desc', pageSize:'100'});
        const files = []; let pageToken;
        do {
            if (pageToken) query.set('pageToken', pageToken);
            const result = await (await driveFetch(`${API}?${query}`)).json();
            if (!Array.isArray(result.files)) throw new Error('Invalid backup list returned by Google Drive.');
            files.push(...result.files); pageToken = result.nextPageToken;
        } while (pageToken);
        return {files};
    }
    function renderList(result) {
        const list = el('driveBackupList'); list.replaceChildren();
        if (!result.files.length) { list.textContent = 'No backups found in this app’s Drive data.'; return; }
        result.files.forEach(file => {
            if (typeof file.id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(file.id)) return;
            const row = document.createElement('div'); row.className = 'drive-backup-row';
            const label = document.createElement('span');
            const date = new Date(file.createdTime);
            label.textContent = `${Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleString()} · ${String(file.name || 'JSON backup')}`;
            const button = document.createElement('button'); button.type = 'button'; button.className = 'btn-secondary'; button.textContent = 'Restore';
            button.addEventListener('click', async () => {
                if (!confirm('Restore this Google Drive snapshot? It replaces current main app data and settings, and replaces SMS parser data (including clearing it if absent from the snapshot) without adding duplicates. The two databases restore separately; a failure may leave a partial restore. Close other app tabs and make a fresh backup first.')) return;
                button.disabled = true; status('Downloading and validating backup…');
                try {
                    const snapshot = await (await driveFetch(`${API}/${encodeURIComponent(file.id)}?alt=media`)).json();
                    status('Restoring backup…'); await restoreCloudSnapshot(snapshot);
                    status('Backup restored. Reloading…');
                    window.location.reload();
                } catch (error) { status('Restore failed: ' + error.message); button.disabled = false; }
            });
            row.append(label, button); list.appendChild(row);
        });
    }
    function init() {
        if (!el('driveConnectBtn')) return;
        try { el('driveClientId').value = localStorage.getItem(CLIENT_KEY) || ''; } catch (_) {}
        el('driveClientId').addEventListener('input', () => { accessToken = null; expiresAt = 0; el('driveBackupList').replaceChildren(); updateControls(); status('Client ID changed. Connect again.'); });
        el('driveConnectBtn').addEventListener('click', async () => {
            accessToken = null; expiresAt = 0; el('driveBackupList').replaceChildren(); updateControls();
            const button = el('driveConnectBtn'); button.disabled = true; status('Connecting to Google Drive…');
            try { await connect(); status('Connected. Only this app’s private Drive data is accessible.'); }
            catch (error) { status(error.message); }
            finally { button.disabled = false; updateControls(); }
        });
        el('driveBackupBtn').addEventListener('click', async () => {
            const button = el('driveBackupBtn'); button.disabled = true; status('Creating a complete snapshot. Close other app tabs for a consistent backup…');
            try { const snapshot = await makeCloudSnapshot(); const file = await uploadSnapshot(snapshot); status(`Backup saved to Google Drive: ${file.name || 'dated JSON snapshot'}.`); }
            catch (error) { status('Backup failed: ' + error.message); }
            finally { updateControls(); }
        });
        el('driveListBtn').addEventListener('click', async () => {
            const button = el('driveListBtn'); button.disabled = true; status('Looking for Google Drive backups…');
            try { const result = await listSnapshots(); renderList(result); status('Choose a dated backup to restore.'); }
            catch (error) { status('Could not list backups: ' + error.message); }
            finally { updateControls(); }
        });
        el('driveDisconnectBtn').addEventListener('click', () => {
            // End this in-memory session without revoking the user's Google permission.
            accessToken = null; expiresAt = 0; tokenClient = null; el('driveBackupList').replaceChildren(); updateControls(); status('Disconnected on this device. No token was stored.');
        });
        updateControls();
    }
    // Expose deterministic backup helpers for testing and local diagnostics, not OAuth tokens.
    window.googleDriveBackup = {makeCloudSnapshot, restoreCloudSnapshot, captureSmsParser};
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
