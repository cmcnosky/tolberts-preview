(() => {
'use strict';
const chicagoDate = () => new Intl.DateTimeFormat('en-CA', {timeZone:'America/Chicago', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
const closing = {Monday:'9 pm',Tuesday:'10 pm',Wednesday:'11 pm',Thursday:'11 pm',Friday:'midnight',Saturday:'midnight',Sunday:'9 pm'};
function inquiryEmail() {
  const configured = window.OwnerPreview?.state?.settings?.content?.['links.contactEmail'] || '';
  if (configured) {
    const source = String(configured).trim();
    const address = source.startsWith('mailto:') ? source.slice(7) : source;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return address;
  }
  return 'tolbertsrestaurant@gmail.com';
}
function calendarClosure(date, schedule) {
  return schedule?.exception ? '' : window.tolbertsClosures?.get(date) || '';
}
function updateHours() {
  const day = new Intl.DateTimeFormat('en-US', {timeZone:'America/Chicago',weekday:'long'}).format(new Date());
  const ownerSchedule = window.OwnerPreview?.state ? window.OwnerPreview.getTodaySchedule?.() : null;
  const notice = calendarClosure(chicagoDate(), ownerSchedule);
  const status = $('#service-exception');
  if (status) {
    status.textContent = notice;
    status.hidden = !notice;
  }
  if (notice) {
    $('#today-hours').textContent = 'Closed today';
  } else if (ownerSchedule) {
    const label = ownerSchedule.exception && ownerSchedule.label ? ` · ${ownerSchedule.label}` : '';
    $('#today-hours').textContent = ownerSchedule.closed
      ? `Closed today${label}`
      : `${window.OwnerPreview.displayTime(ownerSchedule.open)}–${window.OwnerPreview.displayTime(ownerSchedule.close)}${label}`;
  } else {
    $('#today-hours').textContent = `11\u00a0am–${closing[day].replace(' ', '\u00a0')}`;
  }
  $$('.hours>div').forEach(row => row.classList.toggle('current-day', !notice && !ownerSchedule?.exception && $('dt', row).textContent === day));
}
document.addEventListener('tolberts:closures', updateHours);
updateHours();
(window.OwnerPreview?.ready || Promise.resolve()).then(updateHours);

const visitDate = $('#visit-date');
if (visitDate) {
  const result = $('#visit-date-hours');
  const musicLink = $('#visit-date-music');
  const formatDate = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Chicago', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'});
  function showVisitDate() {
    visitDate.min = chicagoDate();
    musicLink.hidden = true;
    if (!visitDate.value || !visitDate.validity.valid) {
      result.textContent = visitDate.value ? 'Choose today or a future date.' : '';
      return;
    }
    // Noon UTC stays on the selected calendar day throughout Central daylight and standard time.
    const date = new Date(visitDate.value + 'T12:00:00Z');
    const owner = window.OwnerPreview;
    const schedule = owner?.getTodaySchedule?.(date);
    const day = formatDate.format(date);
    const calendar = 'music.html?date=' + visitDate.value;
    musicLink.href = owner?.guestUrl?.(calendar) || calendar;
    const notice = calendarClosure(visitDate.value, schedule);
    if (notice || schedule?.closed) {
      result.textContent = day + ' · ' + (notice || (schedule.label ? 'Closed · ' + schedule.label : 'Closed'));
      return;
    }
    if (schedule) {
      const hours = owner.displayTime(schedule.open) + '–' + owner.displayTime(schedule.close);
      result.textContent = day + ' · ' + hours + (schedule.exception ? ' · ' + schedule.label : '') + '.';
    } else {
      const weekday = new Intl.DateTimeFormat('en-US', {weekday: 'long', timeZone: 'America/Chicago'}).format(date);
      const row = $$('.hours > div').find(row => $('dt', row).textContent === weekday);
      result.textContent = day + (row ? ' · Regular hours: ' + $('dd', row).textContent + '. ' : '. ') + 'Call to confirm special hours.';
    }
    musicLink.hidden = false;
  }
  visitDate.value = chicagoDate();
  document.addEventListener('tolberts:closures', showVisitDate);
  visitDate.addEventListener('input', showVisitDate);
  visitDate.closest('details').addEventListener('toggle', showVisitDate);
  showVisitDate();
  visitDate.closest('details').hidden = false;
  (window.OwnerPreview?.ready || Promise.resolve()).then(showVisitDate);
}
const form=$('#inquiry-form');
const dialog=$('#inquiry-dialog');
const intro=dialog.querySelector(':scope > p');
const send=form.querySelector('[type="submit"]');
const receipt=$('#inquiry-receipt');
const reply=$('#reply-address');
const messageStatus=$('#request-status');
let direct=false, requestId='', pending=false;
form.addEventListener('input',()=>{requestId='';});
$('#inquiry-open').addEventListener('click', async () => {
  form.elements.date.min=chicagoDate();
  openDialog(dialog);
  if(!pending && receipt.hidden && !form.hidden && window.TolbertsAPI?.inquiryStatus) {
    const service=await window.TolbertsAPI?.inquiryStatus().catch(()=>null);
    if (!form.hidden && dialog.open && !pending) {
      direct=service?.ready===true && !!crypto.randomUUID;
      reply.hidden=!direct;
      form.elements.email.required=direct;
      form.elements.email.disabled=!direct;
      send.textContent=direct?'Send request':'Prepare email';
      const customIntro=window.OwnerPreview?.state?.settings?.content?.['home.inquiryIntro'];
      intro.textContent=customIntro || (direct?'Send your request to the restaurant. Tolbert’s will reply by email to confirm availability.':'Prepare a message, then send it from your email app.');
    }
  }
});
$('#inquiry-done').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{
  if(receipt.hidden) return;
  receipt.hidden=true;
  intro.hidden=false;
  form.hidden=false;
  requestId='';
});
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(pending) return;
  const data=Object.fromEntries(new FormData(form));
  const name=data.name.trim();
  if(!name){form.elements.name.setCustomValidity('Please enter your name.');form.elements.name.reportValidity();return;}
  messageStatus.textContent='';
  if(direct) {
    requestId ||= crypto.randomUUID();
    pending=true;
    form.inert=true;
    send.textContent='Sending…';
    try {
      const saved=await window.TolbertsAPI.sendInquiry({...data,id:requestId});
      if(!saved?.received) throw new Error('No receipt');
      form.hidden=true;
      intro.hidden=true;
      receipt.hidden=false;
      receipt.querySelector('p').textContent='Reference '+saved.reference+'. Your request is in Tolbert’s inbox. Please wait for confirmation before making plans.';
      form.reset();
      receipt.focus();
      return;
    } catch(error) {
      if(error.status===422) {messageStatus.textContent=error.message;return;}
      if(error.status!==503) {
        messageStatus.textContent='We couldn’t confirm receipt. Retry with the same details, or call the restaurant.';
        return;
      }
      direct=false;
    } finally {
      pending=false;
      form.inert=false;
      send.textContent=direct?'Send request':'Prepare email';
    }
  }
  const topic = data.occasion === 'Private event' ? 'a private event' : data.occasion === 'Band booking' ? 'booking a band' : data.occasion.toLowerCase();
  const recipient = inquiryEmail();
  const message = `Hi Tolbert’s,\n\nI’d like to ask about ${topic}.\n\nName: ${name}\nPreferred date: ${data.date || 'Not sure yet'}\nApproximate group size: ${data.size || 'Not sure yet'}\n\n${data.message.trim() || 'Please let me know what’s available.'}\n\nThank you,\n${name}`;
  $('#inquiry-message').textContent = message;
  $('#inquiry-send').href = `mailto:${recipient}?subject=${encodeURIComponent(data.occasion + ' inquiry' + (data.date ? ' — ' + data.date : ''))}&body=${encodeURIComponent(message)}`;
  intro.hidden=true; $('#inquiry-form').hidden = true; $('#inquiry-result').hidden = false; $('#inquiry-result').focus();
});
$('input[name="name"]').addEventListener('input', event => event.target.setCustomValidity(''));
$('#inquiry-edit').addEventListener('click', () => {intro.hidden=false; $('#inquiry-result').hidden = true; $('#inquiry-form').hidden = false; $('#copy-status').textContent = ''; $('input[name="name"]').focus();});
$('#inquiry-copy').addEventListener('click', async () => {
  const recipient = inquiryEmail();
  try {await navigator.clipboard.writeText($('#inquiry-message').textContent); $('#copy-status').textContent = `Copied. Paste your message into an email to ${recipient}.`;}
  catch {$('#copy-status').textContent = `Select and copy the message above, then email ${recipient}.`;}
});
let toastTimer;
function toast(message) {$('#toast').textContent = message; $('#toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => {$('#toast').classList.remove('visible');$('#toast').textContent='';}, 4500);}

setInterval(updateHours,60000);
})();
