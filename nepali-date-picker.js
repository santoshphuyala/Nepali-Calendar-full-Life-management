/**
 * Nepali BS Date Picker Component
 * Provides a calendar interface for selecting Nepali Bikram Sambat dates
 */

class NepaliDatePicker {
    constructor(inputElement, options = {}) {
        if (inputElement._nepaliPicker) return inputElement._nepaliPicker;
        this.input = inputElement;
        inputElement._nepaliPicker = this;
        inputElement.setAttribute('data-nepali-picker', 'true');
        this.options = {
            format: 'YYYY/MM/DD',
            showWeekDays: true,
            showTodayButton: true,
            ...options
        };
        
        this.currentDate = getCurrentNepaliDate();
        this.selectedDate = null;
        this.isOpen = false;
        
        this.init();
    }
    
    init() {
        this.createDatePicker();
        this.bindEvents();
        this.syncFromInput();
        if (this.options.format !== 'YYYY/MM') this.addCalendarToggle();
    }
    
    createDatePicker() {
        // Create date picker container
        this.picker = document.createElement('div');
        this.picker.className = 'nepali-date-picker';
        this.picker.style.cssText = `
            position: absolute;
            background: white;
            border: 1px solid #ddd;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            padding: 16px;
            z-index: 10000;
            width: min(320px, calc(100vw - 16px));
            min-width: 0;
            font-family: inherit;
            display: none;
        `;
        
        // Create header with month/year navigation
        this.createHeader();
        
        // Create calendar grid
        this.createCalendarGrid();
        
        // Create footer with action buttons
        this.createFooter();
        
        document.body.appendChild(this.picker);
    }
    
    createHeader() {
        const header = document.createElement('div');
        header.className = 'date-picker-header';
        header.style.cssText = `
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 16px;
            padding-bottom: 12px;
            border-bottom: 1px solid #eee;
        `;
        
        // Previous month button
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.innerHTML = '‹';
        prevBtn.style.cssText = `
            background: none;
            border: none;
            font-size: 18px;
            cursor: pointer;
            padding: 4px 8px;
            border-radius: 4px;
            color: #666;
        `;
        prevBtn.onmouseover = () => prevBtn.style.backgroundColor = '#f0f0f0';
        prevBtn.onmouseout = () => prevBtn.style.backgroundColor = 'transparent';
        prevBtn.onclick = () => this.navigateMonth(-1);
        
        // Month/year display
        this.monthYearDisplay = document.createElement('div');
        this.monthYearDisplay.style.cssText = `
            font-weight: 600;
            color: #333;
            font-size: 16px;
        `;
        
        // Next month button
        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.innerHTML = '›';
        nextBtn.style.cssText = prevBtn.style.cssText;
        nextBtn.onmouseover = () => nextBtn.style.backgroundColor = '#f0f0f0';
        nextBtn.onmouseout = () => nextBtn.style.backgroundColor = 'transparent';
        nextBtn.onclick = () => this.navigateMonth(1);
        
        header.appendChild(prevBtn);
        header.appendChild(this.monthYearDisplay);
        header.appendChild(nextBtn);
        
        this.picker.appendChild(header);
    }
    
    createCalendarGrid() {
        const grid = document.createElement('div');
        grid.className = 'date-picker-grid';
        
        // Week day headers
        if (this.options.showWeekDays) {
            const weekDays = ['सोम', 'मंगल', 'बुध', 'बिहि', 'शुक्र', 'शनि', 'आइत'];
            const weekDayRow = document.createElement('div');
            weekDayRow.style.cssText = `
                display: grid;
                grid-template-columns: repeat(7, 1fr);
                gap: 4px;
                margin-bottom: 8px;
            `;
            
            weekDays.forEach(day => {
                const dayCell = document.createElement('div');
                dayCell.textContent = day;
                dayCell.style.cssText = `
                    text-align: center;
                    font-size: 12px;
                    font-weight: 600;
                    color: #666;
                    padding: 4px;
                `;
                weekDayRow.appendChild(dayCell);
            });
            
            grid.appendChild(weekDayRow);
        }
        
        // Days grid
        this.daysGrid = document.createElement('div');
        this.daysGrid.style.cssText = `
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            gap: 4px;
        `;
        
        grid.appendChild(this.daysGrid);
        this.picker.appendChild(grid);
        
        this.renderCalendar();
    }
    
