const {test,expect}=require('@playwright/test');

test('public review retry keeps the submission key and list failure cannot erase success',async({page})=>{
  let releaseList;
  const failFirstList=new Promise(resolve=>{releaseList=resolve;});
  let listRequests=0;
  const posts=[];
  await page.route('**/api/public/reviews*',async route=>{
    if(route.request().method()==='POST'){
      posts.push(route.request().postDataJSON());
      if(posts.length===1)return route.abort();
      return route.fulfill({status:201,json:{status:'pending'}});
    }
    if(++listRequests===1){await failFirstList;return route.fulfill({status:503,json:{}});}
    if(listRequests===2)return route.fulfill({json:{count:2,average:5,
      reviews:[{name:'First fixture',text:'Published test text',rating:5,locale:'en'}],nextCursor:'opaque-cursor'
    }});
    expect(new URL(route.request().url()).searchParams.get('cursor')).toBe('opaque-cursor');
    return route.fulfill({json:{count:1,average:5,
      reviews:[{name:'Second fixture',text:'Another review text',rating:5,locale:'en'}],nextCursor:null
    }});
  });
  await page.goto('/en',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#reviews-title')).toHaveText('Customer reviews');
  await page.getByRole('button',{name:'Write a review'}).click();
  await page.getByLabel('Your name').fill('Review tester');
  await page.getByLabel('Rating').selectOption('5');
  await page.getByLabel('Your review').fill('This is a test review.');
  const submit=page.getByRole('button',{name:'Submit',exact:true});
  await submit.click();
  await expect(page.locator('#review-message')).toContainText('Could not submit');
  await submit.click();
  await expect(page.locator('#review-message')).toContainText('awaiting moderation');
  expect(posts).toHaveLength(2);
  expect(posts[0].submissionId).toBeTruthy();
  expect(posts[1]).toEqual(posts[0]);
  releaseList();
  await expect(page.locator('#review-list-message')).toHaveText('Could not load reviews.');
  await expect(page.locator('#review-message')).toContainText('awaiting moderation');
  await page.getByRole('button',{name:'Retry loading'}).click();
  await expect(page.getByText('First fixture')).toBeVisible();
  await page.getByRole('button',{name:'More reviews'}).click();
  await expect(page.getByText('Second fixture')).toBeVisible();
  await expect(page.getByRole('button',{name:'More reviews'})).toHaveCount(0);
  await page.locator('#language-switcher button[data-lang="lv"]').click();
  await expect(page.locator('#reviews-title')).toHaveText('Klientu atsauksmes');
});

test('quick filter switches ignore stale rows and stale moderation refreshes the queue',async({page})=>{
  await page.addInitScript(()=>{localStorage.setItem('inv_role','admin');localStorage.setItem('inv_token','browser-test-only');});
  let releasePending, finishPending, post;
  const pendingGate=new Promise(resolve=>{releasePending=resolve;});
  const pendingFulfilled=new Promise(resolve=>{finishPending=resolve;});
  const row={id:'a17a76f8-f949-4b79-bc7e-6ee98d0ea6da',name:'Hidden fixture',status:'hidden',text:'Synthetic review',rating:5,locale:'en',createdAt:'2026-12-07T10:00:00.000Z',version:6};
  await page.route(/\/api\/admin\/reviews(?:\/|\?)/,async route=>{
    if(route.request().method()==='POST'){
      post=route.request().postDataJSON();
      return route.fulfill({status:409,json:{error:'Review changed or was deleted'}});
    }
    const filter=new URL(route.request().url()).searchParams.get('status');
    if(filter==='pending'){
      await pendingGate;
      await route.fulfill({json:{reviews:[{...row,name:'Stale pending fixture',status:'pending'}],count:1,page:1}});
      finishPending();
      return;
    }
    return route.fulfill({json:{reviews:post?[]:[row],count:post?0:1,page:1}});
  });
  await page.goto('/reviews-admin.html',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#review-status')).toHaveText('Загрузка…');
  await page.getByLabel('Статус').selectOption('hidden');
  await expect(page.getByText('Hidden fixture · Скрыт')).toBeVisible();
  releasePending();
  await pendingFulfilled;
  await expect(page.getByText('Stale pending fixture')).toHaveCount(0);
  await page.getByRole('button',{name:'Опубликовать'}).click();
  await expect(page.locator('#review-status')).toContainText('Отзыв уже изменён или удалён.');
  await expect(page.getByText('Нет отзывов.')).toBeVisible();
  expect(post).toEqual({action:'publish',version:6});
});

test('the shortcut beside Contact opens the existing review form on short screens',async({page},info)=>{
  if(info.project.name==='mobile-chromium')await page.setViewportSize({width:320,height:640});
  await page.route('**/api/public/reviews*',r=>r.fulfill({json:{count:0,average:0,reviews:[],nextCursor:null}}));
  await page.goto('/en',{waitUntil:'domcontentloaded'});
  const shortcut=page.locator('#review-shortcut'), contact=page.locator('#contact-cta');
  const form=page.locator('#review-form'), name=page.getByLabel('Your name',{exact:true});
  await expect(shortcut).toHaveText(/Write a review/);
  await expect(shortcut).toBeInViewport({ratio:0.9});
  const a=await shortcut.boundingBox(),b=await contact.boundingBox();
  expect(a&&b&&Math.abs(a.y-b.y)<3).toBeTruthy();
  expect(a.x+a.width).toBeLessThanOrEqual(await page.evaluate(()=>innerWidth));
  await expect(form).toBeHidden();
  await shortcut.focus();
  await page.keyboard.press('Enter');
  await expect(form).toBeVisible();
  await expect(form).toBeFocused();
  await expect(name).toBeInViewport();
  await expect(page.locator('#review-open')).toHaveAttribute('aria-expanded','true');
  await page.locator('#review-open').click();
  await expect(form).toBeHidden();
  await shortcut.click();
  await expect(form).toBeVisible();
  await expect(name).toBeInViewport();
});

test('shared review link lands on an open form without clicking the page',async({page},info)=>{
  if(info.project.name==='mobile-chromium')await page.setViewportSize({width:320,height:640});
  await page.route('**/api/public/reviews*',r=>r.fulfill({json:{count:0,average:0,reviews:[],nextCursor:null}}));
  for(const [path,locale,label] of [['/review','ru','Ваше имя'],['/en/review','en','Your name']]){
    await page.goto(path,{waitUntil:'domcontentloaded'});
    await expect(page).toHaveURL(new RegExp('/'+locale+'#customer-reviews$'));
    await expect(page.locator('#review-open')).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('#customer-reviews:focus, #review-form:focus')).toHaveCount(1);
    await expect(page.getByLabel(label,{exact:true})).toBeInViewport();
  }
  await page.goto('/en',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#review-form')).toBeHidden();
  await page.evaluate(()=>{window.location.hash='customer-reviews';});
  await expect(page.getByLabel('Your name',{exact:true})).toBeInViewport();
});
