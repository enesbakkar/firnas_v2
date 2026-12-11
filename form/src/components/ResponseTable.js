/* ==========================================================================
   RESPONSE TABLE COMPONENT (src/components/ResponseTable.js)
   Real-Time Search & Form-Filtered Responses Dashboard
   ========================================================================== */

import { escapeHtml, showConfirmDialog, showAlertDialog, sanitizeCsvCell } from '../utils/stringHelpers.js';
import { deleteResponseByRefCode, clearAllResponses } from '../core/apiService.js';

export function setupResponseTable(container, store) {
    let filterSlug = 'all';
    let searchQuery = '';

    function render() {
        const state = store.getState();
        if (state.activeTab !== 'responses') return;

        const responses = state.responses || [];
        filterSlug = state.responseFilterFormId || 'all';
        searchQuery = (state.searchQuery || '').toLowerCase().trim();

        // Active Form Details Header
        const selectedFormDef = state.formDefinitions[filterSlug] || state.formDefinitions[state.selectedFormId];
        renderResponseHeader(container, selectedFormDef, filterSlug, store);

        // 1. Filter by Form Slug
        let filtered = (filterSlug === 'all') 
            ? responses 
            : responses.filter(r => (r.formSlug === filterSlug || (!r.formSlug && filterSlug === 'feam-2026')));

        // 2. Filter by Search Query
        if (searchQuery) {
            filtered = filtered.filter(r => {
                const nameMatch = (r.fullName || '').toLowerCase().includes(searchQuery);
                const emailMatch = (r.email || '').toLowerCase().includes(searchQuery);
                const phoneMatch = (r.phone || '').toLowerCase().includes(searchQuery);
                const refMatch = (r.refCode || '').toLowerCase().includes(searchQuery);
                const distMatch = (r.district || '').toLowerCase().includes(searchQuery);
                return nameMatch || emailMatch || phoneMatch || refMatch || distMatch;
            });
        }

        // Render Filter Select Options
        populateFilterDropdown(container, state, store);

        // Counter Badges & Stats
        const counter = container.querySelector('#responses-counter');
        const statTotal = container.querySelector('#stat-total-count');
        const tbody = container.querySelector('#responses-table-body');

        if (counter) counter.innerText = responses.length;
        if (statTotal) statTotal.innerText = filtered.length;

        if (!tbody) return;

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" class="text-center py-4 text-muted">Arama kriterlerine uygun kayıt bulunamadı.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map((r, index) => `
            <tr>
                <td><strong style="color: var(--link);">${escapeHtml(r.refCode || 'FEAM-0000')}</strong></td>
                <td><span class="badge-count" style="background: var(--surface-alt); color:var(--line);">${escapeHtml(r.formSlug || 'feam-2026')}</span></td>
                <td><strong>${escapeHtml(r.fullName || '-')}</strong></td>
                <td>
                    <div><svg class="icon text-muted" aria-hidden="true"><use href="/icons.svg#mail"></use></svg> ${escapeHtml(r.email || '-')}</div>
                    <div class="small text-muted"><svg class="icon" aria-hidden="true"><use href="/icons.svg#call"></use></svg> ${escapeHtml(r.phone || '-')}</div>
                </td>
                <td>${escapeHtml(r.district || '-')}</td>
                <td>${escapeHtml(r.university || '-')} <div class="small text-muted">${escapeHtml(r.department || '-')}</div></td>
                <td><span class="badge-count" style="background: var(--surface-alt); color:var(--ink);">${escapeHtml(r.grade || '-')}</span></td>
                <td class="small text-muted">${r.date || '-'}</td>
                <td>
                    <div style="display:flex; gap:6px;">
                        <button class="btn btn-secondary btn-sm btn-detail-view" data-index="${index}" title="Detay"><svg class="icon" aria-hidden="true"><use href="/icons.svg#visibility"></use></svg></button>
                        <button class="btn btn-danger btn-sm btn-delete-row" data-ref="${escapeHtml(r.refCode)}" title="Sil"><svg class="icon" aria-hidden="true"><use href="/icons.svg#delete"></use></svg></button>
                    </div>
                </td>
            </tr>
        `).join('');

        // Bind Row Detail & Delete Buttons
        tbody.querySelectorAll('.btn-detail-view').forEach(btn => {
            btn.onclick = () => {
                const idx = parseInt(btn.dataset.index);
                showResponseDetailModal(filtered[idx]);
            };
        });

        tbody.querySelectorAll('.btn-delete-row').forEach(btn => {
            btn.onclick = () => {
                const refCode = btn.dataset.ref;
                if (!refCode) return;
                showConfirmDialog(
                    'Kayıt silme',
                    `"${refCode}" referans kodlu katılımcı kaydı tamamen silinsin mi?`,
                    () => {
                        const newResponses = deleteResponseByRefCode(refCode);
                        store.setState({ responses: newResponses });
                    }
                );
            };
        });

        // Bind Export & Search Events
        bindControlsEvents(container, store);
    }

    function renderResponseHeader(container, formDef, filterSlug, store) {
        const headerTitle = container.querySelector('#responses-header-title');
        const headerSub = container.querySelector('#responses-header-sub');
        const backBtn = container.querySelector('#btn-back-to-form-catalog');

        if (backBtn) {
            backBtn.onclick = () => store.setState({ activeTab: 'fill' });
        }

        if (headerTitle) {
            if (filterSlug !== 'all' && formDef) {
                headerTitle.innerHTML = `<svg class="icon text-accent" aria-hidden="true"><use href="/icons.svg#table_view"></use></svg> "${escapeHtml(formDef.title)}" E-Tablo Kayıtları`;
                if (headerSub) headerSub.innerText = `Google E-Tablolar uyumlu canlı başvuru listesi. (Form Kimliği: ${formDef.id})`;
            } else {
                headerTitle.innerHTML = `<svg class="icon text-accent" aria-hidden="true"><use href="/icons.svg#table_view"></use></svg> Katılımcı kayıt listesi`;
                if (headerSub) headerSub.innerText = `Google E-Tablolar (Sheets) uyumlu canlı kayıt listesi.`;
            }
        }
    }

    function populateFilterDropdown(container, state, store) {
        const dropdown = container.querySelector('#responses-form-filter');
        if (!dropdown) return;

        const allFormIds = Object.keys(state.formDefinitions);
        const optionsHtml = `
            <option value="all" ${state.responseFilterFormId === 'all' ? 'selected' : ''}>Tüm Formlar (${state.responses.length} Kayıt)</option>
            ${allFormIds.map(fId => {
                const title = state.formDefinitions[fId]?.title || fId;
                const count = (state.responses || []).filter(r => (r.formSlug === fId || (!r.formSlug && fId === 'feam-2026'))).length;
                return `<option value="${fId}" ${state.responseFilterFormId === fId ? 'selected' : ''}>${title} (${count} Kayıt)</option>`;
            }).join('')}
        `;
        dropdown.innerHTML = optionsHtml;
        dropdown.onchange = (e) => {
            store.setState({ responseFilterFormId: e.target.value });
        };
    }

    function bindControlsEvents(container, store) {
        const searchInput = container.querySelector('#responses-search-input');
        if (searchInput) {
            searchInput.oninput = (e) => {
                store.setState({ searchQuery: e.target.value });
            };
        }

        const btnCsv = container.querySelector('#btn-export-csv');
        const btnJson = container.querySelector('#btn-export-json');
        const btnClear = container.querySelector('#btn-clear-all-responses');

        if (btnCsv) {
            btnCsv.onclick = () => exportResponsesCSV(store.getState().responses, filterSlug);
        }
        if (btnJson) {
            btnJson.onclick = () => exportResponsesJSON(store.getState().responses, filterSlug);
        }
        if (btnClear) {
            btnClear.onclick = () => {
                showConfirmDialog(
                    'Tüm kayıtları sıfırla',
                    'Tüm katılımcı kayıtlarını silmek istediğinize emin misiniz? Bu işlem geri alınamaz.',
                    () => {
                        const emptyResponses = clearAllResponses();
                        store.setState({ responses: emptyResponses });
                    }
                );
            };
        }
    }

    function showResponseDetailModal(item) {
        if (!item) return;
        const modalBody = document.getElementById('modal-detail-body');
        const modalElem = document.getElementById('response-detail-modal');

        if (modalBody) {
            modalBody.innerHTML = `
                <div class="summary-item"><span class="s-label">Referans kodu:</span><span class="s-val">${escapeHtml(item.refCode || '-')}</span></div>
                <div class="summary-item"><span class="s-label">Form kimliği:</span><span class="s-val">${escapeHtml(item.formSlug || 'feam-2026')}</span></div>
                <div class="summary-item"><span class="s-label">Ad soyad:</span><span class="s-val">${escapeHtml(item.fullName || '-')}</span></div>
                <div class="summary-item"><span class="s-label">E-posta / Tel:</span><span class="s-val">${escapeHtml(item.email || '-')} / ${escapeHtml(item.phone || '-')}</span></div>
                <div class="summary-item"><span class="s-label">İkamet İlçe:</span><span class="s-val">${escapeHtml(item.district || '-')}</span></div>
                <div class="summary-item"><span class="s-label">Okul / Bölüm:</span><span class="s-val">${escapeHtml(item.university || '-')} - ${escapeHtml(item.department || '-')}</span></div>
                <div class="summary-item"><span class="s-label">Sınıf & Duyum:</span><span class="s-val">${escapeHtml(item.grade || '-')} | ${escapeHtml(item.hearAbout || '-')}</span></div>
                <div class="summary-item full-width"><span class="s-label">Ek notlar:</span><span class="s-val">${escapeHtml(item.notes || '-')}</span></div>
                <div class="summary-item full-width"><span class="s-label">Kayıt tarihi:</span><span class="s-val">${item.date || '-'}</span></div>
            `;
        }
        if (modalElem) modalElem.classList.add('active');
    }

    function exportResponsesCSV(responses, filterSlug) {
        let list = (filterSlug === 'all') ? responses : responses.filter(r => r.formSlug === filterSlug);
        if (!list || list.length === 0) {
            showAlertDialog('Dışa aktarma', 'İndirilecek kayıt bulunmuyor.');
            return;
        }
        let csvContent = "\uFEFFReferans Kodu,Form Kimligi,Ad Soyad,Telefon,E-posta,İlçe,Üniversite,Bölüm,Sınıf,Nereden Duydunuz,Ek Notlar,Kayıt Tarihi\n";
        list.forEach(r => {
            csvContent += `"${sanitizeCsvCell(r.refCode)}","${sanitizeCsvCell(r.formSlug || 'feam-2026')}","${sanitizeCsvCell(r.fullName)}","${sanitizeCsvCell(r.phone)}","${sanitizeCsvCell(r.email)}","${sanitizeCsvCell(r.district)}","${sanitizeCsvCell(r.university)}","${sanitizeCsvCell(r.department)}","${sanitizeCsvCell(r.grade)}","${sanitizeCsvCell(r.hearAbout)}","${sanitizeCsvCell(r.notes)}","${sanitizeCsvCell(r.date)}"\n`;
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Firnas_Form_Yanitlar_${filterSlug}_${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
    }

    function exportResponsesJSON(responses, filterSlug) {
        let list = (filterSlug === 'all') ? responses : responses.filter(r => r.formSlug === filterSlug);
        if (!list || list.length === 0) {
            showAlertDialog('Dışa aktarma', 'İndirilecek kayıt bulunmuyor.');
            return;
        }
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(list, null, 2));
        const link = document.createElement('a');
        link.href = dataStr;
        link.download = `Firnas_Form_Yanitlar_${filterSlug}_${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
    }

    store.subscribe(render);
    render();
}