    createFooter() {
        const footer = document.createElement('div');
        footer.className = 'date-picker-footer';
        footer.style.cssText = `
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 16px;
            padding-top: 12px;
            border-top: 1px solid #eee;
        `;
        
        // Today button
        if (this.options.showTodayButton) {
            const todayBtn = document.createElement('button');
            todayBtn.type = 'button';
            todayBtn.textContent = 'आज';
            todayBtn.style.cssText = `
                background: #007bff;
                color: white;
                border: none;
                padding: 6px 12px;
                border-radius: 4px;
                cursor: pointer;
                font-size: 14px;
            `;
            todayBtn.onmouseover = () => todayBtn.style.backgroundColor = '#0056b3';
            todayBtn.onmouseout = () => todayBtn.style.backgroundColor = '#007bff';
            todayBtn.onclick = () => this.selectToday();
            footer.appendChild(todayBtn);
        }
        
        // Close button
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.textContent = 'Close';
        closeBtn.style.cssText = `
            background: #6c757d;
            color: white;
            border: none;
            padding: 6px 12px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 14px;
        `;
        closeBtn.onmouseover = () => closeBtn.style.backgroundColor = '#545b62';
        closeBtn.onmouseout = () => closeBtn.style.backgroundColor = '#6c757d';
        closeBtn.onclick = () => this.close();
        footer.appendChild(closeBtn);
        
        this.picker.appendChild(footer);
    }
    
    renderCalendar() {
        const { year, month } = this.currentDate;
        const daysInMonth = getDaysInBSMonth(year, month);
        const firstDayOfWeek = getDayOfWeek(year, month, 1);
        
        // Update month/year display
        const monthNames = ['बैशाख', 'जेष्ठ', 'असार', 'श्रावन', 'भाद्र', 'असोज', 'कार्तिक', 'मंसिर', 'पुष', 'माघ', 'फाल्गुन', 'चैत'];
        this.monthYearDisplay.innerHTML = '';
        const monthSelect = document.createElement('select');
        monthNames.forEach((name, i) => monthSelect.add(new Option(name, i + 1)));
        monthSelect.value = month;
        monthSelect.onchange = () => { this.currentDate.month = Number(monthSelect.value); this.renderCalendar(); };
        const yearSelect = document.createElement('select');
        for (let y = BS_MIN_YEAR; y <= BS_MAX_YEAR; y++) yearSelect.add(new Option(y, y));
        yearSelect.value = year;
        yearSelect.onchange = () => { this.currentDate.year = Number(yearSelect.value); this.renderCalendar(); };
        this.monthYearDisplay.append(monthSelect, yearSelect);
        
        // Clear days grid
        this.daysGrid.innerHTML = '';
        
        // Add empty cells for days before month starts
        const dayIndex = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(firstDayOfWeek);
        for (let i = 0; i < dayIndex; i++) {
            const emptyCell = document.createElement('div');
            this.daysGrid.appendChild(emptyCell);
        }
        
        // Add day cells
        for (let day = 1; day <= daysInMonth; day++) {
            const dayCell = document.createElement('button');
            dayCell.type = 'button';
            dayCell.textContent = day;
            dayCell.style.cssText = `
                background: none;
                border: 1px solid #ddd;
                padding: 8px;
                cursor: pointer;
                border-radius: 4px;
                font-size: 14px;
                color: #333;
            `;
            
            // Check if this is today
            const today = getCurrentNepaliDate();
            if (year === today.year && month === today.month && day === today.day) {
                dayCell.style.backgroundColor = '#e3f2fd';
                dayCell.style.borderColor = '#2196f3';
                dayCell.style.fontWeight = '600';
            }
            
            // Check if this is selected date
            if (this.selectedDate && 
                year === this.selectedDate.year && 
                month === this.selectedDate.month && 
                day === this.selectedDate.day) {
                dayCell.style.backgroundColor = '#007bff';
                dayCell.style.color = 'white';
                dayCell.style.borderColor = '#007bff';
            }
            
            dayCell.onmouseover = () => {
                if (!dayCell.style.backgroundColor.includes('007bff')) {
                    dayCell.style.backgroundColor = '#f0f0f0';
                }
            };
            dayCell.onmouseout = () => {
                if (!dayCell.style.backgroundColor.includes('007bff')) {
                    dayCell.style.backgroundColor = 'white';
                }
            };
            
            dayCell.onclick = () => this.selectDate(year, month, day);
            
            this.daysGrid.appendChild(dayCell);
        }
    }
    
