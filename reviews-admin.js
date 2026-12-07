(() => {
  const token=localStorage.getItem('inv_token');
  if(!token || localStorage.getItem('inv_role')!=='admin'){location.replace(token?'/':'/login.html');return;}
  const $=id=>document.getElementById(id);
  const headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'};
  const root=$('reviews-admin'), rows=$('review-rows'), status=$('review-status'), filter=$('review-filter');
  const prev=$('review-prev'), next=$('review-next'), refresh=$('review-refresh'), pager=$('review-page');
  const labels={pending:'На модерации',published:'Опубликован',hidden:'Скрыт'};
  let page=1, generation=0, writing=false;root.hidden=false;
  function node(tag,text,cls){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;}
  async function request(url,options={}){
    const res=await fetch(url,{headers,cache:'no-store',...options});
    if(res.status===401){location.replace('/login.html');throw Error('Сессия истекла');}
    if(!res.ok){
      const error=Error('Ошибка '+res.status);error.status=res.status;throw error;
    }
    return res.json();
  }
  function actionButton(label,action,r,reply,cls){
    const b=node('button',label,cls);b.type='button';
    b.onclick=async()=>{
      if(writing || (action==='delete'&&!confirm('Удалить отзыв навсегда?')))return;
      writing=true;b.disabled=true;filter.disabled=true;refresh.disabled=true;
      let reload=true, notice='';
      try{
        await request('/api/admin/reviews/'+encodeURIComponent(r.id),{
          method:'POST',body:JSON.stringify({action,reply:reply?.value,version:r.version??0})
        });
      }catch(e){
        if(e.status===409)notice='Отзыв уже изменён или удалён. Проверьте обновлённый список.';
        else{reload=false;status.textContent=e.message;}
      }finally{writing=false;b.disabled=false;filter.disabled=false;refresh.disabled=false;}
      if(reload)await load(page,notice);
    };return b;
  }
  async function load(requestedPage=1,notice=''){
    if(writing)return;
    const version=++generation, requestedFilter=filter.value;
    status.textContent='Загрузка…';rows.replaceChildren();pager.textContent='';prev.disabled=next.disabled=true;
    try{
      const data=await request('/api/admin/reviews?status='+encodeURIComponent(requestedFilter)+'&page='+requestedPage);
      if(version!==generation || requestedFilter!==filter.value)return;
      if(!data.reviews.length&&requestedPage>1)return load(Math.min(requestedPage-1,Math.max(1,Math.ceil(data.count/25))),notice);
      page=data.page;
      status.textContent=(notice?notice+' ':'')+'Отзывов: '+data.count;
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
      pager.textContent=page+' / '+Math.max(1,Math.ceil(data.count/25));prev.disabled=page===1;next.disabled=page*25>=data.count;
    }catch(e){if(version===generation)status.textContent=(notice?notice+' ':'')+e.message;}
  }
  filter.onchange=()=>{page=1;load();};refresh.onclick=()=>load(page);
  prev.onclick=()=>load(page-1);next.onclick=()=>load(page+1);load();
})();
