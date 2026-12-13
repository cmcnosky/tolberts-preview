/* Authenticated owner workspace backed by Tolbert's shared website service. */
(() => {
  'use strict';
  const M = window.OwnerModel;
  const API = window.TolbertsAPI;
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cash = v => M.money(Number(v) || 0);
  const dayKey = () => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(part=>[part.type,part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
  const dateLabel = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', year:'numeric',timeZone:'UTC'}).format(new Date(value + 'T12:00:00Z')) : String(value || '');
  const timeLabel = v => /^\d{2}:\d{2}$/.test(v || '') ? new Intl.DateTimeFormat('en-US', {hour:'numeric',minute:'2-digit',timeZone:'UTC'}).format(new Date(`2000-01-01T${v}:00Z`)).toLowerCase() : v;
  const inputTime = v => { if (/^\d{2}:\d{2}$/.test(v || '')) return v; const m = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(v || ''); return m ? String(Number(m[1]) % 12 + (m[3].toLowerCase() === 'pm' ? 12 : 0)).padStart(2,'0') + ':' + m[2] : '20:00'; };
  const eventMatchKey = event => `${String(event?.date || '').trim()}|${String(event?.name || '').trim().toLowerCase().replace(/\s+/g,' ')}`;
  function liveCalendarCandidates(workspaceState, calendarState, today=dayKey()) {
    const owned=new Set((workspaceState?.events || []).map(eventMatchKey));
    return (calendarState?.events || []).filter(event=>event.date>=today && !owned.has(eventMatchKey(event)) && !workspaceState.events.some(row=>row.id===event.id && row.id.startsWith("feed-")))
      .sort((left,right)=>left.date.localeCompare(right.date)||inputTime(left.start).localeCompare(inputTime(right.start))||left.name.localeCompare(right.name));
  }
  function sharedScheduleNeedsOfficialFallback(events, now=Date.now()) {
    const music=typeof MusicModel!=='undefined'?MusicModel:null;
    if(typeof music?.publishedLineupNeedsRefresh!=='function')return false;
    const scheduled=(Array.isArray(events)?events:[]).filter(event=>String(event?.status || '').toLowerCase()!=='cancelled');
    if(!scheduled.length)return false;
    const guestSchedule=scheduled.map(event=>({...event,start:timeLabel(event.start),end:timeLabel(event.end)}));
    return music.publishedLineupNeedsRefresh(scheduled,guestSchedule,now);
  }
  let state, baseline = {events: []}, savedState, revision = null, updatedAt = '', view = 'overview', filter = '', activeOrder = null, editorSubmit = null, editorOpener = null, editorCloseFocus = null, editorPending = false, editorDirty = false, editorInvalidated = false, editorFailureMessage = '', deferredLoginMessage = '', inlineRecovery = null, loggedIn = false, saving = false, refreshing = false, needsRefresh = false, allowPageLeave = false, toastTimer;
  const workspace = $('#workspace');
  const dialog = $('#editor-dialog');
  const form = $('#editor-form');
  const ownerSidebar = $('.owner-sidebar');
  const ownerNavigation = $('#owner-navigation') || $('.owner-nav');
  const ownerNavToggle = $('#owner-nav-toggle');
  const ownerNavCurrent = $('#owner-nav-current');
  const ownerViews = ['overview','menu','music','hours','inventory','purchases','team','activity','settings','website','schedule','backups'];
  let extra;
  function syncSkipLink(ownerVisible) { const skip=$('#owner-skip-link'); if(!skip)return; skip.href=ownerVisible?'#workspace':'#login-title'; skip.textContent=ownerVisible?'Skip to owner workspace':'Skip to sign-in'; }
  function status(message) { const el = $('#owner-status'); el.textContent = message; el.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('visible'),6000); }
  function setBusy(active) {
    $('#owner-shell')?.setAttribute('aria-busy', active ? 'true' : 'false');
    if (active) {
      $$('button, input, select, textarea', $('#owner-shell')).forEach(control => {
        if (!control.disabled) {
          control.disabled = true;
          control.dataset.cloudSaveDisabled = 'true';
        }
      });
    } else {
      $$('[data-cloud-save-disabled="true"]', $('#owner-shell')).forEach(control => {
        control.disabled = false;
        delete control.dataset.cloudSaveDisabled;
      });
    }
  }
  function setSaving(active) { saving = active; setBusy(active); }
  function editorPersistenceFailed() {
    if (editorPending) editorInvalidated = true;
    return false;
  }
  function deferOrShowLogin(loginMessage, editorMessage) {
    if ((editorPending && dialog.open) || inlineRecovery) {
      deferredLoginMessage = loginMessage;
      if (editorPending && dialog.open) editorFailureMessage = editorMessage;
      else status(editorMessage || loginMessage);
      return true;
    }
    showLogin(loginMessage);
    return false;
  }
  function showDeferredLogin() {
    const message = deferredLoginMessage;
    deferredLoginMessage = '';
    if (!message) return false;
    showLogin(message);
    return true;
  }
  function workspacePayload(payload) {
    if (payload?.state && typeof payload.state === 'object') {
      ['scheduledChanges','promotions','changeHistory'].forEach(field => {
        if (!Array.isArray(payload.state[field])) payload.state[field] = [];
      });
    }
    if (!payload || !Number.isInteger(payload.revision) || payload.revision < 1 || !M.isUsableState(payload.state)) {
      throw new Error('The shared workspace returned incomplete data. Refresh and try again.');
    }
    return payload;
  }
  function applyWorkspace(payload) {
    const next = workspacePayload(payload);
    state = structuredClone(next.state);
    savedState = structuredClone(next.state);
    revision = next.revision;
    updatedAt = typeof next.updatedAt === 'string' ? next.updatedAt : '';
    needsRefresh = false;
  }
  async function persist(message = '') {
    if (saving) {
      status('A save is already in progress. Wait for it to finish, then try again.');
      return editorPersistenceFailed();
    }
    if (refreshing) {
      if (savedState) state = structuredClone(savedState);
      status('The shared workspace is refreshing. Wait for it to finish, then make the change again.');
      render();
      return editorPersistenceFailed();
    }
    if (needsRefresh) {
      if (savedState) state = structuredClone(savedState);
      status('Reload the shared workspace before making another change.');
      render();
      return editorPersistenceFailed();
    }
    const previous = savedState ? structuredClone(savedState) : null;
    const candidate = structuredClone(state);
    if (message) M.addActivity(candidate, message);
    if (!M.isUsableState(candidate)) {
      if (previous) state = previous;
      status('That change would leave the workspace in an invalid state, so it was undone.');
      render();
      return editorPersistenceFailed();
    }
    setSaving(true);
    try {
      const response = await API.saveWorkspace(revision, candidate);
      applyWorkspace(response);
      status(message ? `${message} · saved for everyone.` : 'Workspace saved for everyone.');
      render();
      return true;
    } catch (error) {
      if (error?.status === 409) {
        try {
          applyWorkspace(error.payload?.error?.details || error.payload);
          status('Another device saved first. Your change was not saved; the latest shared version is now loaded.');
        } catch {
          if (previous) state = previous;
          needsRefresh = true;
          status('Another device saved first, but its latest version could not be loaded. Refresh before editing again.');
        }
      } else if (!error?.status || error.status >= 500) {
        try {
          applyWorkspace(await API.getWorkspace());
          status('The save response could not be confirmed. The latest shared workspace has been reloaded; review it before continuing.');
        } catch (refreshError) {
          if (previous) state = previous;
          needsRefresh = true;
          if (refreshError?.status === 401) deferOrShowLogin(
            'Your owner session expired. Sign in again; the last save could not be confirmed.',
            'Your owner session expired, and the save result could not be confirmed. Copy anything you need from this form, then close the editor, sign in again, and review the latest saved details.'
          );
          else status('Could not confirm whether the save reached the server. Reload the shared workspace before editing again.');
        }
      } else {
        if (previous) state = previous;
        if (error?.status === 401) {
          deferOrShowLogin(
            'Your owner session expired. Sign in again; the unsaved change was undone.',
            'Your owner session expired, so this edit was not saved. Copy anything you need from this form, then close the editor and sign in again.'
          );
        } else {
          status(`${error?.message || 'The shared workspace rejected that change.'} The local change was undone.`);
        }
      }
      render();
      return editorPersistenceFailed();
    } finally {
      setSaving(false);
    }
  }
  const button = (label,action,id='',kind='secondary',ariaLabel='') => `<button type="button" class="button ${kind}" data-action="${action}"${id ? ` data-id="${esc(id)}"` : ''}${ariaLabel ? ` aria-label="${esc(ariaLabel)}"` : ''}>${label}</button>`;
  const preview = (file='index.html',label='Review website ↗') => `<a class="button secondary" href="${file}?owner-preview=1">${label}</a>`;
  const empty = (title,text) => `<div class="empty-state"><h3>${title}</h3><p>${text}</p></div>`;
  const pill = (value,kind='') => `<span class="status-pill ${kind}">${esc(value)}</span>`;
  const heading = (title,description,actions='') => `<div class="page-heading"><div><p class="eyebrow">MANAGEMENT</p><h1>${title}</h1><p>${description}</p></div><div class="row-actions">${actions}</div></div>`;
  const panel = (title,body,action='') => `<section class="panel"><div class="panel-heading"><h2>${title}</h2>${action}</div>${body}</section>`;
  const field = (name,label,value='',type='text',extra='') => `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  const area = (name,label,value='',extra='') => `<label class="field full">${label}<textarea name="${name}" rows="3" maxlength="1000" ${extra}>${esc(value)}</textarea></label>`;
  const select = (name,label,options,value='') => `<label class="field">${label}<select name="${name}">${options.map(x => {const [v,t] = Array.isArray(x) ? x : [x,x]; return `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`;}).join('')}</select></label>`;
  const check = (name,label,on,ariaLabel='') => `<label class="check-field"><input name="${name}" type="checkbox"${on ? ' checked' : ''}${ariaLabel ? ` aria-label="${esc(ariaLabel)}"` : ''}> ${label}</label>`;
  const listRow = (title,detail,actions='',tag='') => `<div class="list-row"><div class="row-main"><h3>${esc(title)}</h3><p>${detail}</p>${tag}</div><div class="row-actions">${actions}</div></div>`;
  function safeImage(src) {
    const resolved = API?.assetUrl(src, '') || '';
    const imagePrefix = `${API.base}/api/v1/images/`;
    const allowed = /^(assets\/[a-zA-Z0-9._-]+|data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+)$/.test(resolved) ||
      (resolved.startsWith(imagePrefix) && /^[a-f0-9]{64}\.(webp|png|jpg)$/.test(resolved.slice(imagePrefix.length)));
    return allowed ? resolved : 'assets/stage.webp';
  }
  function buildInlineRecovery(formId,data) {
    if(formId==='hours-form'){
      return {view:'hours',rows:state.hours.map((hours,index)=>[
        hours.day,
        data[`closed-${index}`] ? 'Closed' : `${timeLabel(data[`open-${index}`])}–${timeLabel(data[`close-${index}`])} Central`
      ])};
    }
    if(formId==='settings-form'){
      return {view:'settings',rows:[
        ['Phone number',String(data.phone || '').trim()],
        ['Address',String(data.address || '').trim()],
        ['Homepage notice',String(data.announcement || '').trim() || 'Blank — hidden from the homepage']
      ]};
    }
    return null;
  }
  function renderInlineRecovery(targetView) {
    if(!inlineRecovery || inlineRecovery.view!==targetView)return '';
    const rows=inlineRecovery.rows.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('');
    const sessionCopy=deferredLoginMessage
      ? '<p>Your owner session expired during the save. Copy any values you need, then sign in again and compare them with the last confirmed shared state.</p>'
      : '<p>The save was rejected, conflicted with another device, or could not be confirmed. These values were not reapplied. The editable form below shows the last confirmed shared state.</p>';
    const dismissLabel=deferredLoginMessage?'Done — sign in again':'Dismiss submitted copy';
    return `<section class="notice owner-tools" aria-label="Submitted values from the last save attempt"><strong>Keep a copy of these submitted values.</strong>${sessionCopy}<dl class="backup-summary">${rows}</dl>${button(dismissLabel,'dismiss-inline-recovery','','quiet',deferredLoginMessage?'Finish reviewing the submitted values and sign in again':'Dismiss the submitted values copy')}</section>`;
  }
  function finishInlineSave(recovery,saved) {
    const hadRecovery=Boolean(inlineRecovery);
    inlineRecovery=saved?null:recovery;
    if(!saved || hadRecovery)render();
    return saved;
  }
  function searchBar(label,placeholder,extra='') { return `<div class="toolbar"><label class="field">${label}<input id="list-search" type="search" value="${esc(filter)}" placeholder="${placeholder}" autocomplete="off"></label>${extra}</div><p id="result-count" class="result-count" role="status"></p>`; }
  function setEditorPending(active) {
    editorPending = active;
    dialog.setAttribute('aria-busy', active ? 'true' : 'false');
    const save = $('#editor-save');
    if (active) {
      save.dataset.idleLabel = save.textContent;
      save.textContent = 'Working…';
    } else if (save.dataset.idleLabel) {
      save.textContent = save.dataset.idleLabel;
      delete save.dataset.idleLabel;
    }
    if (active) {
      $$('button, input, select, textarea', dialog).forEach(control => {
        if (!control.disabled) {
          control.disabled = true;
          control.dataset.editorSubmitDisabled = 'true';
        }
      });
    } else {
      $$('[data-editor-submit-disabled="true"]', dialog).forEach(control => {
        control.disabled = false;
        delete control.dataset.editorSubmitDisabled;
      });
    }
  }
  function openEditor(title,fields,callback,saveText='Save changes') {
    setEditorPending(false);
    editorDirty = false;
    editorInvalidated = false;
    editorFailureMessage = '';
    hideEditorDiscardPrompt();
    editorOpener = document.activeElement; editorSubmit = callback;
    $('#editor-title').textContent = title; $('#editor-fields').innerHTML = `<p id="editor-error" role="alert" class="login-error"></p>${fields}`;
    $('#editor-save').textContent = saveText; $('#editor-save').disabled = false;
    dialog.showModal(); document.body.classList.add('dialog-open');
  }
  function confirmation(title,body,callback,label) { openEditor(title,body,callback,label); }
  function setEditorDecisionMode(active) {
    const fields = $('#editor-fields');
    const close = $('.dialog-close', dialog);
    if (fields) fields.inert = Boolean(active);
    if (close) close.disabled = Boolean(active);
    dialog.classList[active ? 'add' : 'remove']('discard-confirmation-visible');
  }
  function canRestoreEditorFocus(target) {
    if (!target?.isConnected || !dialog.contains(target) || target.disabled || target.hidden) return false;
    return typeof target.getClientRects !== 'function' || target.getClientRects().length > 0;
  }
  function hideEditorDiscardPrompt(restoreFocus=false) {
    const warning = $('#editor-discard-warning');
    if (warning) warning.hidden = true;
    setEditorDecisionMode(false);
    if (restoreFocus) {
      const fallback = $('input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])', $('#editor-fields')) || $('.dialog-close:not([disabled])', dialog);
      const target = canRestoreEditorFocus(editorCloseFocus) ? editorCloseFocus : fallback;
      target?.focus();
    }
    editorCloseFocus = null;
  }
  function requestEditorClose() {
    if (editorPending || !dialog.open) return false;
    if (!editorDirty) { dialog.close(); return true; }
    const warning = $('#editor-discard-warning');
    if (!warning || !warning.hidden) return false;
    editorCloseFocus = document.activeElement;
    warning.hidden = false;
    setEditorDecisionMode(true);
    $('#editor-keep-editing')?.focus({preventScroll:true});
    warning.scrollIntoView({block:'nearest'});
    return false;
  }
  dialog.addEventListener('close', () => {
    setEditorPending(false);
    editorDirty = false;
    editorInvalidated = false;
    editorFailureMessage = '';
    hideEditorDiscardPrompt();
    document.body.classList.remove('dialog-open');
    if (showDeferredLogin()) return;
    const replacement = editorOpener?.dataset.action ? $$('[data-action]').find(el=>el.dataset.action===editorOpener.dataset.action && el.dataset.id===editorOpener.dataset.id) : null;
    if(editorOpener?.isConnected) editorOpener.focus({preventScroll:true});
    else if(replacement) replacement.focus({preventScroll:true});
    else if(loggedIn) workspace.focus({preventScroll:true});
    else $('#owner-username').focus({preventScroll:true});
  });
  dialog.addEventListener('cancel', event => {
    if (editorPending) { event.preventDefault(); return; }
    if (!$('#editor-discard-warning')?.hidden) { event.preventDefault(); hideEditorDiscardPrompt(true); return; }
    if (editorDirty) { event.preventDefault(); requestEditorClose(); }
  });
  $$('[data-close-dialog]').forEach(b => b.addEventListener('click', requestEditorClose));
  $('#editor-keep-editing').addEventListener('click', () => hideEditorDiscardPrompt(true));
  $('#editor-discard').addEventListener('click', () => dialog.close());
  form.addEventListener('input', () => { if (dialog.open) editorDirty = true; });
  form.addEventListener('change', () => { if (dialog.open) editorDirty = true; });
  form.addEventListener('submit',async event => {
    event.preventDefault();
    const discardWarning = $('#editor-discard-warning');
    if (discardWarning && !discardWarning.hidden) { $('#editor-keep-editing')?.focus({preventScroll:true}); return; }
    const submit = $('#editor-save'); if(submit.disabled) return;
    const data = Object.fromEntries(new FormData(form));
    editorInvalidated = false;
    editorFailureMessage = '';
    setEditorPending(true);
    try {
      await editorSubmit(data);
      if (editorInvalidated && dialog.open) {
        $('#editor-error').textContent = editorFailureMessage || 'This save could not be confirmed. Copy anything you need from this form, then close and reopen the editor to review the latest saved details before making another change.';
        $('#editor-error').scrollIntoView({block:'nearest'});
      } else {
        if(dialog.open)dialog.close();
        render();
      }
    }
    catch(error) { $('#editor-error').textContent = error.message || 'Please check the details and try again.'; $('#editor-error').scrollIntoView({block:'nearest'}); }
    finally {
      setEditorPending(false);
      if (editorInvalidated && dialog.open) {
        $('#editor-save').disabled = true;
        $('#editor-save').textContent = 'Review required';
      }
    }
  });
  function required(value,label) { const text = String(value || '').trim(); if(!text) throw new Error(`${label} is required.`); return text; }
  function numeric(value,label,min=0) { if(value === '' || !Number.isFinite(Number(value)) || Number(value) < min) throw new Error(`${label} must be a number of at least ${min}.`); return Number(value); }
  function requireCollectionRoom(collection, maximum, label) {
    if (!Array.isArray(collection) || !Number.isInteger(maximum) || collection.length >= maximum) {
      throw new Error(`The workspace supports up to ${maximum} ${label}.`);
    }
  }
  function requireCurrentState(expected) { if(state!==expected) throw new Error('The shared workspace changed while this editor was open. Reopen it and try again.'); }
  async function readPhoto(file) {
    if(!file || !file.size)return null;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>15000000)throw new Error('Choose a PNG, JPEG, or WebP photograph up to 15 MB.');
    const objectUrl=URL.createObjectURL(file);
    try {
      const photo=new Image();photo.src=objectUrl;await photo.decode();
      const ratio=Math.min(1,1600/Math.max(photo.naturalWidth,photo.naturalHeight));
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(photo.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(photo.naturalHeight*ratio));
      const context=canvas.getContext('2d');if(!context)throw new Error('The browser cannot prepare this photograph.');
      context.drawImage(photo,0,0,canvas.width,canvas.height);
      let value=canvas.toDataURL('image/webp',.86);
      if(value.length>820000)value=canvas.toDataURL('image/webp',.65);
      if(value.length>820000)throw new Error('This photograph is too detailed to store here. Choose a smaller image.');
      return value;
    } catch(error) { throw new Error(error.message || 'The photograph could not be read.'); }
    finally { URL.revokeObjectURL(objectUrl); }
  }
  function currentViewLabel() {
    const selected = ownerNavigation?.querySelector(`[data-view="${view}"]`);
    return selected?.querySelector('span:last-child')?.textContent?.trim() || selected?.textContent?.trim() || 'Today';
  }
  function syncOwnerNavigation() {
    const label = currentViewLabel();
    if (ownerNavCurrent) ownerNavCurrent.textContent = label;
    if (ownerNavToggle) {
      const open = Boolean(ownerSidebar?.classList.contains('navigation-open'));
      ownerNavToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      ownerNavToggle.setAttribute('aria-label', `${open ? 'Close' : 'Open'} owner sections. Current section: ${label}.`);
    }
  }
  function setOwnerNavigationOpen(open, returnFocus = false) {
    if (!ownerSidebar || !ownerNavToggle) return;
    ownerSidebar.classList.toggle('navigation-open', Boolean(open));
    syncOwnerNavigation();
    if (!open && returnFocus && ownerNavToggle.offsetParent !== null) ownerNavToggle.focus({preventScroll:true});
  }
  function initializeOwnerNavigation() {
    if (!ownerSidebar || !ownerNavigation || !ownerNavToggle || !ownerNavCurrent) return;
    ownerSidebar.classList.add('navigation-ready');
    ownerNavToggle.addEventListener('click', () => {
      setOwnerNavigationOpen(!ownerSidebar.classList.contains('navigation-open'));
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !dialog.open && ownerSidebar.classList.contains('navigation-open')) {
        event.preventDefault();
        setOwnerNavigationOpen(false, true);
      }
    });
    syncOwnerNavigation();
  }
  function performNavigation(next) {
    view = ownerViews.includes(next) ? next : 'overview';
    filter = '';
    activeOrder = null;
    history.replaceState(null,'','#'+view);
    setOwnerNavigationOpen(false);
    render();
    workspace.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});
    return true;
  }
  function navigate(next) {
    if(!loggedIn||saving||refreshing||editorPending) return false;
    if(inlineRecovery&&deferredLoginMessage){status('Finish reviewing the submitted-values copy, then sign in again.');return false;}
    if (!ownerViews.includes(next)) next = 'overview';
    if (next === view) {
      setOwnerNavigationOpen(false, true);
      return true;
    }
    if (hasDirtyInlineForm()) {
      const focusToggle = ownerNavToggle && ownerNavToggle.offsetParent !== null ? ownerNavToggle : null;
      confirmation('Leave without saving?',`<p>You have changes in this section that have not been saved.</p><p>Continue to <strong>${esc(currentViewButtonLabel(next))}</strong> and discard those entries?</p>`,async()=>{
        performNavigation(next);
        if (focusToggle) editorOpener = focusToggle;
      },'Discard entries and continue');
      return false;
    }
    return performNavigation(next);
  }
  function currentViewButtonLabel(next) {
    const button = ownerNavigation?.querySelector(`[data-view="${next}"]`);
    return button?.querySelector('span:last-child')?.textContent?.trim() || button?.textContent?.trim() || 'the selected section';
  }
  function confirmPageLeave(href,label='that page') {
    confirmation('Leave without saving?',`<p>You have changes in this section that have not been saved.</p><p>Continue to <strong>${esc(label)}</strong> and discard those entries?</p>`,async()=>{
      allowPageLeave = true;
      window.location.assign(href);
    },'Discard entries and leave');
  }
  function isSameDocumentAnchor(link) {
    try {
      const current = new URL(window.location.href);
      const target = new URL(link.href, current);
      return Boolean(target.hash) && target.origin === current.origin && target.pathname === current.pathname && target.search === current.search;
    } catch { return false; }
  }
  function render() {
    if(!state || !loggedIn) return;
    $$('[data-view]').forEach(b => { if(b.dataset.view === view) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
    syncOwnerNavigation();
    const screens = {overview:renderOverview,menu:renderMenu,music:renderMusic,hours:renderHours,inventory:renderInventory,purchases:renderPurchases,team:renderTeam,activity:renderActivity,settings:renderSettings,website:renderWebsite,schedule:()=>extra.renderSchedule(),backups:()=>extra.renderBackups()};
    workspace.innerHTML = (screens[view] || renderOverview)();
    if(needsRefresh) workspace.insertAdjacentHTML('afterbegin',`<p class="notice"><strong>Shared state needs to be reloaded.</strong> The last save response could not be confirmed. ${button('Reload workspace','refresh-workspace','','secondary')}</p>`);
    if($('#list-search')) applyFilter();
    extra?.afterRender?.(view);
  }
  function renderOverview() {
    const low = M.lowStock(state); const future = [...state.events.filter(e => e.status !== 'Cancelled' && e.date >= dayKey()),...liveCalendarCandidates(state,baseline)].sort((a,b)=>a.date.localeCompare(b.date)||inputTime(a.start).localeCompare(inputTime(b.start)));
    const pending = state.orders.filter(o => o.status === 'Draft' || o.status === 'Submitted (demo)');
    return heading('Today.','Menu, shows, stock, and anything that needs attention.',preview()) +
      `<div class="stat-grid"><div class="stat"><span>Menu available</span><strong>${state.menu.filter(i=>i.available).length}<small> / ${state.menu.length}</small></strong><p>Items on the website</p></div><div class="stat"><span>On the calendar</span><strong>${future.length}</strong><p>Upcoming published shows</p></div><div class="stat"><span>Stock to review</span><strong>${low.length}</strong><p>Sample items at reorder level</p></div><div class="stat"><span>Orders in progress</span><strong>${pending.length}</strong><p>Draft or simulated submission</p></div></div>` +
      `<div class="split">${panel('Common tasks.',`<div class="row-list">${listRow('Update a dish','Change a price, description, or availability.',button('Edit menu →','nav-menu'))}${listRow('Add or edit a show','Set the artist, photograph, date, and set times.',button('Manage music →','nav-music'))}${listRow('Guest requests & clicks','Review direct website requests and measured actions.','<button type="button" class="button secondary" data-view="activity" id="guest-inbox">Open guest report →</button>')}${listRow('Create a sample order','Build an order and receive it into sample stock.',button('Start an order →','new-order'))}</div>`)}` +
      `${panel('Low stock.',low.length ? `<p class="muted">Sample counts, suppliers, and prices.</p><div class="row-list">${low.slice(0,3).map(i=>listRow(i.name,`${i.onHand} ${esc(i.unit)} on hand · target ${i.par}`,button('Review','edit-stock',i.id,'secondary',`Review ${i.name}`),pill('Low stock','warning'))).join('')}</div>` : empty('No low-stock items.','Every sample item is above its reorder level.'),button('All inventory →','nav-inventory'))}</div>` +
      `<div class="split">${panel('Next show.',future[0] ? `<div class="event-feature"><img src="${esc(safeImage(future[0].image))}" alt="${esc(future[0].name)}"><div><p class="eyebrow">${esc(dateLabel(future[0].date))}</p><h3>${esc(future[0].name)}</h3><p>${esc(timeLabel(future[0].start))}–${esc(timeLabel(future[0].end))} Central</p>${button('Edit show','edit-event',future[0].id)}</div></div>` : empty('No upcoming shows.','Add a show to publish it on the website.'))}${panel('Recent changes.',activityRows(4),button('All activity →','nav-activity'))}</div>`;
  }
  function renderMenu() {
    const scheduled=[...(state.scheduledChanges || [])].sort((a,b)=>`${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
    return heading('Menu.','Edit dishes and prices, or mark an item sold out to hide it from the guest menu.',button('Add a dish','new-menu','','') + preview('menu.html','Review menu ↗')) +
    searchBar('Find a dish','Name, category, or ingredient') + `<div class="row-list panel">${state.menu.map(i=>`<article data-search="${esc([i.name,i.category,i.description].join(' ').toLowerCase())}" class="list-row"><div class="row-main"><p class="eyebrow">${esc(i.category)}</p><h3>${esc(i.name)}</h3><p>${esc(i.description)}</p><strong>${esc(i.price || 'Ask for current pricing')}</strong></div><div class="row-actions">${pill(i.available ? 'Available' : 'Sold out',i.available ? 'good':'warning')}${button('Edit','edit-menu',i.id,'secondary',`Edit ${i.name}`)}${button('Schedule change','schedule-menu',i.id,'secondary',`Schedule a change for ${i.name}`)}<button class="button quiet" data-action="toggle-menu" data-id="${esc(i.id)}" aria-label="${i.available ? 'Mark sold out' : 'Mark available'}: ${esc(i.name)}">${i.available ? 'Mark sold out' : 'Back in stock'}</button></div></article>`).join('')}</div><div id="search-empty" hidden>${empty('No dishes found.','Try another name or clear the search.')}</div>`+
      panel('Scheduled menu changes.',scheduled.length?`<div class="row-list">${scheduled.map(change=>{const current=state.menu.find(item=>item.id===change.targetId);const scheduleStatus=M.scheduledChangeStatus(state,change);return listRow(current?.name || 'Removed menu item',`${esc(dateLabel(change.date))} at ${esc(timeLabel(change.time))} Central · ${esc(change.patch.price || 'No listed price')} · ${change.patch.available?'Available':'Sold out'}`,button('Remove','remove-scheduled-change',change.id,'quiet','Remove scheduled menu change'),pill(scheduleStatus.label,scheduleStatus.code==='live'||scheduleStatus.code==='applied'?'good':scheduleStatus.code==='blocked'?'warning':''));}).join('')}</div>`:empty('No scheduled changes.','Choose “Schedule change” on a dish to publish future pricing or availability automatically.'));
  }
  function editMenu(id) {
    const editState=state;
    const item = state.menu.find(i=>i.id===id); const categories = [...new Set(state.menu.map(i=>i.category))];
    openEditor(item ? 'Edit menu item' : 'Add a dish',`<div class="field-grid">${field('name','Dish name',item?.name,'text','required maxlength="100"')}${field('category','Category',item?.category || categories[0] || 'Specials','text','required maxlength="100" list="menu-categories"')}<datalist id="menu-categories">${categories.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist>${field('price','Price / sizes',item?.price,'text','maxlength="180" placeholder="Bowl 11.99"')}${area('description','Description',item?.description)}${field('upload','Dish photograph','','file','accept="image/png,image/jpeg,image/webp"')}${field('imageAlt','Describe the photograph',item?.imageAlt,'text','maxlength="240"')}${item?.image?`<div class="field full"><img class="editor-photo" src="${esc(safeImage(item.image))}" alt="${esc(item.imageAlt || item.name)}">${check('removeImage','Remove this photograph',false)}</div>`:''}${check('available','Available on the website',item?.available ?? true)}<p class="muted full">Choose an existing category or type a new one. Unavailable dishes stay here for later use. Photos are resized automatically and displayed without cropping.</p></div>`,async data=>{
      const upload=$('input[name=upload]',form).files[0];
      const image=upload?await readPhoto(upload):(data.removeImage?'':item?.image || '');
      requireCurrentState(editState);
      const values = {name:required(data.name,'Dish name'),category:required(data.category,'Category'),price:data.price.trim(),description:data.description.trim(),available:!!data.available,image,imageAlt:data.imageAlt.trim()};
      if(item) { M.recordChange(state,'menu',item.id,`Menu item: ${item.name}`,item); Object.assign(item,values); }
      else { requireCollectionRoom(state.menu,M.limits.menuItems,'menu items'); state.menu.push({id:M.id('menu'),...values}); } await persist(`${item ? 'Updated' : 'Added'} ${values.name}`);
    });
  }
  function scheduleMenuChange(itemId) {
    const item=state.menu.find(candidate=>candidate.id===itemId);
    if(!item)throw new Error('That menu item is no longer available.');
    const categories=[...new Set(state.menu.map(candidate=>candidate.category))];
    openEditor('Schedule menu change',`<p class="notice">The saved values will replace this menu item at the selected Central time. Until then, guests keep seeing the current version.</p><div class="field-grid">${field('date','Publish date',dayKey(),'date',`required min="${dayKey()}"`)}${field('time','Publish time','11:00','time','required')}${field('name','Dish name',item.name,'text','required maxlength="100"')}${field('category','Category',item.category,'text','required maxlength="100" list="scheduled-menu-categories"')}<datalist id="scheduled-menu-categories">${categories.map(category=>`<option value="${esc(category)}"></option>`).join('')}</datalist>${field('price','Price / sizes',item.price,'text','maxlength="180"')}${area('description','Description',item.description)}${check('available','Available on the website',item.available)}</div>`,async data=>{
      const patch={...item,name:required(data.name,'Dish name'),category:required(data.category,'Category'),price:data.price.trim(),description:data.description.trim(),available:!!data.available};
      M.scheduleMenuChange(state,{targetId:item.id,date:data.date,time:data.time,patch});
      await persist();
    },'Schedule change');
  }
  function renderMusic() {
    const events = [...state.events].sort((a,b)=>a.date.localeCompare(b.date));
    const calendarCandidates=liveCalendarCandidates(state,baseline);
    const fallbackNotice=!calendarCandidates.length && sharedScheduleNeedsOfficialFallback(state.events)
      ? '<p class="notice"><strong>No upcoming shows are published from this workspace.</strong> Add the next show before relying on the public calendar. The records below remain available for editing.</p>'
      : '';
    const imports=calendarCandidates.length?panel('From the live calendar.',`<p class="muted">Open a current listing to add cover, seating, age, artist, or ticket details. Nothing is copied into the workspace until you save.</p><div class="row-list">${calendarCandidates.map(event=>listRow(event.name,`${esc(dateLabel(event.date))} · ${esc(timeLabel(event.start))}–${esc(timeLabel(event.end))} Central`,button('Add details','import-live-event',event.id,'secondary',`Add details for ${event.name}`),pill(event.genre || 'Live music'))).join('')}</div>`):'';
    return heading('Live music.','Add or edit artists, photos, dates, set times, and guest details.',button('Add a show','new-event','','') + preview('music.html','Review calendar ↗')) +
      `<p class="notice">Successful saves update the live music calendar on this website.</p>${fallbackNotice}${imports}<div class="card-grid">${events.map(e=>`<article class="item-card event-card"><div class="photo-tile"><img src="${esc(safeImage(e.image))}" alt="${esc(e.name)}" loading="lazy"></div><div class="item-body"><div class="item-meta"><time datetime="${esc(e.date)}">${esc(dateLabel(e.date))}</time>${pill(e.status,e.status === 'Cancelled' ? 'warning' : 'good')}</div><h2>${esc(e.name)}</h2><p>${esc(e.genre || 'Live music')}</p><strong>${esc(timeLabel(e.start))}–${esc(timeLabel(e.end))} Central</strong>${[e.cover,e.seating,e.age].filter(Boolean).length?`<p>${[e.cover,e.seating,e.age].filter(Boolean).map(esc).join(' · ')}</p>`:''}<div class="row-actions">${button('Edit show','edit-event',e.id,'secondary',`Edit ${e.name}`)}${button(e.status === 'Cancelled' ? 'Restore show' : 'Cancel show',e.status === 'Cancelled' ? 'restore-event':'cancel-event',e.id,'quiet',`${e.status === 'Cancelled' ? 'Restore' : 'Cancel'} ${e.name}`)}</div></div></article>`).join('')}</div>${!events.length&&!calendarCandidates.length ? empty('No shows yet.','Add the first show to your calendar.') : ''}`;
  }
  function editEvent(id, sourceEvent=null) {
    const editState = state;
    const item = state.events.find(i=>i.id===id);
    const seed = item || sourceEvent;
    const photos = [...new Map([...(baseline?.events || []),...state.events].map(e=>[e.image,[e.image,e.name]])).values()]; photos.unshift(['assets/stage.webp','Tolbert’s stage']);
    if(seed?.image && !photos.some(p=>p[0]===seed.image)) photos.unshift([seed.image,seed.name || 'Current photo']);
    openEditor(item ? 'Edit the show' : sourceEvent ? 'Add details from live calendar' : 'Add a show',`${sourceEvent?'<p class="notice">This listing came from the current calendar. Review it, add any useful details, and save only when it is ready.</p>':''}<div class="field-grid">${field('name','Artist / band name',seed?.name,'text','required maxlength="120"')}${field('genre','Genre / short description',seed?.genre,'text','maxlength="140"')}${field('date','Show date',seed?.date || dayKey(),'date','required')}${select('status','Status',['Scheduled','Cancelled'],seed?.status || 'Scheduled')}${field('start','Set starts',inputTime(seed?.start),'time','required')}${field('end','Set ends',inputTime(seed?.end || '22:00'),'time','required')}${field('cover','Cover charge',seed?.cover,'text','maxlength="240" placeholder="No cover or $10 at the door"')}${field('seating','Seating details',seed?.seating,'text','maxlength="240" placeholder="First come, first served"')}${field('age','Age policy',seed?.age,'text','maxlength="80" placeholder="All ages"')}${field('artistUrl','Artist website',seed?.artistUrl,'url','maxlength="500" placeholder="https://…"')}${field('ticketUrl','Ticket link',seed?.ticketUrl,'url','maxlength="500" placeholder="https://…"')}${select('image','Artist photograph',photos,seed?.image || 'assets/stage.webp')}${field('upload','Or upload a photograph','','file','accept="image/png,image/jpeg,image/webp"')}<p class="field full muted">Use a photo of the actual artist. Images are shown in full, with dates and names outside the photograph. Choose a PNG, JPEG, or WebP up to 15 MB; the workspace resizes it automatically.</p></div>`,async data=>{
      const name = required(data.name,'Artist name'); let image = data.image;
      const upload = $('input[name=upload]',form).files[0];
      if(upload) image=await readPhoto(upload);
      requireCurrentState(editState);
      if(data.start === data.end) throw new Error('Start and end times must be different. A set ending earlier than it starts is treated as ending the next day.');
      for(const key of ['artistUrl','ticketUrl']){const value=String(data[key] || '').trim();if(value){let url;try{url=new URL(value);}catch{throw new Error(`${key==='artistUrl'?'Artist website':'Ticket link'} must be a complete HTTPS address.`);}if(url.protocol!=='https:')throw new Error(`${key==='artistUrl'?'Artist website':'Ticket link'} must start with https://.`);}}
      const values = {name,genre:data.genre.trim(),date:data.date,start:data.start,end:data.end,image,status:data.status,cover:data.cover.trim(),seating:data.seating.trim(),age:data.age.trim(),artistUrl:data.artistUrl.trim(),ticketUrl:data.ticketUrl.trim()};
      if(item) { M.recordChange(state,'event',item.id,`Show: ${item.name}`,item); Object.assign(item,values); }
      else { requireCollectionRoom(state.events,M.limits.events,'shows'); state.events.push({id:sourceEvent?.id?.startsWith('feed-') ? sourceEvent.id : M.id('show'),...values}); } await persist(`${item ? 'Updated' : sourceEvent ? 'Added details for' : 'Added'} show: ${name}`);
    });
  }
  function renderHours() {
    return heading('Hours.','Set regular hours, holiday hours, and one-time closures.',preview('index.html','Review hours ↗')) +
      renderInlineRecovery('hours')+
      `<div class="split">${panel('Weekly hours.',`<form id="hours-form"><div class="row-list">${state.hours.map((h,i)=>`<div class="hours-editor"><strong>${esc(h.day)}</strong><div class="field-grid">${field('open-'+i,'Opens',h.open,'time',`required aria-label="${esc(h.day)} opens"`)}${field('close-'+i,'Closes',h.close,'time',`required aria-label="${esc(h.day)} closes"`)}${check('closed-'+i,'Closed',h.closed,`${h.day} closed`)}</div></div>`).join('')}</div><p class="muted">All times are Central. 12:00 AM means midnight at the end of the day.</p><button class="button" type="submit">Save weekly hours</button></form>`)}` +
      `${panel('Special dates.',`<p>A holiday or one-time closure overrides the weekly hours for that date.</p><div class="row-list">${state.exceptions.map(e=>listRow(dateLabel(e.date),`${esc(e.label)} · ${e.closed ? 'Closed' : `${esc(timeLabel(e.open))}–${esc(timeLabel(e.close))}`}`,button('Edit','edit-exception',e.id,'secondary',`Edit special hours for ${dateLabel(e.date)}`)+button('Remove','remove-exception',e.id,'quiet',`Remove special hours for ${dateLabel(e.date)}`))).join('') || empty('No exceptions yet.','Add holiday hours or a one-time closure.')}</div>`,button('Add special date','new-exception'))}</div>`;
  }
  function editException(id) {
    const item = state.exceptions.find(i=>i.id===id);
    openEditor('Special hours',`<div class="field-grid">${field('date','Date',item?.date || dayKey(),'date','required')}${field('label','Label',item?.label,'text','required maxlength="100" placeholder="Holiday hours"')}${field('open','Opens',item?.open || '11:00','time','required')}${field('close','Closes',item?.close || '21:00','time','required')}${check('closed','Closed all day',item?.closed ?? true)}</div>`,async data=>{
      if(state.exceptions.some(e=>e.date===data.date && e.id!==id)) throw new Error('That date already has special hours. Edit the existing entry.');
      const values={date:data.date,label:required(data.label,'Label'),open:data.open,close:data.close,closed:!!data.closed};
      if(!values.closed && values.open===values.close) throw new Error('Opening and closing times must be different.');
      if(item) Object.assign(item,values); else { requireCollectionRoom(state.exceptions,M.limits.exceptions,'special dates'); state.exceptions.push({id:M.id('hours'),...values}); } await persist(`Saved special hours for ${dateLabel(data.date)}`);
    });
  }
  function renderInventory() {
    return heading('Inventory.','Review sample stock counts, reorder levels, costs, and receiving.',button('Add stock item','new-stock','','')+button('Create purchase order','new-order')) +
      `<p class="notice">Illustrative inventory and suppliers. These are not Tolbert’s actual stock counts, vendors, or purchase prices.</p>` +
      searchBar('Find stock','Item name or supplier',`<button class="button quiet" data-action="low-stock">Show low stock</button><button class="button quiet" data-action="clear-search">Show all</button>`) +
      `<div class="row-list panel">${state.inventory.map(i=>`<article class="list-row" data-search="${esc((i.name+' '+i.vendor+(!i.archived && i.onHand<=i.reorderAt?' low stock':'')).toLowerCase())}"><div class="row-main"><p class="eyebrow">${esc(i.vendor)}</p><h3>${esc(i.name)}</h3><p>${esc(i.unit)} · ${cash(i.cost)} per unit</p><p>Reorder at ${i.reorderAt} · target ${i.par}</p></div><div class="stock-count"><strong>${i.onHand}</strong><span>${esc(i.unit)} on hand</span></div><div class="row-actions">${pill(i.archived?'Archived':i.onHand<=i.reorderAt ? 'Low stock':'Stocked',i.archived?'':i.onHand<=i.reorderAt ? 'warning':'good')}${button('Update stock','edit-stock',i.id,'secondary',`Update ${i.name} stock`)}${button(i.archived?'Restore':'Archive','toggle-stock',i.id,'quiet',`${i.archived?'Restore':'Archive'} ${i.name}`)}</div></article>`).join('')}</div><div id="search-empty" hidden>${empty('No stock matches.','Clear the filter or search by item or supplier.')}</div>`;
  }
  function editStock(id) {
    const item = state.inventory.find(i=>i.id===id);
    openEditor(item ? 'Update stock item' : 'Add a stock item',`<p class="notice">Illustrative inventory only. Counts and costs are not connected to Tolbert’s actual stock.</p><div class="field-grid">${field('name','Item name',item?.name,'text','required maxlength="100"')}${field('vendor','Sample supplier',item?.vendor || 'Demo food supplier','text','required maxlength="100"')}${field('unit','Unit',item?.unit || 'case','text','required maxlength="40"')}${field('cost','Cost per unit ($)',item?.cost ?? 0,'number','required min="0" step="0.01" max="100000"')}${field('onHand','On hand',item?.onHand ?? 0,'number','required min="0" step="0.01" max="100000"')}${field('reorderAt','Reorder at',item?.reorderAt ?? 2,'number','required min="0" step="0.01" max="100000"')}${field('par','Target stock',item?.par ?? 10,'number','required min="0" step="0.01" max="100000"')}</div>`,async data=>{
      const values={name:required(data.name,'Item name'),vendor:required(data.vendor,'Supplier'),unit:required(data.unit,'Unit'),cost:numeric(data.cost,'Cost'),onHand:numeric(data.onHand,'On hand'),reorderAt:numeric(data.reorderAt,'Reorder level'),par:numeric(data.par,'Target stock')};
      if(values.par < values.reorderAt) throw new Error('Target stock must be at least the reorder level.');
      if(item && values.vendor !== item.vendor && state.orders.some(order=>order.lines.some(line=>line.itemId===item.id))) throw new Error('The supplier cannot be changed after this item has been used in a simulated order.');
      if(item) Object.assign(item,values); else { requireCollectionRoom(state.inventory,M.limits.inventoryItems,'inventory items'); state.inventory.push({id:M.id('stock'),...values}); } await persist(`Updated stock: ${values.name}`);
    });
  }
  function renderPurchases() {
    if(activeOrder) return renderOrder(state.orders.find(o=>o.id===activeOrder));
    return heading('Purchase orders.','Create a sample order, review it, simulate submission, and receive it.',button('New purchase order','new-order','','')) +
      `<p class="notice">All purchase orders are simulated. No supplier is contacted, no payment is taken, and no restaurant stock is changed.</p>` +
      panel('Purchase orders.',state.orders.length ? `<div class="row-list">${[...state.orders].reverse().map(o=>listRow(o.number,`${esc(o.vendor)} · ${o.lines.length} line${o.lines.length===1?'':'s'} · ${cash(M.orderTotal(o))}`,button('Open order','open-order',o.id,'secondary',`Open ${o.number}`),pill(o.status,o.status==='Received'?'good':o.status==='Cancelled'?'':'warning'))).join('')}</div>` : empty('No purchase orders.','Choose a sample supplier and quantities to create one. You can review it before simulating submission.'));
  }
  function renderOrder(o) {
    if(!o){activeOrder=null;return renderPurchases();}
    let actions=button('All purchase orders','all-orders');
    if(o.status==='Draft') actions+=button('Edit draft','edit-order',o.id)+button('Simulate submission','submit-order',o.id,'');
    if(o.status==='Submitted (demo)') actions+=button('Receive stock','receive-order',o.id,'');
    if(['Draft','Submitted (demo)'].includes(o.status)) actions+=button('Cancel order','cancel-order',o.id,'quiet');
    actions+=button('Download CSV','export-order',o.id,'quiet');
    return heading(esc(o.number),esc(o.vendor),actions)+`<p class="notice">Simulated purchase order · nothing is sent to a supplier and no payment is taken.</p>`+
      panel('Order details.',`<div class="item-meta">${pill(o.status,o.status==='Received'?'good':'warning')}<span>${new Date(o.createdAt).toLocaleDateString('en-US')}</span></div><div class="order-lines">${o.lines.map(l=>`<div class="order-line"><div><h3>${esc(l.name)}</h3><p>${l.quantity} × ${esc(l.unit)} at ${cash(l.unitCost)}</p></div><strong>${cash(l.quantity*l.unitCost)}</strong></div>`).join('')}</div><div class="totals"><span>Items subtotal</span><strong>${cash(M.orderTotal(o))}</strong></div><p class="muted">Sample prices. Taxes, freight, and supplier terms are not included.</p>${o.notes ? `<p><strong>Notes</strong><br>${esc(o.notes)}</p>`:''}<div class="progress-steps"><span>1 · Draft</span><span>2 · Simulated submission</span><span>3 · Stock received</span></div>${o.status==='Received'?'<p class="notice">This order has been received into the illustrative inventory. It cannot be received twice.</p>':''}`);
  }
  function newOrder(orderId) {
    const existing=typeof orderId==='string'?state.orders.find(o=>o.id===orderId):null;
    if(existing && existing.status!=='Draft')throw new Error('Only draft orders can be edited. Completed orders retain their original record.');
    const stock=state.inventory.filter(i=>!i.archived || existing?.lines.some(l=>l.itemId===i.id));
    const vendors=[...new Set(stock.map(i=>i.vendor))];
    if(!vendors.length){status('Add a stock item and supplier first.');navigate('inventory');return;}
    openEditor(existing?'Edit purchase draft':'Build a purchase order',`<p class="notice">Nothing is sent to a supplier. Saving uses the current inventory unit costs shown below.</p>${select('vendor','Supplier',vendors,existing?.vendor || vendors[0])}<div id="purchase-items"></div>${area('notes','Order notes',existing?.notes)}<div class="totals"><span>Items subtotal</span><strong id="draft-total">${cash(0)}</strong></div>`,async data=>{
      const lines=stock.filter(i=>i.vendor===data.vendor).map(i=>({itemId:i.id,quantity:Number(data['qty-'+i.id])})).filter(l=>l.quantity!==0);
      const input={vendor:data.vendor,lines,notes:data.notes.trim()};
      const order=existing?M.updateDraftOrder(state,existing.id,input):M.createOrder(state,input); activeOrder=order.id; view='purchases'; await persist();
    },existing?'Save draft':'Create draft order');
    function drawItems(){const vendor=$('select[name=vendor]',form).value; $('#purchase-items').innerHTML=`<div class="order-lines">${stock.filter(i=>i.vendor===vendor).map(i=>`<div class="order-line"><div><h3>${esc(i.name)}</h3><p>${i.onHand} ${esc(i.unit)} on hand · target ${i.par}</p><span>${cash(i.cost)} / ${esc(i.unit)}</span></div>${field('qty-'+i.id,'Quantity',existing?(existing.lines.find(l=>l.itemId===i.id)?.quantity || 0):(i.onHand<=i.reorderAt?Math.ceil(Math.max(0,i.par-i.onHand)):0),'number',`min="0" step="1" max="10000" required aria-label="Quantity of ${esc(i.name)}"`)}</div>`).join('')}</div>`;total();}
    function total(){let amount=0;state.inventory.forEach(i=>{const el=$(`[name="qty-${i.id}"]`,form);if(el)amount+=Math.round(i.cost*100)*(Number(el.value)||0);});$('#draft-total').textContent=cash(amount/100);}
    $('select[name=vendor]',form).addEventListener('change',drawItems); $('#purchase-items').addEventListener('input',total);drawItems();
  }
  function renderTeam() {
    return heading('Team.','Review the sample roles and permissions.',button('Add sample team member','new-teammate','',''))+
      `<p class="notice">Team entries illustrate permissions. They do not invite people or create working accounts; Steven’s account is the only one that can sign in.</p>`+
      panel('People & roles.',`<div class="row-list">${state.team.map(t=>listRow(t.name,`${esc(t.role)} · ${t.role==='Owner'?'All available controls':t.role==='Manager'?'Operations, stock, and purchase drafts':'Menu, music, and hours'}`,button(t.id==='steven'?'Edit profile':'Edit role','edit-teammate',t.id,'secondary',`${t.id==='steven'?'Edit profile for':'Edit role for'} ${t.name}`)+(t.id==='steven'?pill('Your account','good'):button('Remove','remove-teammate',t.id,'quiet',`Remove ${t.name}`)),pill(t.status))).join('')}</div>`)+
      `<div class="card-grid">${[['Owner','Website settings, team roles, all content, inventory, and purchase-order actions.'],['Manager','Menu, calendar, hours, stock counts, and purchase drafts.'],['Editor','Website menu, music, and hours.']].map(([title,copy])=>panel(title,`<p>${copy}</p>`)).join('')}</div>`;
  }
  function editTeammate(id) {
    const item=state.team.find(i=>i.id===id);
    openEditor(item?'Edit team entry':'Add team entry',`<p class="notice">No invitation or account will be created.</p><div class="field-grid">${field('name','Name',item?.name,'text','required maxlength="100"')}${item?.id==='steven'?'<p class="muted full">Steven keeps full owner access. This changes the display name; the login remains Steven.</p>':select('role','Role',['Owner','Manager','Editor'],item?.role || 'Editor')+select('status','Status',['Active','Inactive'],item?.status || 'Active')}</div>`,async data=>{const values={name:required(data.name,'Name'),role:item?.id==='steven'?'Owner':data.role,status:item?.id==='steven'?'Active':data.status};if(item)Object.assign(item,values);else {requireCollectionRoom(state.team,M.limits.teamMembers,'team members');state.team.push({id:M.id('team'),...values});}await persist(`Updated team entry: ${values.name}`);});
  }
  function activityRows(limit=100) { return state.activity.length ? `<div class="row-list">${state.activity.slice(0,limit).map(a=>`<div class="activity-row"><span class="user-avatar" aria-hidden="true">S</span><div><strong>${esc(a.message)}</strong><p>Steven · ${new Date(a.at || a.timestamp || a.createdAt).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</p></div></div>`).join('')}</div>` : empty('No activity yet.','Saved edits and order actions will appear here.'); }
  function renderActivity() {
    const versions=(state.changeHistory || []).map(entry=>{
      const collection=entry.targetType==='menu'?state.menu:state.events;
      const target=collection.find(item=>item.id===entry.targetId);
      return listRow(entry.label,`${esc(target?.name || 'Item removed')} · ${new Date(entry.createdAt).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}`,target?button('Restore this version','restore-change',entry.id,'secondary',`Restore ${entry.label}`):pill('Item removed'));
    }).join('');
    return heading('Activity.','Review guest interest, saved actions, and restorable versions.')+
      '<div id="guest-report"></div>'+
      panel('Restorable versions.',versions||empty('No earlier versions yet.','Editing a menu item or show will preserve the previous version here.'))+
      panel('Recent changes.',activityRows());
  }
  function renderSettings() {
    return heading('Settings.','Update contact details, the homepage notice, and your password.',preview())+
      renderInlineRecovery('settings')+
      `<div class="split">${panel('Website details.',`<form id="settings-form" class="field-grid">${field('phone','Phone number',state.settings.phone,'tel','required maxlength="40"')}${field('address','Address',state.settings.address,'text','required maxlength="200"')}${area('announcement','Homepage notice',state.settings.announcement,'placeholder="Optional: special hours, a private event, or an announcement."')}<p class="muted full">Leave the notice blank to hide it. Successful saves appear on the website.</p><button class="button" type="submit">Save details</button></form>`)}`+
      `${panel('Your login.',`<p><strong>Username: Steven</strong></p><p>Use a unique password of at least 12 characters. This browser stays signed in after a successful password change.</p>${button('Change password','change-password')}`)}</div>`;
  }
  function renderWebsite() {
    const catalog=window.OwnerContent;
    if(!catalog)return heading('Website content.','The content editor could not load. Refresh this page.');
    const editableFields=catalog.fields.filter(f=>!f.ownerHidden);
    const editableImages=catalog.images.filter(image=>!image.ownerHidden);
    const groups=[...new Set(editableFields.map(f=>f.group || 'Website text'))];
    const promotions=[...(state.promotions || [])].sort((a,b)=>`${a.startDate}T${a.startTime}`.localeCompare(`${b.startDate}T${b.startTime}`));
    return heading('Website.','Edit the text, links, photographs, and timed promotions that appear on the public website.',button('Schedule promotion','new-promotion','','')+preview())+
      `<p class="notice">Successful saves update the public website and sync across devices.</p>`+
      panel('Scheduled promotions.',promotions.length?`<div class="row-list">${promotions.map(promotion=>listRow(promotion.title,`${esc(dateLabel(promotion.startDate))} ${esc(timeLabel(promotion.startTime))} through ${esc(dateLabel(promotion.endDate))} ${esc(timeLabel(promotion.endTime))} Central · ${promotion.enabled?'Enabled':'Paused'}`,button('Edit','edit-promotion',promotion.id,'secondary',`Edit ${promotion.title}`)+button('Remove','remove-promotion',promotion.id,'quiet',`Remove ${promotion.title}`),pill(promotion.enabled?'Scheduled':'Paused',promotion.enabled?'good':''))).join('')}</div>`:empty('No timed promotions.','Schedule a message to appear and expire automatically.'))+
      `<div class="card-grid">${groups.map(group=>panel(esc(group),`<p>${editableFields.filter(f=>(f.group || 'Website text')===group).map(f=>esc(f.label)).join(' · ')}</p>${button('Edit text','edit-content',group,'secondary',`Edit ${group} website text`)}`)).join('')}</div>`+
      `<section class="website-photo-section"><h2>Website photographs</h2><div class="card-grid">${editableImages.map(image=>`<article class="item-card"><img class="editor-photo" src="${esc(safeImage(state.settings.images?.[image.key] || image.defaultValue))}" alt="${esc(image.label)}"><h3>${esc(image.label)}</h3>${button('Change photograph','edit-photo',image.key,'secondary',`Change photograph: ${image.label}`)}</article>`).join('')}</div></section>`;
  }
  function editPromotion(id) {
    const item=(state.promotions || []).find(entry=>entry.id===id);
    openEditor(item?'Edit promotion':'Schedule promotion',`<p class="notice">Enabled promotions appear only between the selected Central times and then disappear automatically.</p><div class="field-grid">${field('title','Short heading',item?.title,'text','required maxlength="120"')}${area('message','Message',item?.message,'required maxlength="500"')}${field('startDate','Starts on',item?.startDate || dayKey(),'date','required')}${field('startTime','Starts at',item?.startTime || '11:00','time','required')}${field('endDate','Ends on',item?.endDate || dayKey(),'date','required')}${field('endTime','Ends at',item?.endTime || '23:59','time','required')}${field('linkLabel','Optional link label',item?.linkLabel,'text','maxlength="60" placeholder="See the menu"')}${field('linkUrl','Optional link address',item?.linkUrl,'url','maxlength="500" placeholder="https://…"')}${check('enabled','Publish automatically during this time',item?.enabled ?? true)}</div>`,async data=>{
      M.upsertPromotion(state,{id:item?.id,title:data.title,message:data.message,startDate:data.startDate,startTime:data.startTime,endDate:data.endDate,endTime:data.endTime,linkLabel:data.linkLabel,linkUrl:data.linkUrl,enabled:!!data.enabled});
      await persist();
    },item?'Save promotion':'Schedule promotion');
  }
  function editContent(group) {
    const fields=window.OwnerContent.fields.filter(f=>!f.ownerHidden && (f.group || 'Website text')===group);
    if(!fields.length)return;
    openEditor(group,`<div class="field-grid">${fields.map(f=>{
      const value=state.settings.content?.[f.key] ?? f.defaultValue ?? '';
      return f.type==='textarea'?area(f.key,esc(f.label),value):field(f.key,esc(f.label),value,['url','email'].includes(f.type)?f.type:'text',`maxlength="${f.maxLength || 500}"`);
    }).join('')}</div>`,async data=>{
      const content={...state.settings.content};
      fields.forEach(f=>{
        const value=String(data[f.key] || '').trim();
        if(value.length>(f.maxLength || (f.type==='textarea'?1000:500)))throw new Error(`${f.label} is too long.`);
        if(f.type==='email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw new Error('Enter a valid email address.');
        if(f.type==='url') {
          let url;try{url=new URL(value);}catch{throw new Error(`Enter a complete ${f.label.toLowerCase()}.`);}
          if(!(f.allowedProtocols || ['https:']).includes(url.protocol))throw new Error(`${f.label} must start with ${(f.allowedProtocols || ['https:']).join(' or ')}.`);
          if(url.protocol==='mailto:' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(decodeURIComponent(url.pathname)))throw new Error('Enter a valid contact email after mailto:.');
        }
        if(f.maxLines && value.split(/\n/).length>f.maxLines)throw new Error(`${f.label} supports ${f.maxLines} lines to preserve the layout.`);
        content[f.key]=value;
      });
      state.settings.content=content;await persist(`Updated website text: ${group}`);
    });
  }
  function editPhoto(key) {
    const item=window.OwnerContent.images.find(image=>image.key===key && !image.ownerHidden);if(!item)return;
    const editState=state;
    const alt=window.OwnerContent.fields.find(f=>f.key===item.altKey);
    openEditor(item.label,`<img class="editor-photo" src="${esc(safeImage(state.settings.images?.[key] || item.defaultValue))}" alt="${esc(item.label)}"><div class="field-grid">${field('upload','Choose a photograph','','file','accept="image/png,image/jpeg,image/webp"')}${alt?field('alt','Describe the photograph',state.settings.content?.[alt.key] ?? alt.defaultValue,'text','maxlength="240"'):''}${check('restore','Restore the original photograph',false)}<p class="muted full">PNG, JPEG, or WebP up to 15 MB. The image is resized for storage. Review its presentation on the website.</p></div>`,async data=>{
      const upload=$('input[name=upload]',form).files[0];
      const photo=upload?await readPhoto(upload):null;requireCurrentState(editState);
      const images={...state.settings.images};
      if(photo)images[key]=photo;else if(data.restore)delete images[key];
      state.settings.images=images;
      if(alt)state.settings.content={...state.settings.content,[alt.key]:String(data.alt || '').trim()};
      await persist(`Updated website photograph: ${item.label}`);
    });
  }
  function changePassword() {
    openEditor('Change password',`<p class="notice">Use a unique password of at least 12 characters that you do not use for another account.</p><div class="field-grid">${field('current','Current password','','password','required autocomplete="current-password"')}${field('next','New password','','password','required minlength="12" maxlength="100" autocomplete="new-password"')}${field('repeat','Repeat new password','','password','required minlength="12" maxlength="100" autocomplete="new-password"')}</div>`,async data=>{
      if(data.next!==data.repeat)throw new Error('The new passwords do not match.');
      if(String(data.next || '').length<12)throw new Error('The new password must be at least 12 characters.');
      if(data.next===data.current)throw new Error('Choose a different password.');
      try {
        await API.changePassword(data.current,data.next);
        status('Password changed. This browser is still signed in.');
      } catch(error) {
        const code=error?.payload?.error?.code;
        if(error?.status===401 && code!=='invalid_credentials'){
          API.clearSession();
          showLogin('Your owner session expired. Sign in again to change the password.');
        }
        throw error;
      }
    },'Change password');
  }
  function exportOrder(o){
    const cell=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';
    const rows=[['SIMULATED ORDER - NOT SENT TO SUPPLIER'],[o.number,o.vendor,o.status],['Item','Quantity','Unit','Unit cost','Line total'],...o.lines.map(l=>[l.name,l.quantity,l.unit,l.unitCost,(Math.round(l.unitCost*100)*l.quantity/100).toFixed(2)]),['Items subtotal','','','',M.orderTotal(o).toFixed(2)],['Taxes and freight not included']];
    const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=o.number+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Simulated order CSV downloaded. No supplier was contacted.');
  }
  document.addEventListener('click',async event=>{
    const link=event.target.closest('a[href]');
    if(link&&loggedIn&&(hasDirtyInlineForm()||inlineRecovery)&&!isSameDocumentAnchor(link)&&!link.hasAttribute('download')&&link.target!=='_blank'){
      event.preventDefault();
      confirmPageLeave(link.href,link.textContent.trim() || 'that page');
      return;
    }
    const nav=event.target.closest('[data-view]');if(nav){navigate(nav.dataset.view);return;}
    const control=event.target.closest('[data-action]');if(!control||!loggedIn)return;
    const action=control.dataset.action,id=control.dataset.id;
    if(inlineRecovery&&deferredLoginMessage&&action!=='dismiss-inline-recovery'){status('Finish reviewing the submitted-values copy, then sign in again.');return;}
    if(action.startsWith('nav-')){navigate(action.slice(4));return;}
    const handlers={
      'new-menu':()=>editMenu(), 'edit-menu':()=>editMenu(id),
      'schedule-menu':()=>scheduleMenuChange(id),
      'remove-scheduled-change':()=>{const change=(state.scheduledChanges || []).find(entry=>entry.id===id);const currentStatus=change?M.scheduledChangeStatus(state,change):{code:'missing'};confirmation('Remove scheduled change?',currentStatus.code==='live'?'<p>This change is live on the guest website. Removing it will immediately return that dish to its saved base version.</p>':'<p>The saved menu item will remain unchanged.</p>',async()=>{M.removeScheduledChange(state,id);await persist();},'Remove scheduled change');},
      'toggle-menu':async()=>{const i=state.menu.find(i=>i.id===id);M.recordChange(state,'menu',i.id,`Menu availability: ${i.name}`,i);i.available=!i.available;await persist(`${i.available?'Marked available':'Marked sold out'}: ${i.name}`);},
      'new-event':()=>editEvent(), 'edit-event':()=>editEvent(id),
      'import-live-event':()=>{const sourceEvent=(baseline.events || []).find(event=>event.id===id);if(!sourceEvent)throw new Error('That live-calendar listing is no longer available. Refresh and try again.');if(state.events.some(event=>eventMatchKey(event)===eventMatchKey(sourceEvent)))throw new Error('That show already has a saved workspace entry.');editEvent('',sourceEvent);},
      'cancel-event':()=>{const i=state.events.find(i=>i.id===id);confirmation('Cancel this show?',`<p><strong>${esc(i.name)}</strong> · ${esc(dateLabel(i.date))}</p><p>It will be removed from the website. You can restore it later.</p>`,async()=>{M.recordChange(state,'event',i.id,`Show status: ${i.name}`,i);i.status='Cancelled';await persist(`Cancelled show: ${i.name}`);},'Cancel show');},
      'restore-event':async()=>{const i=state.events.find(i=>i.id===id);M.recordChange(state,'event',i.id,`Show status: ${i.name}`,i);i.status='Scheduled';await persist(`Restored show: ${i.name}`);},
      'restore-change':()=>confirmation('Restore this earlier version?','<p>The current version remains available in the history so you can undo the restoration.</p>',async()=>{M.restoreChange(state,id);await persist();},'Restore version'),
      'new-promotion':()=>editPromotion(), 'edit-promotion':()=>editPromotion(id),
      'remove-promotion':()=>confirmation('Remove this promotion?','<p>It will no longer appear on the public website.</p>',async()=>{M.removePromotion(state,id);await persist();},'Remove promotion'),
      'new-exception':()=>editException(), 'edit-exception':()=>editException(id),
      'remove-exception':()=>confirmation('Remove special hours?','<p>The weekly schedule will apply to this date again.</p>',async()=>{state.exceptions=state.exceptions.filter(e=>e.id!==id);await persist('Removed special hours');},'Remove special hours'),
      'new-stock':()=>editStock(), 'edit-stock':()=>editStock(id),
      'toggle-stock':async()=>{const item=state.inventory.find(i=>i.id===id);item.archived=!item.archived;await persist(`${item.archived?'Archived':'Restored'} stock item: ${item.name}`);},
      'low-stock':()=>{filter='low stock';$('#list-search').value=filter;applyFilter();},
      'clear-search':()=>{filter='';$('#list-search').value='';applyFilter();},
      'new-order':()=>newOrder(), 'edit-order':()=>newOrder(id),
      'open-order':()=>{activeOrder=id;render();workspace.focus({preventScroll:true});},
      'all-orders':()=>{activeOrder=null;render();},
      'submit-order':()=>{const o=state.orders.find(o=>o.id===id);confirmation('Simulate this submission?',`<p><strong>${esc(o.number)}</strong> · ${esc(o.vendor)}</p><p>${o.lines.length} line items · <strong>${cash(M.orderTotal(o))}</strong> items subtotal</p><p class="notice">This only advances the simulated order. No supplier receives it and no money is spent.</p>`,async()=>{M.submitOrder(state,id);await persist();},'Simulate submission');},
      'receive-order':()=>{const o=state.orders.find(o=>o.id===id);confirmation('Receive the sample stock?',`<p>Mark all items in <strong>${esc(o.number)}</strong> received and add their quantities to the illustrative inventory.</p><p>Real stock and supplier records are unaffected.</p>`,async()=>{M.receiveOrder(state,id);await persist();},'Receive sample stock');},
      'cancel-order':()=>confirmation('Cancel this simulated order?','<p>No stock quantities will change. The cancelled order stays in your records.</p>',async()=>{M.cancelOrder(state,id);await persist();},'Cancel order'),
      'export-order':()=>exportOrder(state.orders.find(o=>o.id===id)),
      'new-teammate':()=>editTeammate(), 'edit-teammate':()=>editTeammate(id),
      'remove-teammate':()=>confirmation('Remove team entry?','<p>This removes only the illustrative workspace entry; it does not revoke a real staff account.</p>',async()=>{if((state.shifts || []).some(shift=>shift.memberId===id))throw new Error('This person has saved shifts. Mark them inactive to keep the schedule history, or remove their shifts first.');state.team=state.team.filter(t=>t.id!==id);await persist('Removed team entry');},'Remove teammate'),
      'change-password':changePassword,
      'edit-content':()=>editContent(id), 'edit-photo':()=>editPhoto(id),
      'dismiss-inline-recovery':()=>{inlineRecovery=null;if(!showDeferredLogin())render();},
      'refresh-workspace':()=>refreshWorkspace({quiet:false})
    };
    try{if(!handlers[action] && extra?.handle(action,id))return;await handlers[action]?.();}catch(error){status(error.message || 'That action could not be completed.');}
  });
  function applyFilter(){let count=0;$$('[data-search]',workspace).forEach(row=>{row.hidden=!filter.toLowerCase().trim().split(/\s+/).filter(Boolean).every(t=>row.dataset.search.includes(t));if(!row.hidden)count++;});$('#result-count').textContent=`${count} ${view==='menu'?'dishes':'stock items'} shown`;$('#search-empty').hidden=count>0;}
  function markInlineFormDirty(target){const inline=target.closest?.('#hours-form, #settings-form');if(inline)inline.dataset.dirty='true';}
  function hasDirtyInlineForm(){return Boolean($('#hours-form[data-dirty="true"], #settings-form[data-dirty="true"]',workspace));}
  workspace.addEventListener('input',event=>{if(event.target.id==='list-search'){filter=event.target.value;applyFilter();}markInlineFormDirty(event.target);});
  workspace.addEventListener('change',event=>markInlineFormDirty(event.target));
  workspace.addEventListener('submit',async event=>{
    if(!['hours-form','settings-form'].includes(event.target.id))return;event.preventDefault();
    if(inlineRecovery&&deferredLoginMessage){status('Finish reviewing the submitted-values copy, then sign in again.');return;}
    const data=Object.fromEntries(new FormData(event.target));
    const recovery=buildInlineRecovery(event.target.id,data);
    try{
      if(event.target.id==='hours-form'){
        const hours=state.hours.map((h,i)=>({...h,open:data['open-'+i],close:data['close-'+i],closed:!!data['closed-'+i]}));
        if(hours.some(h=>!h.closed && h.open===h.close))throw new Error('Opening and closing times must differ for each open day.');
        state.hours=hours;inlineRecovery=recovery;finishInlineSave(recovery,await persist('Updated weekly hours'));
      }else{state.settings={...state.settings,phone:required(data.phone,'Phone'),address:required(data.address,'Address'),announcement:data.announcement.trim()};inlineRecovery=recovery;finishInlineSave(recovery,await persist('Updated guest-facing details'));}
    }catch(error){status(error.message);}
  });
  function showOwner(){loggedIn=true;$('#login-view').hidden=true;$('#owner-shell').hidden=false;syncSkipLink(true);view=ownerViews.includes(location.hash.slice(1))?location.hash.slice(1):'overview';setOwnerNavigationOpen(false);render();workspace.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
  function showLogin(message=''){loggedIn=false;setOwnerNavigationOpen(false);$('#owner-shell').hidden=true;$('#login-view').hidden=false;syncSkipLink(false);if(dialog.open)dialog.close();$('#login-form').reset();$('#login-error').textContent=message;$('#owner-username').focus();window.scrollTo({top:0,behavior:'instant'});}
  async function completeLogout(control=$('#logout')) {
    control.disabled=true;
    try{await API.logout();}finally{allowPageLeave=true;window.location.assign('index.html?logged-out=1');}
  }
  $('#logout').addEventListener('click',async event=>{
    const control=event.currentTarget;
    if(hasDirtyInlineForm()||inlineRecovery){
      const dirty=hasDirtyInlineForm();
      const detail=inlineRecovery
        ? `<p>You have ${dirty?'unsaved form entries and ':''}a read-only copy from a save that did not complete cleanly.</p><p>Logging out will discard ${dirty?'both':'that copy'}.</p>`
        : '<p>You have changes in this section that have not been saved.</p><p>Logging out will discard those entries.</p>';
      confirmation('Log out without saving?',detail,async()=>{inlineRecovery=null;await completeLogout(control);},'Discard values and log out');
      return;
    }
    await completeLogout(control);
  });
  $('#login-form').addEventListener('submit',async event=>{
    event.preventDefault();const data=Object.fromEntries(new FormData(event.target));const b=$('button[type=submit]',event.target);b.disabled=true;
    try{await API.login(data.username,data.password);applyWorkspace(await API.getWorkspace());$('#login-error').textContent='';event.target.reset();showOwner();}
    catch(error){$('#login-error').textContent=error.message;}finally{b.disabled=false;}
  });
  async function discardDirtyAndRefresh() {
    const refreshed = await refreshWorkspace({quiet:false,discardDirty:true});
    if (!refreshed) throw new Error('The shared workspace could not be refreshed. Your unsaved entries are still in place. Close this message to continue editing, or try again.');
  }
  async function refreshWorkspace({quiet=true,discardDirty=false}={}) {
    if(!loggedIn||saving||refreshing||(dialog.open&&!discardDirty))return false;
    if(hasDirtyInlineForm()&&!discardDirty){
      if(quiet)return false;
      confirmation('Reload the shared workspace?','<p>You have entries in this form that have not been saved. Reloading will discard those entries and load the latest confirmed workspace.</p>',discardDirtyAndRefresh,'Discard entries and reload');
      return false;
    }
    refreshing=true;
    setBusy(true);
    try{
      const previousRevision=revision;
      const refreshWasRequired=needsRefresh;
      applyWorkspace(await API.getWorkspace());
      if(revision!==previousRevision||refreshWasRequired){activeOrder=null;render();if(!quiet)status('Latest shared workspace loaded.');}
      else if(!quiet)status('This device already has the latest shared workspace.');
      return true;
    }catch(error){
      if(error?.status===401)deferOrShowLogin(
        'Your owner session expired. Sign in again.',
        'Your owner session expired. Copy anything you need from the submitted-values summary, then sign in again.'
      );
      else if(!quiet)status(error?.message || 'The shared workspace could not be refreshed.');
      return false;
    }finally{refreshing=false;setBusy(false);}
  }
  async function initialize(){
    syncSkipLink(false);
    try{
      if(!M||!API)throw new Error('The owner workspace could not load. Refresh this page.');
      const packagedPhotos = (async()=>{try {
        const responses=await Promise.all([fetch('menu-data.json', {cache:'no-store'}),fetch('events.json', {cache:'no-store'})]);
        if(responses.every(r=>r.ok)){const [menu,events]=await Promise.all(responses.map(r=>r.json()));const useFeed=rows=>{
            const seed=M.createState(menu,rows);
            seed.events.forEach((event,index)=>{
              const raw=rows[index];
              if(Number.isSafeInteger(Number(raw.id))) event.id='feed-'+raw.id;
              const local=events.find(photo=>eventMatchKey(photo)===eventMatchKey(raw));
              event.image=local?.image || 'assets/stage.webp';
            });
            baseline=seed;
          };
          useFeed(events);
          if (typeof CalendarData!=='undefined') {
            const live=CalendarData.validateSchedule(await CalendarData.fetchEvents(events));
            if(live.length)useFeed(live);
          }
        }
      } catch { /* Shared state remains editable without the optional packaged-photo list. */ }})();
      if(API.session()){applyWorkspace(await API.getWorkspace());showOwner();}
      await packagedPhotos;
      if(loggedIn && ['overview','music'].includes(view) && !dialog.open && !saving && !filter) render();
    }catch(error){if(error?.status===401)API.clearSession();showLogin(error.message);}
  }
  window.addEventListener('focus',()=>{if(loggedIn&&!dialog.open&&!saving)refreshWorkspace({quiet:true});});
  window.addEventListener('pageshow',()=>{if(loggedIn&&!dialog.open&&!saving)refreshWorkspace({quiet:true});});
  window.addEventListener('hashchange',()=>{
    if(!loggedIn)return;
    const requested=location.hash.slice(1);
    if(!ownerViews.includes(requested)||requested===view)return;
    history.replaceState(null,'','#'+view);
    navigate(requested);
  });
  function shouldWarnBeforeUnload(){return !allowPageLeave&&(editorDirty||editorPending||saving||hasDirtyInlineForm()||Boolean(inlineRecovery));}
  window.addEventListener('beforeunload',event=>{if(shouldWarnBeforeUnload()){event.preventDefault();event.returnValue='';}});
  extra=window.OwnerTools?.create({getState:()=>state,replaceState:next=>{state=next;},persist,status,openEditor,confirmation,esc,button,field,area,select,check,heading,panel,empty,dateLabel,dayKey,requireCurrentState,render,navigate});
  initializeOwnerNavigation();
  initialize();
})();
