/* JSON export: the user chooses a share target or a save destination. */
(function () {
    'use strict';
    function cancelled(error) { return error && (error.name === 'AbortError' || error.code === 'CANCELLED'); }
    function browserDownload(blob, name) {
        const url = URL.createObjectURL(blob), link = document.createElement('a');
        link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    async function perform(action, content, filename) {
        const cap = window.Capacitor;
        if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
            if (typeof cap.nativePromise !== 'function') throw new Error('Android file sharing is not available in this app version.');
            const result = await cap.nativePromise('JsonExport', action, {filename, content});
            return result && result.cancelled ? 'cancelled' : (action === 'share' ? 'share-opened' : 'saved');
        }
        const file = new File([content], filename, {type:'application/json'});
        if (action === 'share') {
            if (!navigator.share || !navigator.canShare || !navigator.canShare({files:[file]})) throw new Error('File sharing is not supported by this browser. Choose Save instead.');
            await navigator.share({files:[file], title:filename});
            return 'share-opened';
        }
        if (typeof window.showSaveFilePicker === 'function') {
            const handle = await window.showSaveFilePicker({suggestedName:filename, types:[{description:'JSON file', accept:{'application/json':['.json']}}]});
            const writable = await handle.createWritable();
            try { await writable.write(file); await writable.close(); } catch (error) { try { await writable.abort(); } catch (_) {} throw error; }
        } else browserDownload(file, filename);
        return 'saved';
    }
    window.exportJsonFile = function (content, filename) {
        if (typeof content !== 'string') throw new Error('JSON export requires text.');
        filename = String(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
        return new Promise((resolve, reject) => {
            const overlay = document.createElement('div'); overlay.className = 'json-export-overlay';
            overlay.innerHTML = '<div class="json-export-dialog" role="dialog" aria-modal="true" aria-labelledby="jsonExportTitle"><h2 id="jsonExportTitle">Export JSON</h2><p>This file may contain sensitive personal information. Choose where to send or save it.</p><div class="json-export-actions"><button type="button" data-export="share">Share file</button><button type="button" data-export="save">Save file</button><button type="button" data-export="cancel">Cancel</button></div><p class="json-export-help">Sharing options depend on installed apps. On some browsers, Save uses the default downloads folder.</p></div>';
            document.body.appendChild(overlay);
            const previousFocus = document.activeElement;
            const finish = () => { overlay.remove(); if (previousFocus && previousFocus.isConnected) previousFocus.focus(); };
            const cancel = () => { finish(); resolve('cancelled'); };
            overlay.addEventListener('keydown', event => {
                if (event.key === 'Escape') { event.preventDefault(); cancel(); }
                if (event.key === 'Tab') {
                    const buttons = Array.from(overlay.querySelectorAll('button:not(:disabled)'));
                    if (!buttons.length) return;
                    if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons[buttons.length - 1].focus(); }
                    else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) { event.preventDefault(); buttons[0].focus(); }
                }
            });
            overlay.querySelector('[data-export="cancel"]').addEventListener('click', cancel);
            for (const action of ['share','save']) overlay.querySelector(`[data-export="${action}"]`).addEventListener('click', () => {
                overlay.querySelectorAll('button').forEach(button => { button.disabled = true; });
                // Invoke immediately in the click handler to preserve browser user activation.
                perform(action, content, filename).then(result => { finish(); resolve(result); }, error => {
                    if (cancelled(error)) { finish(); resolve('cancelled'); }
                    else { finish(); reject(error); }
                });
            });
            overlay.querySelector('[data-export="share"]').focus();
        });
    };
    window.jsonExportMessage = result => result === 'saved' ? 'JSON file saved or download started.' : result === 'share-opened' ? 'Share sheet opened. Complete sharing in the selected app.' : '';
})();
