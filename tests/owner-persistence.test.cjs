const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const owner = fs.readFileSync(path.join(__dirname, '..', 'owner.js'), 'utf8');
const tools = fs.readFileSync(path.join(__dirname, '..', 'owner-tools.js'), 'utf8');
const access = fs.readFileSync(path.join(__dirname, '..', 'owner-access.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'owner.html'), 'utf8');
const musicSource = fs.readFileSync(path.join(__dirname, '..', 'music-model.js'), 'utf8');

function persistenceHarness(saveWorkspace, getWorkspace = async () => { throw new Error('unexpected refresh'); }) {
  const start = owner.indexOf('function setSaving(active)');
  const end = owner.indexOf('const button =', start);
  const statuses = [];
  const sandbox = {
    state: {version: 1, marker: 'unsaved edit'},
    savedState: {version: 1, marker: 'saved state'},
    revision: 7,
    updatedAt: '',
    saving: false,
    refreshing: false,
    needsRefresh: false,
    editorPending: true,
    editorInvalidated: false,
    editorFailureMessage: '',
    deferredLoginMessage: '',
    inlineRecovery: null,
    dialog: {open: true},
    M: {isUsableState: () => true, addActivity() {}},
    API: {saveWorkspace, getWorkspace},
    structuredClone,
    setBusy() {},
    status(message) { statuses.push(message); },
    showLogin() {},
    render() {}
  };
  vm.runInNewContext(owner.slice(start, end), sandbox);
  return {sandbox, statuses};
}

test('owner page loads the shared API before the owner controller', () => {
  const api = html.indexOf('shared-api.js');
  const controller = html.indexOf('owner.js');
  assert.ok(api >= 0, 'shared-api.js is loaded');
  assert.ok(controller > api, 'shared-api.js loads before owner.js');
});

test('the owner controller uses awaited revisioned persistence and server state', () => {
  assert.match(owner, /async function persist\(/);
  assert.match(owner, /await API\.saveWorkspace\(revision, candidate\)/);
  assert.match(owner, /applyWorkspace\(response\)/);
  assert.match(owner, /error\.payload\?\.error\?\.details \|\| error\.payload/);
  assert.match(owner, /await API\.getWorkspace\(\)/);
  assert.match(owner, /setSaving\(true\)/);
  assert.match(owner, /setSaving\(false\)/);
  assert.match(owner, /payload\.revision < 1/);
  assert.doesNotMatch(owner, /localStorage/);
  assert.doesNotMatch(owner, /saveWorkspaceSnapshot/);
});

test('background refresh cannot discard a dirty inline form or overlap a save', () => {
  assert.match(owner, /function hasDirtyInlineForm\(\)/);
  assert.match(owner, /if\(hasDirtyInlineForm\(\)&&!discardDirty\)/);
  assert.match(owner, /if\(quiet\)return false/);
  assert.match(owner, /Discard entries and reload/);
  assert.match(owner, /if \(refreshing\)/);
  assert.match(owner, /setBusy\(true\)/);
  assert.match(owner, /setBusy\(false\)/);
  assert.match(owner, /window\.addEventListener\('focus'/);
});

test('a failed confirmed refresh rejects instead of rendering over dirty inline entries', async () => {
  const start = owner.indexOf('async function discardDirtyAndRefresh()');
  const end = owner.indexOf('async function refreshWorkspace(', start);
  assert.ok(start >= 0 && end > start, 'the dirty refresh guard is present');
  const failed = {refreshWorkspace: async () => false};
  vm.runInNewContext(owner.slice(start, end), failed);
  await assert.rejects(failed.discardDirtyAndRefresh(), /unsaved entries are still in place/i);

  let calls = 0;
  const succeeded = {refreshWorkspace: async options => {
    calls += 1;
    assert.deepEqual({...options}, {quiet: false, discardDirty: true});
    return true;
  }};
  vm.runInNewContext(owner.slice(start, end), succeeded);
  await succeeded.discardDirtyAndRefresh();
  assert.equal(calls, 1);
  assert.match(owner, /confirmation\('Reload the shared workspace\?'[\s\S]*discardDirtyAndRefresh,'Discard entries and reload'/);
});

test('the editor freezes every modal control until an asynchronous submission settles', async () => {
  const persistStart = owner.indexOf('function setSaving(active)');
  const persistEnd = owner.indexOf('const button =', persistStart);
  const pendingStart = owner.indexOf('function setEditorPending(active)');
  const pendingEnd = owner.indexOf('function openEditor(', pendingStart);
  const submitStart = owner.indexOf("form.addEventListener('submit'");
  const submitEnd = owner.indexOf('function required(', submitStart);
  assert.ok(persistStart >= 0 && persistEnd > persistStart, 'the real persistence implementation is present');
  assert.ok(pendingStart >= 0 && pendingEnd > pendingStart, 'editor pending helper is present');
  assert.ok(submitStart >= 0 && submitEnd > submitStart, 'editor submit handler is present');

  const controls = [
    {disabled: false, dataset: {}, textContent: 'Save changes'},
    {disabled: false, dataset: {}, textContent: 'Name field'},
    {disabled: true, dataset: {}, textContent: 'Unavailable choice'}
  ];
  const listeners = {};
  const dialog = {
    open: true,
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    close() { this.open = false; }
  };
  const form = {addEventListener(type, listener) { listeners[type] = listener; }};
  const alert = {textContent: '', scrollIntoView() {}};
  const discardWarning = {hidden: true};
  const keepEditing = {focuses: 0, focus() { this.focuses += 1; }};
  const sandbox = {
    dialog,
    form,
    editorPending: false,
    editorDirty: false,
    editorInvalidated: false,
    editorFailureMessage: '',
    deferredLoginMessage: '',
    editorSubmit: null,
    state: {version: 1, marker: 'draft'},
    savedState: {version: 1, marker: 'saved'},
    revision: 7,
    updatedAt: '',
    saving: false,
    refreshing: false,
    needsRefresh: false,
    M: {isUsableState: () => true, addActivity() {}},
    API: {saveWorkspace: async () => ({revision: 8, updatedAt: '', state: {version: 1, marker: 'saved'}})},
    structuredClone,
    setBusy() {},
    status(message) { this.lastStatus = message; },
    showLogin() {},
    render() {},
    FormData: class { *[Symbol.iterator]() { yield ['name', 'Test']; } },
    Object,
    $: selector => selector === '#editor-save' ? controls[0] : selector === '#editor-discard-warning' ? discardWarning : selector === '#editor-keep-editing' ? keepEditing : alert,
    $$: selector => selector.startsWith('[data-editor') ? controls.filter(control => control.dataset.editorSubmitDisabled === 'true') : controls
  };
  vm.runInNewContext(`${owner.slice(persistStart, persistEnd)}\n${owner.slice(pendingStart, pendingEnd)}\n${owner.slice(submitStart, submitEnd)}`, sandbox);

  let release;
  sandbox.editorSubmit = () => new Promise(resolve => { release = resolve; });
  const submission = listeners.submit({preventDefault() {}});
  assert.equal(dialog.attributes['aria-busy'], 'true');
  assert.deepEqual(controls.map(control => control.disabled), [true, true, true]);
  assert.equal(controls[0].textContent, 'Working…');
  assert.equal(controls[2].dataset.editorSubmitDisabled, undefined, 'a previously disabled control stays outside the restore set');
  release();
  await submission;
  assert.equal(dialog.open, false);
  assert.equal(dialog.attributes['aria-busy'], 'false');
  assert.equal(controls[0].textContent, 'Save changes');
  assert.deepEqual(controls.map(control => control.disabled), [false, false, true]);

  dialog.open = true;
  sandbox.editorSubmit = async () => { throw new Error('Save rejected'); };
  const rejected = listeners.submit({preventDefault() {}});
  assert.deepEqual(controls.map(control => control.disabled), [true, true, true]);
  await rejected;
  assert.equal(dialog.open, true, 'a validation or save error keeps the editor open');
  assert.equal(alert.textContent, 'Save rejected');
  assert.equal(dialog.attributes['aria-busy'], 'false');
  assert.deepEqual(controls.map(control => control.disabled), [false, false, true]);

  dialog.open = true;
  sandbox.state = {version: 1, marker: 'unsaved form edit'};
  sandbox.savedState = {version: 1, marker: 'saved server state'};
  sandbox.API.saveWorkspace = async () => {
    const error = new Error('The server rejected this value.');
    error.status = 422;
    throw error;
  };
  sandbox.editorSubmit = async () => { await sandbox.persist(); };
  await listeners.submit({preventDefault() {}});
  assert.equal(dialog.open, true, 'a rejected real persistence call leaves the form open');
  assert.equal(sandbox.state.marker, 'saved server state', 'the rejected local mutation is rolled back');
  assert.equal(sandbox.editorInvalidated, true, 'the editor is marked stale after the saved state replaces its mutation');
  assert.match(alert.textContent, /save could not be confirmed/i);
  assert.match(alert.textContent, /copy anything you need/i);
  assert.equal(controls[0].disabled, true, 'the stale form cannot be submitted again');
  assert.equal(controls[0].textContent, 'Review required');
  assert.equal(controls[1].disabled, false, 'form values remain available for copying');
  assert.equal(dialog.attributes['aria-busy'], 'false');

  controls[0].disabled = false;
  discardWarning.hidden = false;
  let blockedSubmissions = 0;
  sandbox.editorSubmit = async () => { blockedSubmissions += 1; };
  await listeners.submit({preventDefault() {}});
  assert.equal(blockedSubmissions, 0, 'Enter cannot submit while the discard decision is open');
  assert.equal(controls[0].disabled, false, 'the guarded submit does not enter a pending state');
  assert.equal(keepEditing.focuses, 1, 'a blocked submit returns focus to the safe decision');
});

test('beforeunload protects changed modal fields without warning for an untouched dialog', () => {
  assert.match(owner, /function openEditor\([\s\S]*editorDirty = false;/);
  assert.match(owner, /dialog\.addEventListener\('close'[\s\S]*editorDirty = false;/);

  const dirtyStart = owner.indexOf("form.addEventListener('input'");
  const dirtyEnd = owner.indexOf("form.addEventListener('submit'", dirtyStart);
  const listeners = {};
  const dirtySandbox = {
    editorDirty: false,
    dialog: {open: true},
    form: {addEventListener(type, listener) { listeners[type] = listener; }}
  };
  vm.runInNewContext(owner.slice(dirtyStart, dirtyEnd), dirtySandbox);
  assert.equal(dirtySandbox.editorDirty, false, 'opening an editor does not itself create unsaved work');
  listeners.input();
  assert.equal(dirtySandbox.editorDirty, true);
  dirtySandbox.editorDirty = false;
  listeners.change();
  assert.equal(dirtySandbox.editorDirty, true);
  dirtySandbox.editorDirty = false;
  dirtySandbox.dialog.open = false;
  listeners.input();
  assert.equal(dirtySandbox.editorDirty, false, 'events outside an open editor do not create a warning');

  const warnStart = owner.indexOf('function shouldWarnBeforeUnload()');
  const warnEnd = owner.indexOf("window.addEventListener('beforeunload'", warnStart);
  const warning = {
    allowPageLeave: false,
    editorDirty: false,
    editorPending: false,
    saving: false,
    inlineRecovery: null,
    hasDirtyInlineForm: () => false
  };
  vm.runInNewContext(owner.slice(warnStart, warnEnd), warning);
  assert.equal(warning.shouldWarnBeforeUnload(), false, 'an untouched dialog does not warn');
  warning.editorDirty = true;
  assert.equal(warning.shouldWarnBeforeUnload(), true, 'typed modal changes do warn');
  warning.editorDirty = false;
  warning.editorPending = true;
  assert.equal(warning.shouldWarnBeforeUnload(), true, 'an in-flight editor action still warns');
  warning.editorPending = false;
  warning.inlineRecovery = {view: 'hours', rows: []};
  assert.equal(warning.shouldWarnBeforeUnload(), true, 'a submitted-values recovery copy is protected before page exit');
  warning.allowPageLeave = true;
  assert.equal(warning.shouldWarnBeforeUnload(), false, 'a confirmed page leave bypasses the warning');
  assert.match(owner, /beforeunload'[\s\S]*shouldWarnBeforeUnload\(\)/);
});

test('dirty owner editors require an explicit discard while clean editors still close directly', () => {
  assert.match(html, /id="editor-discard-warning"[\s\S]*id="editor-keep-editing"[\s\S]*id="editor-discard"/);

  const start = owner.indexOf('function setEditorDecisionMode(');
  const end = owner.indexOf("form.addEventListener('input'", start);
  assert.ok(start >= 0 && end > start, 'the editor close guard is present');

  const listeners = {};
  const classes = new Set();
  const warning = {hidden: true, scrolls: 0, scrollIntoView() { this.scrolls += 1; }};
  const field = {isConnected: true, disabled: false, focuses: 0, getClientRects: () => [{}], focus() { this.focuses += 1; }};
  const keep = {listeners: {}, focuses: 0, focus() { this.focuses += 1; }, addEventListener(type, listener) { this.listeners[type] = listener; }};
  const discard = {listeners: {}, addEventListener(type, listener) { this.listeners[type] = listener; }};
  const closeButton = {dataset: {}, isConnected: true, disabled: false, listeners: {}, getClientRects: () => [{}], focus() {}, addEventListener(type, listener) { this.listeners[type] = listener; }};
  const hiddenCancel = {isConnected: true, disabled: false, hidden: false, focuses: 0, getClientRects: () => [], focus() { this.focuses += 1; }};
  const fields = {inert: false};
  let closeCount = 0;
  const dialog = {
    open: true,
    classList: {add(value) { classes.add(value); }, remove(value) { classes.delete(value); }},
    contains(target) { return [field, keep, discard, closeButton, hiddenCancel].includes(target); },
    addEventListener(type, listener) { listeners[type] = listener; },
    close() { closeCount += 1; }
  };
  const sandbox = {
    dialog,
    editorPending: false,
    editorDirty: true,
    editorCloseFocus: null,
    editorInvalidated: false,
    editorFailureMessage: '',
    editorOpener: null,
    loggedIn: true,
    workspace: {focus() {}},
    document: {activeElement: field, body: {classList: {remove() {}}}},
    setEditorPending() {},
    showDeferredLogin: () => false,
    $: (selector) => ({
      '#editor-discard-warning': warning,
      '#editor-keep-editing': keep,
      '#editor-discard': discard,
      '#editor-fields': fields,
      '#owner-username': field,
      '.dialog-close': closeButton,
      '.dialog-close:not([disabled])': closeButton
    })[selector] || (selector === 'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])' ? field : null),
    $$: (selector) => selector === '[data-close-dialog]' ? [closeButton] : []
  };
  vm.runInNewContext(owner.slice(start, end), sandbox);

  closeButton.listeners.click();
  assert.equal(closeCount, 0, 'Cancel and close do not discard a dirty editor immediately');
  assert.equal(warning.hidden, false);
  assert.equal(classes.has('discard-confirmation-visible'), true);
  assert.equal(fields.inert, true, 'the original form is inert while deciding');
  assert.equal(closeButton.disabled, true, 'the original close control is disabled while deciding');
  assert.equal(keep.focuses, 1, 'the safe choice receives keyboard focus');

  keep.listeners.click();
  assert.equal(warning.hidden, true);
  assert.equal(classes.has('discard-confirmation-visible'), false);
  assert.equal(fields.inert, false);
  assert.equal(closeButton.disabled, false);
  assert.equal(field.focuses, 1, 'keeping the edit restores focus to the prior field');

  let prevented = 0;
  listeners.cancel({preventDefault() { prevented += 1; }});
  assert.equal(prevented, 1, 'Escape cannot silently discard a dirty editor');
  assert.equal(warning.hidden, false);
  listeners.cancel({preventDefault() { prevented += 1; }});
  assert.equal(prevented, 2, 'Escape from the warning returns to editing');
  assert.equal(warning.hidden, true);

  sandbox.document.activeElement = hiddenCancel;
  sandbox.requestEditorClose();
  keep.listeners.click();
  assert.equal(hiddenCancel.focuses, 0, 'an unavailable prior control is not focused');
  assert.equal(field.focuses, 3, 'focus falls back to the first usable editor field');

  sandbox.requestEditorClose();
  discard.listeners.click();
  assert.equal(closeCount, 1, 'the explicit discard action closes the editor');

  sandbox.editorDirty = false;
  sandbox.requestEditorClose();
  assert.equal(closeCount, 2, 'a clean editor closes without unnecessary confirmation');
});

test('real persistence invalidates stale editors for rejection, conflict, and ambiguous outcomes without retrying', async () => {
  let rejectCalls = 0;
  const rejected = persistenceHarness(async () => {
    rejectCalls += 1;
    const error = new Error('Rejected by the shared workspace.');
    error.status = 422;
    throw error;
  });
  assert.equal(await rejected.sandbox.persist(), false);
  assert.equal(rejectCalls, 1);
  assert.equal(rejected.sandbox.state.marker, 'saved state');
  assert.equal(rejected.sandbox.editorInvalidated, true);
  assert.match(rejected.statuses.at(-1), /rejected by the shared workspace.*local change was undone/i);

  let conflictCalls = 0;
  const conflict = persistenceHarness(async () => {
    conflictCalls += 1;
    const error = new Error('Changed elsewhere');
    error.status = 409;
    error.payload = {error: {details: {revision: 8, updatedAt: '2026-11-09T18:00:00Z', state: {version: 1, marker: 'latest shared state'}}}};
    throw error;
  });
  assert.equal(await conflict.sandbox.persist(), false);
  assert.equal(conflictCalls, 1);
  assert.equal(conflict.sandbox.state.marker, 'latest shared state');
  assert.equal(conflict.sandbox.revision, 8);
  assert.equal(conflict.sandbox.editorInvalidated, true);
  assert.match(conflict.statuses.at(-1), /another device saved first.*change was not saved/i);

  let ambiguousSaveCalls = 0;
  let refreshCalls = 0;
  const ambiguous = persistenceHarness(async () => {
    ambiguousSaveCalls += 1;
    throw new TypeError('Network response was interrupted');
  }, async () => {
    refreshCalls += 1;
    return {revision: 9, updatedAt: '2026-11-09T18:01:00Z', state: {version: 1, marker: 'reloaded shared state'}};
  });
  assert.equal(await ambiguous.sandbox.persist(), false);
  assert.equal(ambiguousSaveCalls, 1);
  assert.equal(refreshCalls, 1);
  assert.equal(ambiguous.sandbox.state.marker, 'reloaded shared state');
  assert.equal(ambiguous.sandbox.revision, 9);
  assert.equal(ambiguous.sandbox.editorInvalidated, true);
  assert.match(ambiguous.statuses.at(-1), /save response could not be confirmed.*latest shared workspace has been reloaded/i);
});

test('an expired session preserves modal values until close and distinguishes known rejection from an ambiguous save', async () => {
  assert.match(owner, /dialog\.addEventListener\('close',[\s\S]*if \(showDeferredLogin\(\)\) return;/);
  const rejectedLogins = [];
  const rejected = persistenceHarness(async () => {
    const error = new Error('Session expired');
    error.status = 401;
    throw error;
  });
  rejected.sandbox.showLogin = message => rejectedLogins.push(message);
  assert.equal(await rejected.sandbox.persist(), false);
  assert.equal(rejectedLogins.length, 0, 'the editor is not closed while its values may need to be copied');
  assert.equal(rejected.sandbox.dialog.open, true);
  assert.equal(rejected.sandbox.editorInvalidated, true);
  assert.match(rejected.sandbox.editorFailureMessage, /session expired.*edit was not saved/i);
  assert.doesNotMatch(rejected.sandbox.editorFailureMessage, /could not be confirmed/i);
  rejected.sandbox.dialog.open = false;
  assert.equal(rejected.sandbox.showDeferredLogin(), true);
  assert.equal(rejectedLogins.length, 1);
  assert.match(rejectedLogins[0], /sign in again.*unsaved change was undone/i);

  const ambiguousLogins = [];
  const ambiguous = persistenceHarness(async () => {
    throw new TypeError('Network response was interrupted');
  }, async () => {
    const error = new Error('Session expired during reconciliation');
    error.status = 401;
    throw error;
  });
  ambiguous.sandbox.showLogin = message => ambiguousLogins.push(message);
  assert.equal(await ambiguous.sandbox.persist(), false);
  assert.equal(ambiguousLogins.length, 0);
  assert.equal(ambiguous.sandbox.dialog.open, true);
  assert.equal(ambiguous.sandbox.editorInvalidated, true);
  assert.equal(ambiguous.sandbox.needsRefresh, true);
  assert.match(ambiguous.sandbox.editorFailureMessage, /session expired.*save result could not be confirmed/i);
  assert.doesNotMatch(ambiguous.sandbox.editorFailureMessage, /edit was not saved/i);
  ambiguous.sandbox.dialog.open = false;
  assert.equal(ambiguous.sandbox.showDeferredLogin(), true);
  assert.equal(ambiguousLogins.length, 1);
  assert.match(ambiguousLogins[0], /sign in again.*last save could not be confirmed/i);
});

test('an expired inline save keeps its submitted-values copy visible until the owner finishes reviewing it', async () => {
  const logins = [];
  const expired = persistenceHarness(async () => {
    const error = new Error('Session expired');
    error.status = 401;
    throw error;
  });
  expired.sandbox.editorPending = false;
  expired.sandbox.dialog.open = false;
  expired.sandbox.inlineRecovery = {view: 'settings', rows: [['Address', 'Submitted address']]};
  expired.sandbox.showLogin = message => logins.push(message);

  assert.equal(await expired.sandbox.persist(), false);
  assert.equal(logins.length, 0, 'the owner shell remains visible while the submitted-values copy needs review');
  assert.match(expired.sandbox.deferredLoginMessage, /session expired.*sign in again/i);
  assert.match(expired.statuses.at(-1), /copy anything you need/i);
  assert.equal(expired.sandbox.showDeferredLogin(), true);
  assert.equal(logins.length, 1, 'sign-in appears only after the owner finishes reviewing the copy');
  assert.match(owner, /if\(inlineRecovery&&deferredLoginMessage\)\{status\('Finish reviewing the submitted-values copy, then sign in again\.'\);return false;\}/);
  assert.match(owner, /action!=='dismiss-inline-recovery'/);
  assert.match(owner, /if\(inlineRecovery&&deferredLoginMessage\)\{status\('Finish reviewing the submitted-values copy, then sign in again\.'\);return;\}/);
});

test('dirty inline entries are guarded across sections, links, hashes, logout, and page exit', () => {
  assert.match(owner, /if \(hasDirtyInlineForm\(\)\) \{[\s\S]*Leave without saving\?/);
  assert.match(owner, /link&&loggedIn&&\(hasDirtyInlineForm\(\)\|\|inlineRecovery\)/);
  assert.match(owner, /!isSameDocumentAnchor\(link\)/);
  assert.match(owner, /Boolean\(target\.hash\)[\s\S]*target\.pathname === current\.pathname/);
  assert.match(owner, /Log out without saving\?/);
  assert.match(owner, /window\.addEventListener\('hashchange'/);
  assert.match(owner, /window\.addEventListener\('beforeunload'/);
  assert.match(owner, /editorPending\|\|saving\|\|hasDirtyInlineForm\(\)\|\|Boolean\(inlineRecovery\)/);
  assert.match(owner, /if\(!loggedIn\|\|saving\|\|refreshing\|\|editorPending\) return false/);
  assert.match(owner, /Discard entries and continue/);
});

test('failed and conflicted inline saves preserve a copyable summary while success clears it', () => {
  const start = owner.indexOf('function buildInlineRecovery(');
  const end = owner.indexOf('function searchBar(', start);
  assert.ok(start >= 0 && end > start, 'inline recovery helpers are present');
  const renders = [];
  const sandbox = {
    state: {hours: [{day: 'Monday'}, {day: 'Tuesday'}]},
    inlineRecovery: null,
    deferredLoginMessage: '',
    timeLabel: value => String(value || ''),
    esc: value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character])),
    button: (label, action) => `<button data-action="${action}">${label}</button>`,
    render: () => renders.push('render')
  };
  vm.runInNewContext(owner.slice(start, end), sandbox);

  const rejected = sandbox.buildInlineRecovery('settings-form', {
    phone: '(817) 555-0101', address: 'First submitted address', announcement: 'First submitted notice'
  });
  assert.equal(sandbox.finishInlineSave(rejected, false), false);
  let summary = sandbox.renderInlineRecovery('settings');
  assert.match(summary, /First submitted address/);
  assert.match(summary, /rejected, conflicted with another device, or could not be confirmed/i);
  assert.match(summary, /These values were not reapplied/i);
  assert.match(summary, /last confirmed shared state/i);
  assert.doesNotMatch(summary, /<input|<textarea|contenteditable/i, 'the preserved values are read-only text');

  sandbox.deferredLoginMessage = 'Your owner session expired. Sign in again.';
  summary = sandbox.renderInlineRecovery('settings');
  assert.match(summary, /session expired during the save/i);
  assert.match(summary, /Done — sign in again/);
  sandbox.deferredLoginMessage = '';

  const conflicted = sandbox.buildInlineRecovery('settings-form', {
    phone: '(817) 555-0102', address: 'Second submitted address', announcement: ''
  });
  assert.equal(sandbox.finishInlineSave(conflicted, false), false);
  summary = sandbox.renderInlineRecovery('settings');
  assert.match(summary, /Second submitted address/);
  assert.doesNotMatch(summary, /First submitted address/);
  assert.match(summary, /Blank — hidden from the homepage/);

  assert.equal(sandbox.finishInlineSave(conflicted, true), true);
  assert.equal(sandbox.inlineRecovery, null);
  assert.equal(sandbox.renderInlineRecovery('settings'), '');
  assert.equal(renders.length, 3, 'failure, conflict, and clearing an existing copy each rerender confirmed state');
  assert.match(owner, /dismiss-inline-recovery'[\s\S]*inlineRecovery=null;if\(!showDeferredLogin\(\)\)render\(\)/);
  assert.match(owner, /inlineRecovery=recovery;finishInlineSave\(recovery,await persist\('Updated weekly hours'\)\)/);
});

test('the compact owner navigation synchronizes its current section and Escape behavior', () => {
  assert.match(owner, /ownerSidebar\.classList\.add\('navigation-ready'\)/);
  assert.match(owner, /classList\.toggle\('navigation-open'/);
  assert.match(owner, /ownerNavCurrent\.textContent = label/);
  assert.match(owner, /ownerNavToggle\.setAttribute\('aria-expanded'/);
  assert.match(owner, /event\.key === 'Escape'[\s\S]*setOwnerNavigationOpen\(false, true\)/);
});

test('all direct persistence callers await the asynchronous save', () => {
  const ownerCalls = [...owner.matchAll(/(?<!function )(?<!\.)\bpersist\(/g)];
  assert.ok(ownerCalls.length >= 10, 'owner controller has meaningful save coverage');
  ownerCalls.forEach((match) => {
    const prefix = owner.slice(Math.max(0, match.index - 16), match.index);
    assert.match(prefix, /await\s+$/, `persist call at offset ${match.index} is awaited`);
  });

  const toolCalls = [...tools.matchAll(/adapter\.persist\(/g)];
  assert.ok(toolCalls.length >= 3, 'schedule and restore tools save through the adapter');
  toolCalls.forEach((match) => {
    const prefix = tools.slice(Math.max(0, match.index - 16), match.index);
    assert.match(prefix, /await\s+$/, `tool persist call at offset ${match.index} is awaited`);
  });
});

test('public navigation contains no credential dialog, default password, or reset route', () => {
  assert.match(access, /owner\.html#overview/);
  assert.doesNotMatch(access, /verifyDemoLogin|owner-login-dialog|localStorage|sessionStorage|password/i);
  assert.doesNotMatch(html, /YOUR DEMO KEY|Password<\/dt>|Start a fresh demo|login-reset/);
  assert.doesNotMatch(owner, /reset-demo|tolberts-owner-demo-password|matchesPassword|hashDemoPassword/);
});

test('the signed-out login reads as Tolbert’s staff access, not a product demo', () => {
  const loginStart = html.indexOf('<section class="login-view"');
  const loginEnd = html.indexOf('<div class="owner-shell"', loginStart);
  assert.ok(loginStart >= 0 && loginEnd > loginStart, 'the signed-out login is present');
  const loginText = html.slice(loginStart, loginEnd).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.match(loginText, /Sign in.*Username.*Password.*Log in.*Authorized staff only/i);
  assert.doesNotMatch(loginText, /preview|demo|sample|prototype|old site|official website/i);
  const descriptions = [...html.matchAll(/<(?:meta name="description"|meta property="og:description"|meta name="twitter:description") content="([^"]+)"/g)].map(match => match[1]);
  assert.equal(descriptions.length, 3);
  descriptions.forEach(description => {
    assert.match(description, /Tolbert’s staff sign-in/);
    assert.doesNotMatch(description, /preview|demo|sample|prototype|old site|official website/i);
  });
});

test('password changes use the private server endpoint contract with a 12-character minimum', () => {
  assert.match(owner, /await API\.changePassword\(data\.current,data\.next\)/);
  assert.match(owner, /minlength="12"/);
  assert.match(owner, /code!==['"]invalid_credentials['"]/);
  assert.match(owner, /API\.clearSession\(\)/);
  assert.doesNotMatch(owner, /write\(AUTH|removeLocal\(AUTH/);
});

test('owner copy keeps operational simulations distinct from shared website publishing', () => {
  assert.match(html, /Successful website saves sync across devices and appear on the restaurant website/);
  assert.match(html, /Supplier orders, payments, payroll, scheduling, and staff notices require connected services/);
  assert.match(owner, /Successful saves update the public website and sync across devices/);
  assert.match(owner, /Successful saves update the live music calendar on this website/);
  assert.match(owner, /No supplier receives it and no money is spent/);
  assert.match(tools, /It does not notify anyone/);
});

test('owner music notice follows the guest fallback policy without hiding shared records', () => {
  const start = owner.indexOf('const timeLabel =');
  const end = owner.indexOf('let state,', start);
  assert.ok(start >= 0 && end > start, 'the owner schedule fallback helper is present');
  const sandbox = {window: {}, Intl, Date};
  vm.createContext(sandbox);
  vm.runInContext(musicSource, sandbox);
  vm.runInContext(owner.slice(start, end), sandbox);

  const event = (overrides = {}) => ({
    name: 'Test Artist', genre: 'Texas Music', date: '2026-11-15',
    start: '19:00', end: '21:00', status: 'Scheduled', ...overrides
  });
  const now = new Date('2026-11-16T18:00:00Z');
  assert.equal(sandbox.sharedScheduleNeedsOfficialFallback([], now), false, 'an empty shared schedule does not claim that a published lineup ended');
  assert.equal(sandbox.sharedScheduleNeedsOfficialFallback([event({status: 'Cancelled'})], now), false, 'cancelled-only records leave an intentionally empty guest schedule authoritative');
  assert.equal(sandbox.sharedScheduleNeedsOfficialFallback([event()], now), true, 'an entirely ended scheduled lineup activates the notice');
  assert.equal(sandbox.sharedScheduleNeedsOfficialFallback([event({date: '2026-11-16', start: '19:00', end: '21:00'})], now), false, 'an upcoming scheduled show suppresses the notice');
  assert.equal(sandbox.sharedScheduleNeedsOfficialFallback([event({date: '2026-11-15', start: '23:00', end: '13:00'})], new Date('2026-11-16T18:00:00Z')), false, 'an overnight show remains pending until its inferred next-day end');

  assert.match(owner, /Add the next show before relying on the public calendar/);
  assert.match(owner, /records below remain available for editing/);
});

test('current live-calendar shows can be reviewed once without retyping or mutating the workspace', () => {
  const start = owner.indexOf('const eventMatchKey');
  const end = owner.indexOf('function sharedScheduleNeedsOfficialFallback', start);
  assert.ok(start >= 0 && end > start, 'live-calendar candidate helper is inspectable');
  const sandbox = {
    dayKey: () => '2026-12-13',
    inputTime: value => value,
    candidates: null
  };
  vm.runInNewContext(`${owner.slice(start, end)}\nthis.candidates=liveCalendarCandidates;`, sandbox);
  const calendar = {events: [
    {id: 'live-1', date: '2026-12-14', name: 'Texas Band', start: '20:00', end: '22:00', image: 'assets/calendar-texas-band.jpg'},
    {id: 'live-2', date: '2026-12-15', name: 'Second Band', start: '19:00', end: '21:00', image: 'assets/calendar-second-band.jpg'},
    {id: 'past', date: '2026-12-12', name: 'Past Band', start: '20:00', end: '22:00', image: 'assets/stage.webp'}
  ]};
  const workspaceState = {events: [{id: 'override', date: '2026-12-14', name: '  TEXAS   BAND ', status: 'Cancelled'}]};
  const result = sandbox.candidates(workspaceState, calendar, '2026-12-13');
  assert.equal(result.length, 1);
  assert.equal(result[0].name, 'Second Band');
  assert.equal(result[0].image, 'assets/calendar-second-band.jpg');
  assert.equal(calendar.events.length, 3, 'candidate selection does not mutate the calendar');
  assert.equal(workspaceState.events.length, 1, 'opening the import list does not create an override');
  assert.match(owner, /Nothing is copied into the workspace until you save/);
  assert.match(owner, /import-live-event[\s\S]*editEvent\('',sourceEvent\)/);
});
