(() => {
  const section = document.getElementById('customer-reviews');
  if (!section) return;
  const $ = id => document.getElementById(id);
  const copies = {
    ru: ['Отзывы покупателей','Оставить отзыв','Ваше имя','Оценка','Ваш отзыв','Отправить','Спасибо! Отзыв появится после модерации.','Пока нет опубликованных отзывов.','Ответ HeySmart','Не удалось выполнить запрос. Попробуйте позже.','Ещё отзывы','Отзывы проходят модерацию. Не указывайте личные данные.'],
    en: ['Customer reviews','Write a review','Your name','Rating','Your review','Submit','Thank you! Your review is awaiting moderation.','No published reviews yet.','HeySmart reply','Something went wrong. Please try again later.','More reviews','Reviews are moderated. Do not include personal data.'],
    lv: ['Klientu atsauksmes','Rakstīt atsauksmi','Jūsu vārds','Vērtējums','Jūsu atsauksme','Nosūtīt','Paldies! Atsauksme gaida apstiprinājumu.','Vēl nav publicētu atsauksmju.','HeySmart atbilde','Neizdevās. Mēģiniet vēlāk.','Vairāk atsauksmju','Atsauksmes tiek moderētas. Nenorādiet personas datus.']
  };
  const form = $('review-form'), list = $('review-list'), message = $('review-message'), more = $('review-more');
  let locale = 'ru', page = 1, count = 0, average = 0, reviews = [], loaded = false, busy = false, notice = null;
  function node(tag, value, className) {
    const n = document.createElement(tag); n.textContent = value; if (className) n.className = className; return n;
  }
  function render() {
    locale = copies[document.documentElement.lang] ? document.documentElement.lang : 'ru';
    const t = copies[locale];
    ['reviews-title','review-open','review-name-label','review-rating-label','review-text-label','review-submit'].forEach((id,i)=>{$(id).textContent=t[i];});
    $('review-policy').textContent=t[11]; more.textContent=t[10];
    message.textContent=notice === 'success' ? t[6] : notice === 'error' ? t[9] : '';
    $('review-summary').textContent=count ? average.toFixed(1)+' / 5 · '+count : '';
    list.replaceChildren();
    if (loaded && !reviews.length) list.append(node('p',t[7]));
    reviews.forEach(r=>{
      const card=node('article','','review-card');
      const rating=node('span','★'.repeat(r.rating)+'☆'.repeat(5-r.rating),'review-stars');
      rating.setAttribute('aria-label',r.rating+' / 5');
      card.append(node('strong',r.name),rating,node('p',r.text));
      if(r.reply){const reply=node('div','','review-reply');reply.append(node('strong',t[8]),node('p',r.reply));card.append(reply);}
      list.append(card);
    });
    more.hidden=reviews.length>=count;
  }
  async function load(next=1){
    if(busy)return;busy=true;more.disabled=true;
    try{const res=await fetch('/api/public/reviews?page='+next,{cache:'no-store'});if(!res.ok)throw Error();
      const data=await res.json();count=data.count;average=data.average;reviews=next===1?data.reviews:reviews.concat(data.reviews);page=next;loaded=true;
    }catch{notice='error';}finally{busy=false;more.disabled=false;render();}
  }
  $('review-open').addEventListener('click',()=>{form.hidden=!form.hidden; $('review-open').setAttribute('aria-expanded',String(!form.hidden)); if(!form.hidden)$('review-name').focus();});
  more.addEventListener('click',()=>load(page+1));
  form.addEventListener('submit',async e=>{
    e.preventDefault();const button=$('review-submit');if(button.disabled)return;button.disabled=true;notice=null;
    try{const data=Object.fromEntries(new FormData(form));data.rating=Number(data.rating);data.locale=locale;
      const res=await fetch('/api/public/reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      if(!res.ok)throw Error();form.reset();form.hidden=true;$('review-open').setAttribute('aria-expanded','false');notice='success';
    }catch{notice='error';}finally{button.disabled=false;render();}
  });
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  render();load();
})();