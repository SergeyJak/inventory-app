(() => {
  const token=localStorage.getItem('inv_token');
  if(!token || localStorage.getItem('inv_role')!=='admin'){location.replace(token?'/':'/login.html');return;}
  const $=id=>document.getElementById(id);
  const headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'};
  const root=$('reviews-admin'), rows=$('review-rows'), status=$('review-status'), filter=$('review-filter');
  const labels={pending:'На модерации',published:'Опубликован',hidden:'Скрыт'};
  let page=1, busy=false;root.hidden=false;
  function node(tag,text,cls){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;}
  async function request(url,options={}){
    const res=await fetch(url,{headers,cache:'no-store',...options});
    if(res.status===401){location.replace('/login.html');throw Error('Сессия истекла');}
    if(!res.ok)throw Error('Ошибка '+res.status);return res.json();
  }
  function actionButton(label,action,r,reply,cls){
    const b=node('button',label,cls);b.type='button';
    b.onclick=async()=>{if(action==='delete'&&!confirm('Удалить отзыв навсегда?'))return;
      if(busy)return;busy=true;b.disabled=true;
      try{await request('/api/admin/reviews/'+encodeURIComponent(r.id),{method:'POST',body:JSON.stringify({action,reply:reply?.value})});}
      catch(e){status.textContent=e.message;busy=false;b.disabled=false;return;}
      busy=false;await load();
    };return b;
  }
  async function load(){
    if(busy)return;busy=true;status.textContent='Загрузка…';
    try{const data=await request('/api/admin/reviews?status='+encodeURIComponent(filter.value)+'&page='+page);
      if(!data.reviews.length&&page>1){page--;busy=false;return load();}
      rows.replaceChildren();status.textContent='Отзывов: '+data.count;
      if(!data.reviews.length)rows.append(node('p','Нет отзывов.'));
      data.reviews.forEach(r=>{
        const card=node('article','','review-row'), actions=node('div','','review-actions'), reply=document.createElement('textarea');
        card.append(node('strong',r.name+' · '+labels[r.status]),node('p','★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+' · '+r.locale+' · '+r.createdAt.slice(0,10),'stars'),node('p',r.text));
        reply.maxLength=1500;reply.rows=3;reply.placeholder='Публичный ответ HeySmart';reply.setAttribute('aria-label','Ответ на отзыв '+r.name);reply.value=r.reply||'';
        card.append(reply);
        if(r.status!=='published')actions.append(actionButton('Опубликовать','publish',r,null,'publish'));
        if(r.status!=='hidden')actions.append(actionButton('Скрыть','hide',r));
        actions.append(actionButton('Сохранить ответ','reply',r,reply),actionButton('Удалить','delete',r,null,'remove'));card.append(actions);rows.append(card);
      });
      $('review-page').textContent=page+' / '+Math.max(1,Math.ceil(data.count/25));$('review-prev').disabled=page===1;$('review-next').disabled=page*25>=data.count;
    }catch(e){status.textContent=e.message;}finally{busy=false;}
  }
  filter.onchange=()=>{page=1;load();};$('review-refresh').onclick=load;
  $('review-prev').onclick=()=>{if(!busy&&page>1){page--;load();}};$('review-next').onclick=()=>{if(!busy){page++;load();}};load();
})();