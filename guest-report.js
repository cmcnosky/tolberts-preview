// Read-only totals and owner-only correspondence live outside the public website data.
(() => {
  const root = document.querySelector('#workspace');
  if (!root) return;
  const api = window.TolbertsAPI;
  const node = (name,text,cls) => {
    const el=document.createElement(name);
    if(text!=null) el.textContent=text;
    if(cls) el.className=cls;
    return el;
  };
  const control = (text,run) => {
    const el=node('button',text);
    el.type='button';
    el.addEventListener('click',run);
    return el;
  };
  const stamp = new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  function correspondence(entry,box) {
    const card=node('details');
    const heading=node('summary',(entry.handled?'Handled · ':'New · ')+entry.occasion+' · '+stamp.format(entry.created*1000));
    const meta=[entry.date || 'Date undecided',entry.size?entry.size+' guests':'Party size undecided','Ref. '+entry.request_id.slice(0,8).toUpperCase()];
    const reply=node('a','Email '+entry.name);
    reply.href='mailto:'+encodeURIComponent(entry.email).replace('%40','@')+'?subject='+encodeURIComponent('Tolbert’s — '+entry.occasion);
    const status=node('p');
    status.setAttribute('role','status');
    const change=control(entry.handled?'Reopen request':'Mark handled',async()=>{
      change.disabled=true;
      try{await api.handleInquiry(entry.request_id,!entry.handled);await report(box)}
      catch{change.disabled=false;status.textContent='Could not save the change. Refresh and try again.'}
    });
    const actions=node('div',null,'guest-actions');
    actions.append(reply,change);
    card.append(heading,node('p',meta.join(' · ')),node('strong',entry.name+' · '+entry.email),node('p',entry.message),actions,status);
    return card;
  }
  async function report(box) {
    const state=node('p','Loading guest activity…');
    state.setAttribute('role','status');
    box.replaceChildren(state);
    try {
      const data=await api.getGuestReport();
      if (!box.isConnected || !box.contains(state) || !api.session()) return;
      const head=node('div',null,'guest-actions');
      head.append(node('h2','Group and event requests'),control('Refresh',()=>report(box)));
      box.replaceChildren(head);
      if(!data.ready) box.append(node('p','Guests can email or call. Change the starter password in Settings to turn on direct requests and protect guest contact details.'));
      else {
        box.append(node('p',data.requests.length?'Up to 100 recent requests, unanswered first. Check here for new requests. Reply by email to confirm arrangements.':'No requests yet. Check here for new requests.'));
        data.requests.forEach(entry=>box.append(correspondence(entry,box)));
      }
      box.append(node('h2','Website clicks'),node('p','Last 30 days, including today in Grapevine. Counts are taps on links and buttons. Repeat clicks count. Orders and bookings are not tracked.'));
      const totals=node('div',null,'guest-totals');
      for (const [kind,title] of [['Dish','Featured dishes'],['Show','Show details'],['Order','Ordering services'],['Contact','Contact and directions']]) {
        const panel=node('section');
        panel.append(node('h3',title));
        const rows=data.clicks.filter(row=>row.kind===kind);
        if(!rows.length) panel.append(node('p','No clicks yet.'));
        for(const row of rows) {
          const line=node('div');
          line.append(node('span',row.label),node('strong',row.total));
          panel.append(line);
        }
        totals.append(panel);
      }
      box.append(totals);
    } catch {
      box.replaceChildren(node('p','Guest activity is unavailable. Check your connection or sign in again.'),control('Retry',()=>report(box)));
    }
  }
  const load=()=>{
    const box=root.querySelector('#guest-report');
    if(box && !box.hasChildNodes()) report(box);
  };
  new MutationObserver(load).observe(root,{childList:true,subtree:true});
  load();
})();
