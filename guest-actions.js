// Only named actions on the public pages. Never send search text, form data, a URL, or visitor IDs.
(() => {
  const api = window.TolbertsAPI;
  if (!api || new URLSearchParams(location.search).has('owner-preview') || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  const click = (kind,label) => {
    if(!label || api.session()) return;
    fetch(api.base+'/api/v1/click', {
      method:'POST', keepalive:true, credentials:'omit', referrerPolicy:'no-referrer',
      headers:{'Content-Type':'text/plain;charset=UTF-8'},
      body:JSON.stringify({kind,label:label.trim().slice(0,120)})
    }).catch(()=>{});
  };
  document.addEventListener('click',event=>{
    if (!event.isTrusted) return;
    const link = event.target.closest('a,button');
    if(!link) return;
    if(link.matches('.food-pick')) click('Dish',link.querySelector('h3')?.textContent);
    else if(link.matches('.menu-popular-links a')) click('Dish',link.dataset.dish || link.firstChild.textContent);
    else if(link.matches('[data-event]') && link.getAttribute('aria-expanded')!=='true'){
      const [day,name]=link.dataset.event.split('|');
      if(name) click('Show',day+' · '+name);
    } else if(link.matches('#order-options a')) click('Order',link.hasAttribute('data-order-direct')?'Tolbert’s':link.getAttribute('aria-label')?.replace(/^Order on /,''));
    else if(link.id==='inquiry-open') click('Contact','Group inquiry');
    else if(link.protocol==='tel:') click('Contact','Call');
    else if(link.protocol==='mailto:') click('Contact','Email');
    else if(link.href?.includes('google.com/maps/dir')) click('Contact','Directions');
    else if(link.href?.includes('grapevinetexasusa.com') && link.href.includes('parking')) click('Contact','Parking');
  },true);
})();