    navigateMonth(direction) {
        if ((this.currentDate.year === BS_MIN_YEAR && this.currentDate.month === 1 && direction < 0) ||
            (this.currentDate.year === BS_MAX_YEAR && this.currentDate.month === 12 && direction > 0)) return;
        this.currentDate.month += direction;
        
        if (this.currentDate.month > 12) {
            this.currentDate.month = 1;
            this.currentDate.year++;
        } else if (this.currentDate.month < 1) {
            this.currentDate.month = 12;
            this.currentDate.year--;
        }
        
        this.renderCalendar();
    }
    
    selectDate(year, month, day) {
        this.selectedDate = { year, month, day };
        const dateStr = this.options.format === 'YYYY/MM' ? formatBsDate(year, month, day).slice(0, 7) : formatBsDate(year, month, day);
        this.setValue(dateStr);
        this.close();
    }
    
    selectToday() {
        const today = getCurrentNepaliDate();
        this.selectDate(today.year, today.month, today.day);
    }
    
    setValue(dateStr) {
        this.input.value = dateStr;
        this.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    
    getValue() {
        return this.input.value;
    }
    
    syncFromInput() {
        const value = this.options.format === 'YYYY/MM' && /^\d{4}[/-]\d{1,2}$/.test(this.input.value) ? this.input.value + '/01' : this.input.value;
        const match = value.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
        if (match && isValidBsDate(+match[1], +match[2], +match[3])) {
            this.selectedDate = {year:+match[1], month:+match[2], day:+match[3]};
            this.currentDate = {...this.selectedDate};
        }
    }

    open() {
        if (this.isOpen) return;
        
        this.syncFromInput();
        this.renderCalendar();
        this.isOpen = true;
        this.picker.style.display = 'block';
        
        // Position the picker
        const rect = this.input.getBoundingClientRect();
        this.picker.style.left = rect.left + 'px';
        this.picker.style.top = (rect.bottom + window.scrollY + 2) + 'px';
        
        // Adjust position if picker goes off screen
        const pickerRect = this.picker.getBoundingClientRect();
        if (pickerRect.right > window.innerWidth) {
            this.picker.style.left = (rect.right - pickerRect.width) + 'px';
        }
        if (pickerRect.bottom > window.innerHeight) {
            this.picker.style.top = (rect.top - pickerRect.height - 2 + window.scrollY) + 'px';
        }
    }
    
    close() {
        this.isOpen = false;
        this.picker.style.display = 'none';
    }
    
    bindEvents() {
        this.listeners = new AbortController();
        const opts = { signal: this.listeners.signal };
        // Open picker on input click/focus
        this.input.addEventListener('click', () => this.open(), opts);
        this.input.addEventListener('focus', () => this.open(), opts);
        
        // Close picker when clicking outside
        document.addEventListener('click', (e) => {
            if (!this.picker.contains(e.target) && e.target !== this.input) {
                this.close();
            }
        }, opts);
        
        // Handle keyboard navigation
        this.input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.close();
            } else if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                this.open();
            }
        }, opts);
        
        // Handle window resize
        window.addEventListener('resize', () => {
            if (this.isOpen) {
                this.close();
                this.open();
            }
        }, opts);
    }
    
    addCalendarToggle() {
        const bs = this.input;
        const ad = document.createElement('input');
        ad.type = 'date';
        ad.className = bs.className;
        ad.dataset.noBsPicker = 'true';
        ad.hidden = true;
        const first = bsToAd(BS_MIN_YEAR, 1, 1);
        ad.min = formatAdDate(first.year, first.month, first.day);
        const last = bsToAd(BS_MAX_YEAR, 12, getDaysInBSMonth(BS_MAX_YEAR, 12));
        ad.max = formatAdDate(last.year, last.month, last.day);
        ad.setAttribute('aria-label', (bs.getAttribute('aria-label') || bs.labels?.[0]?.textContent || 'Date') + ' (AD)');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'date-calendar-toggle';
        button.textContent = 'Switch to AD';
        button.setAttribute('aria-label', 'Switch date input to AD calendar');
        bs.insertAdjacentElement('afterend', ad);
        ad.insertAdjacentElement('afterend', button);
        const required = bs.required;
        const opts = {signal: this.listeners.signal};
        const toAd = () => {
            if (!bs.value.trim()) { ad.value = ''; return true; }
            const match = bs.value.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
            if (!match || !isValidBsDate(+match[1], +match[2], +match[3])) return false;
            const date = bsToAd(+match[1], +match[2], +match[3]);
            ad.value = formatAdDate(date.year, date.month, date.day);
            return true;
        };
        const validateBs = () => {
            if (!bs.value.trim()) { bs.setCustomValidity(''); return; }
            const m = bs.value.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
            bs.setCustomValidity(m && isValidBsDate(+m[1], +m[2], +m[3]) ? '' : 'Enter a valid BS date (2000–2199).');
        };
        bs.addEventListener('input', validateBs, opts);
        bs.addEventListener('change', () => { validateBs(); toAd(); }, opts);
        ad.addEventListener('change', () => {
            if (!ad.value) { ad.setCustomValidity(''); bs.value = ''; }
            else {
                try {
                    const date = adToBs(...ad.value.split('-').map(Number));
                    bs.value = formatBsDate(date.year, date.month, date.day);
                    ad.setCustomValidity('');
                } catch (_) {
                    ad.setCustomValidity('Date is outside the supported BS range.');
                    ad.reportValidity();
                    return;
                }
            }
            bs.dispatchEvent(new Event('change', {bubbles:true}));
        }, opts);
        button.addEventListener('click', () => {
            if (ad.hidden) {
                if (!toAd()) { bs.setCustomValidity('Enter a valid BS date before switching.'); bs.reportValidity(); return; }
                bs.setCustomValidity(''); this.close();
                bs.hidden = true; bs.required = false;
                ad.hidden = false; ad.required = required;
                button.textContent = 'Switch to BS';
                button.setAttribute('aria-label', 'Switch date input to BS calendar');
            } else {
                if (ad.value && !ad.checkValidity()) { ad.reportValidity(); return; }
                ad.hidden = true; ad.required = false;
                bs.hidden = false; bs.required = required;
                button.textContent = 'Switch to AD';
                button.setAttribute('aria-label', 'Switch date input to AD calendar');
            }
        }, opts);
        this.adToggleInput = ad;
        this.toggleButton = button;
    }

    destroy() {
        if (this.listeners) this.listeners.abort();
        if (this.adToggleInput) this.adToggleInput.remove();
        if (this.toggleButton) this.toggleButton.remove();
        if (this.picker && this.picker.parentNode) {
            this.picker.parentNode.removeChild(this.picker);
        }
        this.isOpen = false;
        delete this.input._nepaliPicker;
        this.input.removeAttribute('data-nepali-picker');
    }
}

