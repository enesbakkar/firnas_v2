/* ==========================================================================
   FORM WIZARD & DASHBOARD COMPONENT (src/components/FormWizard.js)
   Form Cards Gallery & Form Filling Engine
   ========================================================================== */

import { renderFormField } from './FormField.js';
import { validateStepFields } from '../core/validators.js';
import { saveDraft, clearDraft, submitResponse, saveResponseToLocal } from '../core/apiService.js';
import { IS_GAS_CONFIGURED } from '../config/appConstants.js';
import { icon } from '../utils/icons.js';
import { generateRefCode, escapeHtml, showAlertDialog } from '../utils/stringHelpers.js';

export function setupFormWizard(container, store) {
    let lastRenderedFormId = null;
    let lastRenderedStep = null;
    let errorsMap = {};
    let saveDraftDebounceTimer = null;

    function render() {
        const state = store.getState();
        const formDef = state.formDefinitions[state.currentFormId];
        if (!formDef) return;

        // Render Dashboard Gallery Cards
        renderDashboardGallery(container, state, store);

        // Render Header & Banner if form switched
        if (lastRenderedFormId !== state.currentFormId) {
            lastRenderedFormId = state.currentFormId;
            lastRenderedStep = null;
            renderFormHeader(formDef, state, store);
        }

        // Render Step Panels ONLY if step or form changed or error map exists
        const stepChanged = (lastRenderedStep !== state.currentStep);
        if (stepChanged || Object.keys(errorsMap).length > 0) {
            lastRenderedStep = state.currentStep;
            renderStepPanels(formDef, state, errorsMap);
            bindInputEvents(container, formDef, store);
        }

        // Update Progress Bar UI
        renderProgressUI(formDef, state);
    }

    function renderDashboardGallery(container, state, store) {
        const galleryContainer = container.querySelector('#portal-dashboard-gallery');
        if (!galleryContainer) return;

        const allFormIds = Object.keys(state.formDefinitions);

        let cardsHtml = `
            <!-- NEW FORM CREATION CARD -->
            <div class="dashboard-form-card new-form-create-card" id="btn-card-create-new-form">
                <div class="create-card-inner" style="padding: 1.5rem 1rem;">
                    <div class="card-icon-box icon-cyan" style="width:52px; height:52px; font-size:1.4rem; background:var(--surface-alt); margin-bottom:0.75rem;">
                        <svg class="icon" aria-hidden="true"><use href="/icons.svg#add"></use></svg>
                    </div>
                    <h4 style="color:var(--ink); font-weight: 700; margin-bottom:0.4rem;">Yeni form oluştur</h4>
                    <p class="card-desc" style="color:var(--ink-muted); font-size:0.82rem; margin-bottom:1.25rem; text-align:center;">Soru tiplerini belirleyip özel başvuru veya kayıt formu tasarlayın.</p>
                    <button type="button" class="btn-card-edit full-width" style="margin-top:auto;">
                        <svg class="icon" aria-hidden="true"><use href="/icons.svg#wand_stars"></use></svg> Form düzenleyiciyi aç
                    </button>
                </div>
            </div>
        `;

        cardsHtml += allFormIds.map(fId => {
            const f = state.formDefinitions[fId];
            const isSelected = (fId === state.currentFormId);
            const responsesCount = (state.responses || []).filter(r => (r.formSlug === fId || (!r.formSlug && fId === 'feam-2026'))).length;
            const isCustom = (state.customForms || []).some(cf => cf.id === fId);

            const hasBanner = !!f.banner;
            const coverHtml = `
                <div class="card-thumb-box ${!hasBanner ? 'placeholder-thumb' : ''}">
                    ${hasBanner 
                        ? `<img src="${escapeHtml(f.banner)}" alt="${escapeHtml(f.title)}" class="card-thumb-img">`
                        : `<div class="thumb-icon-placeholder"><svg class="icon" aria-hidden="true"><use href="/icons.svg#description"></use></svg></div>`
                    }
                    <span class="form-badge-tag tag-cyan card-thumb-badge">${escapeHtml(f.category || 'FORM')}</span>
                    <div class="card-thumb-actions">
                        <button type="button" class="thumb-action-btn btn-share-form" data-form-id="${f.id}" title="Form bağlantısını paylaş">
                            <svg class="icon" aria-hidden="true"><use href="/icons.svg#share"></use></svg>
                        </button>
                        ${isCustom ? `
                            <button type="button" class="thumb-action-btn btn-delete-custom-form" data-form-id="${f.id}" title="Formu sil">
                                <svg class="icon" aria-hidden="true"><use href="/icons.svg#delete"></use></svg>
                            </button>
                        ` : ''}
                    </div>
                </div>
            `;

            return `
                <div class="dashboard-form-card ${isSelected ? 'selected' : ''}">
                    ${coverHtml}
                    <div class="card-body-content">
                        <h4>${escapeHtml(f.title)}</h4>
                        <p class="card-desc">${escapeHtml(f.description ? (f.description.substring(0, 85) + '...') : '')}</p>
                    </div>
                    
                    <div class="card-footer-bar">
                        <button type="button" class="btn-card-edit btn-edit-form-card" data-form-id="${f.id}" title="Formu Google Forms mantığında düzenleyin">
                            <svg class="icon" aria-hidden="true"><use href="/icons.svg#edit_square"></use></svg> Formu düzenle
                        </button>
                        <div class="card-actions-row">
                            <button type="button" class="btn-card-sub-pill btn-preview-form" data-form-id="${f.id}" title="Formu doldur / önizle" style="flex:1;">
                                <svg class="icon text-accent" aria-hidden="true"><use href="/icons.svg#visibility"></use></svg> Doldur
                            </button>
                            <button type="button" class="btn-card-sub-pill btn-open-responses" data-form-id="${f.id}" title="E-tablo yanıtlarını incele" style="flex:1;">
                                <svg class="icon text-accent" aria-hidden="true"><use href="/icons.svg#grid_on"></use></svg> <strong>${responsesCount}</strong> Yanıt
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');



        galleryContainer.innerHTML = cardsHtml;

        // Bind New Form Creation Card
        const newFormBtn = galleryContainer.querySelector('#btn-card-create-new-form');
        if (newFormBtn) {
            newFormBtn.onclick = () => {
                if (window.editFormInBuilder) window.editFormInBuilder(null); // Blank new form
                if (window.requestAuthTabSwitch) {
                    window.requestAuthTabSwitch('builder');
                } else {
                    store.setState({ activeTab: 'builder' });
                }
            };
        }

        // Bind Edit Form Button (Google Forms Mode)
        galleryContainer.querySelectorAll('.btn-edit-form-card').forEach(btn => {
            btn.onclick = () => {
                const fId = btn.dataset.formId;
                if (window.editFormInBuilder) {
                    window.editFormInBuilder(fId);
                } else if (window.requestAuthTabSwitch) {
                    window.requestAuthTabSwitch('builder');
                } else {
                    store.setState({ activeTab: 'builder' });
                }
            };
        });

        // Bind Preview Button
        galleryContainer.querySelectorAll('.btn-preview-form').forEach(btn => {
            btn.onclick = () => {
                const fId = btn.dataset.formId;
                const f = store.getState().formDefinitions[fId];
                if (f) {
                    errorsMap = {};
                    store.setState({
                        currentFormId: fId,
                        currentStep: 1,
                        formData: {}
                    });

                    document.body.classList.add('form-filling-view');
                    document.body.classList.remove('dashboard-view', 'standalone-form-mode');

                    // Show Form Preview Bar
                    const previewBar = container.querySelector('#form-preview-bar');
                    const previewName = container.querySelector('#preview-bar-form-name');
                    if (previewBar) previewBar.style.display = 'flex';
                    if (previewName) previewName.innerText = `Şu an "${f.title}" formunu önizliyorsunuz.`;

                    // Bind Preview Bar Actions
                    const backCatalogBtn = container.querySelector('#btn-preview-back-catalog');
                    const editFormBtn = container.querySelector('#btn-preview-edit-form');

                    if (backCatalogBtn) {
                        backCatalogBtn.onclick = () => {
                            if (window.exitPreviewToCatalog) window.exitPreviewToCatalog();
                        };
                    }
                    if (editFormBtn) {
                        editFormBtn.onclick = () => {
                            if (window.editFormInBuilder) window.editFormInBuilder(fId);
                            else store.setState({ activeTab: 'builder' });
                        };
                    }

                    const wrapper = container.querySelector('#selected-form-wrapper');
                    if (wrapper) wrapper.scrollIntoView({ behavior: 'smooth' });
                }
            };
        });

        // Bind Open Responses & E-Tablo Details Button
        galleryContainer.querySelectorAll('.btn-open-responses').forEach(btn => {
            btn.onclick = () => {
                const fId = btn.dataset.formId;
                if (window.requestAuthTabSwitch) {
                    store.setState({ responseFilterFormId: fId, selectedFormId: fId });
                    window.requestAuthTabSwitch('responses');
                } else {
                    store.setState({ responseFilterFormId: fId, selectedFormId: fId, activeTab: 'responses' });
                }
            };
        });

        // Bind Share Button
        galleryContainer.querySelectorAll('.btn-share-form').forEach(btn => {
            btn.onclick = () => {
                const fId = btn.dataset.formId;
                if (window.openFormShareModal) {
                    window.openFormShareModal(fId);
                }
            };
        });
    }

    function renderStepPanels(formDef, state, errors) {
        const panelsContainer = container.querySelector('#wizard-step-panels-container');
        if (!panelsContainer) return;

        const currentStepIdx = state.currentStep - 1;
        const totalSteps = formDef.steps.length;

        panelsContainer.innerHTML = formDef.steps.map((step, idx) => {
            const isActive = (idx === currentStepIdx);
            const fieldsHtml = step.fields.map(field => {
                const val = state.formData[field.id] || '';
                const err = errors[field.id] || '';
                return renderFormField(field, val, err);
            }).join('');

            // Summary review on final step
            let summaryHtml = '';
            if (idx === totalSteps - 1) {
                summaryHtml = `
                    <div class="form-group" style="margin-top: 1.5rem;">
                        <label>Başvuru Özeti İncelemesi</label>
                        <div class="summary-review-card">
                            <div class="summary-item"><span class="s-label">Ad soyad:</span><span class="s-val" id="sum-val-fullName">${state.formData.fullName || '-'}</span></div>
                            <div class="summary-item"><span class="s-label">İletişim:</span><span class="s-val" id="sum-val-contact">${state.formData.email || '-'} / ${state.formData.phone || '-'}</span></div>
                            <div class="summary-item"><span class="s-label">Okul & Bölüm:</span><span class="s-val" id="sum-val-school">${state.formData.university || '-'} - ${state.formData.department || '-'}</span></div>
                            <div class="summary-item"><span class="s-label">Sınıf & İlçe:</span><span class="s-val" id="sum-val-grade">${state.formData.grade || '-'} | ${state.formData.district || '-'}</span></div>
                        </div>
                    </div>
                `;
            }

            return `
                <div class="form-step-panel ${isActive ? 'active' : ''}" data-panel="${idx + 1}">
                    <h2 class="step-heading">${icon(step.icon || 'fa-pen')} ${step.title}</h2>
                    <p class="step-desc">${step.desc || ''}</p>
                    ${fieldsHtml}
                    ${summaryHtml}
                </div>
            `;
        }).join('');
    }

    function renderFormHeader(formDef, state, store) {
        // Banner
        const bannerContainer = container.querySelector('#form-banner-container');
        const bannerImg = container.querySelector('#form-banner-img');
        if (bannerContainer && bannerImg) {
            if (formDef.banner) {
                bannerImg.src = formDef.banner;
                bannerContainer.style.display = 'flex';
            } else {
                bannerContainer.style.display = 'none';
            }
        }

        // Metadata Pills
        const metaContainer = container.querySelector('#form-meta-bar');
        if (metaContainer && formDef.meta) {
            metaContainer.innerHTML = formDef.meta.map(m => `
                <div class="meta-pill">${icon(m.icon)} <span>${m.text}</span></div>
            `).join('');
        }

        // Description Box
        const descElem = container.querySelector('#form-desc-text');
        if (descElem) descElem.innerHTML = formDef.description || '';

        // Switcher Pills
        container.querySelectorAll('.switcher-pill').forEach(pill => {
            pill.classList.remove('active');
            if (pill.dataset.formId === state.currentFormId) pill.classList.add('active');
        });
    }

function isPreviewActive() {
    const previewBar = document.getElementById('form-preview-bar');
    return previewBar && previewBar.style.display !== 'none';
}

    function renderProgressUI(formDef, state) {
        const totalSteps = formDef.steps.length;
        const currentStep = state.currentStep;
        const percent = Math.round((currentStep / totalSteps) * 100);
        const currentStepDef = formDef.steps[currentStep - 1];

        const titleDisplay = container.querySelector('#step-title-display');
        const percentDisplay = container.querySelector('#progress-percent-display');
        const fillBar = container.querySelector('#progress-fill-bar');
        const dotsContainer = container.querySelector('.step-indicators');
        const draftBadge = container.querySelector('#draft-saved-badge');

        if (titleDisplay && currentStepDef) titleDisplay.innerText = `Adım ${currentStep}: ${currentStepDef.title}`;
        if (percentDisplay) percentDisplay.innerText = `%${percent} tamamlandı`;
        if (fillBar) fillBar.style.width = `${percent}%`;

        if (draftBadge) {
            if (state.draftSavedTimestamp) {
                draftBadge.innerHTML = `<svg class="icon text-accent" aria-hidden="true"><use href="/icons.svg#cloud_upload"></use></svg> Taslak otomatik kaydedildi (${state.draftSavedTimestamp})`;
                draftBadge.style.display = 'inline-flex';
            } else {
                draftBadge.style.display = 'none';
            }
        }

        if (dotsContainer) {
            const inPreview = isPreviewActive();
            dotsContainer.innerHTML = formDef.steps.map((step, idx) => {
                const stepNum = idx + 1;
                let statusClass = '';
                if (stepNum === currentStep) statusClass = 'active';
                else if (stepNum < currentStep) statusClass = 'completed';

                return `
                    <div class="step-dot ${statusClass}" data-step="${stepNum}" style="cursor:pointer;" title="${inPreview ? 'Adıma gitmek için tıklayın' : 'Adım ' + stepNum}">
                        <span>${stepNum}</span>
                        <label>${step.title.split(' ')[0]}</label>
                    </div>
                `;
            }).join('');

            dotsContainer.querySelectorAll('.step-dot').forEach(dot => {
                dot.onclick = () => {
                    const stepNum = parseInt(dot.dataset.step);
                    if (inPreview || stepNum < state.currentStep) {
                        errorsMap = {};
                        store.setState({ currentStep: stepNum });
                    }
                };
            });
        }

        const prevBtn = container.querySelector('#btn-prev-step');
        const nextBtn = container.querySelector('#btn-next-step');
        const submitBtn = container.querySelector('#btn-submit-form');

        if (prevBtn) prevBtn.disabled = (currentStep === 1);
        if (currentStep === totalSteps) {
            if (nextBtn) nextBtn.classList.add('hidden');
            if (submitBtn) submitBtn.classList.remove('hidden');
        } else {
            if (nextBtn) nextBtn.classList.remove('hidden');
            if (submitBtn) submitBtn.classList.add('hidden');
        }
    }

    function bindInputEvents(container, formDef, store) {
        const state = store.getState();
        const currentStepDef = formDef.steps[state.currentStep - 1];
        if (!currentStepDef) return;

        currentStepDef.fields.forEach(field => {
            let elem = container.querySelector(`#fill-${field.id}`);
            if (field.type === 'radio_cards') {
                container.querySelectorAll(`input[name="fill_${field.id}"]`).forEach(radio => {
                    radio.onchange = (e) => {
                        store.setFormData(field.id, e.target.value, true);
                        triggerDebouncedAutoSave(store.getState());
                    };
                });
            } else if (elem) {
                if (field.type === 'kvkk_checkbox') {
                    elem.onchange = (e) => {
                        store.setFormData(field.id, e.target.checked, true);
                        triggerDebouncedAutoSave(store.getState());
                    };
                    const kvkkLink = container.querySelector('#open-kvkk-link');
                    if (kvkkLink) {
                        kvkkLink.onclick = (e) => {
                            e.preventDefault();
                            document.getElementById('kvkk-modal')?.classList.add('active');
                        };
                    }
                } else {
                    elem.oninput = (e) => {
                        const val = e.target.value;
                        store.setFormData(field.id, val, true);
                        triggerDebouncedAutoSave(store.getState());

                        const parent = elem.closest('.form-group');
                        if (parent) parent.classList.remove('has-error');
                    };
                }
            }
        });

        // Navigation Buttons
        const prevBtn = container.querySelector('#btn-prev-step');
        const nextBtn = container.querySelector('#btn-next-step');
        const formElem = container.querySelector('#interactive-main-form');

        if (prevBtn) {
            prevBtn.onclick = () => {
                const curState = store.getState();
                if (curState.currentStep > 1) {
                    errorsMap = {};
                    store.setState({ currentStep: curState.currentStep - 1 });
                }
            };
        }

        if (nextBtn) {
            nextBtn.onclick = () => {
                const curState = store.getState();
                const stepDef = formDef.steps[curState.currentStep - 1];
                const inPreview = isPreviewActive();
                const validation = inPreview 
                    ? { isValid: true, errorsMap: {} }
                    : validateStepFields(stepDef, curState.formData);

                if (validation.isValid) {
                    errorsMap = {};
                    store.setState({ currentStep: curState.currentStep + 1 });
                } else {
                    errorsMap = validation.errorsMap;
                    lastRenderedStep = null;
                    render();
                }
            };
        }

        if (formElem) {
            formElem.onkeydown = (e) => {
                if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
                    const curState = store.getState();
                    const totalSteps = formDef.steps.length;
                    if (curState.currentStep < totalSteps) {
                        e.preventDefault();
                        if (nextBtn) nextBtn.click();
                    }
                }
            };

            formElem.onsubmit = async (e) => {
                e.preventDefault();
                const curState = store.getState();
                const totalSteps = formDef.steps.length;

                // Prevent premature submission on intermediate steps (Step 1, Step 2)
                if (curState.currentStep < totalSteps) {
                    if (nextBtn) nextBtn.click();
                    return;
                }

                const stepDef = formDef.steps[curState.currentStep - 1];
                const inPreview = isPreviewActive();
                const validation = inPreview 
                    ? { isValid: true, errorsMap: {} }
                    : validateStepFields(stepDef, curState.formData);

                if (!validation.isValid) {
                    errorsMap = validation.errorsMap;
                    lastRenderedStep = null;
                    render();
                    return;
                }

                if (inPreview) {
                    showToastNotification('Önizleme modu: test kaydı simüle edildi.');
                }



                const submitBtn = container.querySelector('#btn-submit-form');
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.innerHTML = `<svg class="icon icon-spin" aria-hidden="true"><use href="/icons.svg#progress_activity"></use></svg> Gönderiliyor...`;
                }

                // Capture all question answers dynamically (custom + builtin)
                const customAnswers = {};
                if (formDef && formDef.steps) {
                    formDef.steps.forEach(step => {
                        if (step.fields) {
                            step.fields.forEach(field => {
                                if (curState.formData[field.id] !== undefined) {
                                    customAnswers[field.label || field.id] = curState.formData[field.id];
                                }
                            });
                        }
                    });
                }

                const refCode = generateRefCode(curState.currentFormId);
                const responsePayload = {
                    refCode: refCode,
                    formSlug: curState.currentFormId,
                    fullName: curState.formData.fullName || customAnswers['İsim Soyisim'] || 'Anonim Katılımcı',
                    phone: curState.formData.phone || customAnswers['Telefon Numarası'] || '-',
                    email: curState.formData.email || customAnswers['E-posta Adresi'] || '-',
                    district: curState.formData.district || customAnswers['İlçe'] || '-',
                    university: curState.formData.university || '-',
                    department: curState.formData.department || '-',
                    grade: curState.formData.grade || '-',
                    hearAbout: curState.formData.hearAbout || '-',
                    notes: curState.formData.notes || '-',
                    customAnswers: customAnswers,
                    date: new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                };

                // Submit to GAS backend (with local fallback)
                const submitResult = await submitResponse(responsePayload);
                clearDraft(curState.currentFormId);

                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = `<svg class="icon" aria-hidden="true"><use href="/icons.svg#send"></use></svg> Kaydı tamamla ve gönder`;
                }

                if (!submitResult.success && !submitResult.local) {
                    // GAS'tan gerçek hata döndü (örn. duplicate, doğrulama hatası)
                    const errMsg = submitResult.error || 'Gönderim sırasında bir hata oluştu.';
                    showAlertDialog('Gönderim hatası', errMsg);
                    return;
                }

                // Show Success Modal & Start 5-Second Countdown Redirect to Homepage
                const successModal = document.getElementById('form-success-modal');
                if (successModal) {
                    successModal.classList.add('active');
                    
                    let countdown = 5;
                    const countdownElem = document.getElementById('countdown-seconds');
                    if (countdownElem) countdownElem.innerText = countdown;

                    if (window.successRedirectTimer) clearInterval(window.successRedirectTimer);

                    window.successRedirectTimer = setInterval(() => {
                        countdown--;
                        if (countdownElem) countdownElem.innerText = countdown;
                        if (countdown <= 0) {
                            clearInterval(window.successRedirectTimer);
                            window.location.href = 'https://firnastechnologies.com/';
                        }
                    }, 1000);
                }


                // Reset Form State
                errorsMap = {};
                lastRenderedStep = null;
                store.setState({
                    currentStep: 1,
                    formData: {},
                    responses: saveResponseToLocal(responsePayload),
                    draftSavedTimestamp: null
                });
            };
        }
    }

    function triggerDebouncedAutoSave(state) {
        if (saveDraftDebounceTimer) clearTimeout(saveDraftDebounceTimer);
        saveDraftDebounceTimer = setTimeout(() => {
            saveDraft(state.currentFormId, state.formData);
            const draftBadge = container.querySelector('#draft-saved-badge');
            if (draftBadge && state.draftSavedTimestamp) {
                draftBadge.innerHTML = `<svg class="icon text-accent" aria-hidden="true"><use href="/icons.svg#cloud_upload"></use></svg> Taslak otomatik kaydedildi (${state.draftSavedTimestamp})`;
                draftBadge.style.display = 'inline-flex';
            }
        }, 400);
    }

    store.subscribe(render);
    render();
}
