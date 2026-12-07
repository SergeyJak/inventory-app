(() => {
  const section = document.getElementById('customer-reviews');
  if (!section) return;
  const $ = id => document.getElementById(id);
  const form = $('review-form'), list = $('review-list'), message = $('review-message'), more = $('review-more');
  const listMessage = $('review-list-message'), open = $('review-open');
  const copies = window.catalogTranslations;
  let nextCursor = null, count = 0, average = 0, reviews = [], loaded = false;
  let loading = false, listFailed = false, formNotice = null, submission = null;
  let selectedLocale = 'ru';
  function node(tag, value, className) {
    const n = document.createElement(tag); n.textContent = value; if (className) n.className = className; return n;
  }
  function render() {
    selectedLocale = copies[document.documentElement.lang] ? document.documentElement.lang : 'ru';
    const t = copies[selectedLocale].reviews;
    more.textContent = listFailed ? t.retry : t.more;
    message.textContent = formNotice ? t[formNotice] : '';
    listMessage.textContent = listFailed ? t.listError : '';
    $('review-summary').textContent = count ? new Intl.NumberFormat(selectedLocale,{minimumFractionDigits:1,maximumFractionDigits:1}).format(average)+' / 5 · '+count : '';
    list.replaceChildren();
    if (loaded && !reviews.length) list.append(node('p',t.empty));
    reviews.forEach(r=>{
      const card=node('article','','review-card');
      card.lang=r.locale;
      const rating=node('span','★'.repeat(r.rating)+'☆'.repeat(5-r.rating),'review-stars');
      rating.setAttribute('aria-label',r.rating+' / 5');
      card.append(node('strong',r.name),rating,node('p',r.text));
      if(r.reply){const reply=node('div','','review-reply');reply.lang=selectedLocale;reply.append(node('strong',t.reply),node('p',r.reply));card.append(reply);}
      list.append(card);
    });
    more.hidden=!nextCursor&&!listFailed;
  }
  async function load(cursor=null){
    if(loading)return;loading=true;more.disabled=true;
    try{
      const res=await fetch('/api/public/reviews'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{cache:'no-store'});
      if(!res.ok)throw Error();
      const data=await res.json();
      count=data.count;average=data.average;reviews=cursor?reviews.concat(data.reviews):data.reviews;
      nextCursor=data.nextCursor;loaded=true;listFailed=false;
    }catch{listFailed=true;}
    finally{loading=false;more.disabled=false;render();}
  }
  const shortcut = $('review-shortcut');
  function setFormOpen(expanded) {
    form.hidden = !expanded;
    open.setAttribute('aria-expanded', String(expanded));
  }
  open.addEventListener('click', () => {
    const expanded = form.hidden;
    setFormOpen(expanded);
    if (expanded) $('review-name').focus();
  });
  function openFromShortcut() {
    setFormOpen(true);
    form.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: 'instant', block: 'start' });
  }
  function openFromHash() {
    if (location.hash === '#' + section.id) openFromShortcut();
  }
  shortcut?.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openFromShortcut();
  });
  window.addEventListener('hashchange', openFromHash);
  more.addEventListener('click',()=>load(nextCursor));
  form.addEventListener('submit',async e=>{
    e.preventDefault();const button=$('review-submit');if(button.disabled)return;button.disabled=true;formNotice=null;render();
    try{
      const fields=Object.fromEntries(new FormData(form));
      const data={name:fields.name.trim(),text:fields.text.trim(),rating:Number(fields.rating),website:fields.website};
      const identity=JSON.stringify(data);
      if(submission?.identity!==identity){
        submission={identity,body:JSON.stringify({...data,locale:selectedLocale,submissionId:crypto.randomUUID()})};
      }
      const res=await fetch('/api/public/reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:submission.body});
      if(!res.ok)throw Error();
      submission=null;form.reset();setFormOpen(false);open.focus();formNotice='success';
    }catch{formNotice='submitError';}
    finally{button.disabled=false;render();}
  });
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  render();
  requestAnimationFrame(openFromHash);
  if (location.hash === '#' + section.id) {
    // The catalog can reflow above the form when images or live products arrive.
    // Once the visitor interacts, do not move their reading position.
    let landing = true;
    const stopLanding = () => { landing = false; };
    for (const event of ['pointerdown','wheel','touchstart','keydown']) {
      window.addEventListener(event,stopLanding,{once:true,passive:true});
    }
    const alignLanding = () => requestAnimationFrame(() => {
      if (landing && !form.hidden && location.hash === '#' + section.id) {
        section.scrollIntoView({ behavior:'instant', block:'start' });
      }
    });
    window.addEventListener('load',alignLanding,{once:true});
    window.addEventListener('heysmart:catalog-products',alignLanding,{once:true});
  }
  load();
})();