// Global function to initialize date pickers
function initNepaliDatePickers() {
    const dateInputs = document.querySelectorAll('input[type="text"][id*="Date"], input[type="text"][placeholder*="YYYY/MM/DD"]');
    
    dateInputs.forEach(input => {
        // Skip if already initialized
        if (input.hasAttribute('data-nepali-picker') || input.hasAttribute('data-no-bs-picker')) return;
        
        // Mark as initialized
        input.setAttribute('data-nepali-picker', 'true');
        
        // Add Nepali date picker
        new NepaliDatePicker(input);
    });
}

// Auto-initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNepaliDatePickers);
} else {
    initNepaliDatePickers();
}

// Make available globally
window.NepaliDatePicker = NepaliDatePicker;
window.initNepaliDatePickers = initNepaliDatePickers;

// Existing medicine and holiday records use ISO AD dates. Present a BS picker while
// retaining the original input and its ISO value for existing save/load logic.
function attachBsPickerToAdInput(input) {
    if (input.dataset.bsAdapter || input.hasAttribute('data-no-bs-picker')) return;
    input.dataset.bsAdapter = 'true';
    const proxy = document.createElement('input');
    proxy.type = 'text';
    proxy.className = input.className;
    proxy.placeholder = 'YYYY/MM/DD (BS)';
    proxy.setAttribute('aria-label', (input.labels && input.labels[0] ? input.labels[0].textContent : 'Date') + ' (BS)');
    proxy.required = input.required;
    input.required = false;
    input.style.display = 'none';
    input.insertAdjacentElement('afterend', proxy);
    function fromAd() {
        if (!input.value) { proxy.value = ''; if (proxy._nepaliPicker?.adToggleInput) proxy._nepaliPicker.adToggleInput.value = ''; proxy.setCustomValidity(''); return; }
        try {
            const b = adToBs(...input.value.split('-').map(Number));
            proxy.value = formatBsDate(b.year,b.month,b.day);
            if (proxy._nepaliPicker?.adToggleInput) proxy._nepaliPicker.adToggleInput.value = input.value;
            proxy.setCustomValidity('');
        } catch (_) { proxy.value = ''; proxy.setCustomValidity('Date is outside the supported BS range'); }
    }
    proxy.addEventListener('change', () => {
        if (!proxy.value.trim()) { proxy.setCustomValidity(''); input.value = ''; input.dispatchEvent(new Event('change', {bubbles:true})); return; }
        const match = proxy.value.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
        if (!match || !isValidBsDate(+match[1], +match[2], +match[3])) { proxy.setCustomValidity('Enter a valid BS date (2000–2199)'); proxy.reportValidity(); return; }
        proxy.setCustomValidity('');
        const a = bsToAd(+match[1], +match[2], +match[3]);
        input.value = formatAdDate(a.year,a.month,a.day);
        input.dispatchEvent(new Event('change', {bubbles:true}));
    });
    input.addEventListener('change', fromAd);
    fromAd();
    new NepaliDatePicker(proxy);
}
function initAdDateAdapters(root = document) {
    if (root.matches && root.matches('input[type="date"]')) attachBsPickerToAdInput(root);
    if (root.querySelectorAll) root.querySelectorAll('input[type="date"]').forEach(attachBsPickerToAdInput);
}
initAdDateAdapters();
new MutationObserver(records => records.forEach(record => {
    record.addedNodes.forEach(node => { if (node.nodeType === 1) { initAdDateAdapters(node); initNepaliDatePickers(); } });
    record.removedNodes.forEach(node => {
        if (node.nodeType !== 1 || node.isConnected) return;
        const inputs = [...(node.matches('input') ? [node] : []), ...node.querySelectorAll('input')];
        inputs.forEach(input => { if (input._nepaliPicker) input._nepaliPicker.destroy(); });
    });
})).observe(document.documentElement, {childList:true, subtree:true});
