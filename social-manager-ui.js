(() => {
  const token = localStorage.getItem('inv_token');
  if (!token || localStorage.getItem('inv_role') !== 'admin') {
    location.replace(token ? '/' : '/login.html'); return;
  }
  const $ = id => document.getElementById(id);
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  let enabled = false, busy = false, section = 'reply';
  const drafts = { reply: '', post: '' }, inputs = { reply: '', post: '' };
  async function request(url, options = {}) {
    const res = await fetch(url, { ...options, headers, cache: 'no-store' });
    if (res.status === 401 || res.status === 403) {
      location.replace(res.status === 401 ? '/login.html' : '/');
      throw new Error('Нет доступа');
    }
    if (res.status === 409) {
      const result = await res.json().catch(() => ({}));
      if (result.code === 'INBOX_SCOPE_CHANGED') {
        throw Object.assign(new Error('Аккаунты Meta изменились.'), {code:result.code});
      }
      throw Object.assign(new Error('Запрос не выполнен (' + res.status + ')'), {code:result.code});
    }
    if (!res.ok) {
      const result = await res.json().catch(() => ({}));
      throw Object.assign(new Error(res.status === 429 ? 'Лимит запросов. Попробуйте позже.' : 'Запрос не выполнен (' + res.status + ')'), {code:result.code});
    }
    return res.json();
  }
  const oauthStatus = $('social-oauth-status'), oauthConnect = $('social-oauth-connect'), oauthRemove = $('social-oauth-remove');
  const igSubscriptionCheck = $('social-ig-subscription-check'), igSubscriptionStatus = $('social-ig-subscription-status');
  const igSubscriptionActivate = $('social-ig-subscription-activate');
  const oauthResult = new URLSearchParams(location.search).get('meta_oauth');
  const oauthMessages = {saved:'Токен сохранён. Получение сообщений ещё не проверено.',invalid:'Сессия подключения истекла или недействительна.',cancelled:'Подключение отменено.',asset_mismatch:'Meta вернула другой бизнес-портфель или аккаунт. Проверьте настройки.',permission_mismatch:'Meta не выдала нужные права или выдала лишние. Проверьте конфигурацию подключения.',busy:'Подключение занято активацией. Попробуйте позже.',failed:'Не удалось получить или проверить токен.'};
  if (oauthResult) history.replaceState(null,'',location.pathname);
  let oauthCapabilities = {};
  const describeOAuthError = error => igSubscriptionErrors[error.code] || error.message;
  function updateOAuthControls(pending = false) {
    oauthConnect.disabled = pending || oauthCapabilities.enabled !== true;
    oauthRemove.disabled = pending || oauthCapabilities.canRemove !== true;
    igSubscriptionCheck.disabled = pending || oauthCapabilities.authorized !== true;
    igSubscriptionActivate.disabled = pending || oauthCapabilities.canActivate !== true;
  }
  async function loadOAuth() {
    try {
      const result = await request('/api/admin/social/oauth/status');
      oauthCapabilities = result;
      updateOAuthControls();
      oauthStatus.textContent = (oauthMessages[oauthResult] || '') + ' ' + (!result.enabled ? 'OAuth отключён или не настроен.' : result.authorized ? 'Сохранена авторизация @' + result.connection.username + ' (ID ' + result.connection.accountId + '). Действительность токена и webhook ещё не проверены.' : 'Нет сохранённой авторизации.');
    } catch (error) {oauthStatus.textContent=error.message;}
  }
  oauthConnect.addEventListener('click',async()=>{
    updateOAuthControls(true);
    try {
      const result=await request('/api/admin/social/oauth/start',{method:'POST'});
      const url=new URL(result.url);
      if(url.origin!=='https://www.facebook.com'||url.pathname!=='/dialog/oauth') throw new Error('Недопустимый URL');
      location.assign(url.href);
    } catch(error){oauthStatus.textContent=describeOAuthError(error);updateOAuthControls();}
  });
  oauthRemove.addEventListener('click',async()=>{
    if(!confirm('Удалить локальный токен? Для полного отзыва доступа удалите приложение в Meta.')) return;
    updateOAuthControls(true);
    try{await request('/api/admin/social/oauth/connection',{method:'DELETE'});location.replace('/social-manager');}
    catch(error){oauthStatus.textContent=describeOAuthError(error);updateOAuthControls();}
  });
  const igSubscriptionErrors = {
    OAUTH_DISABLED_OR_NOT_CONFIGURED:'Проверка Meta отключена или не настроена.',
    INSTAGRAM_NOT_CONNECTED:'Нет действующего сохранённого подключения Instagram. Сначала подключите аккаунт.',
    META_ACCOUNT_MISMATCH:'Проверка остановлена: серверная настройка не совпадает с подтверждённым Instagram Graph Account ID.',
    META_TOKEN_DECRYPT_FAILED:'Не удалось безопасно прочитать сохранённое подключение. Переподключите Instagram.',
    META_TOKEN_INVALID:'Meta отклонила access token. Переподключите Instagram.',
    META_PERMISSION_DENIED:'У приложения нет нужного доступа к подпискам Instagram. Проверьте разрешения Meta.',
    META_RATE_LIMITED:'Meta временно ограничила запросы. Повторите проверку позже.',
    META_REQUEST_REJECTED:'Meta отклонила запрос. Проверьте Graph Account ID и конфигурацию приложения.',
    META_TIMEOUT:'Meta не ответила вовремя. Повторите проверку позже.',
    META_API_UNAVAILABLE:'Не удалось получить безопасный ответ от Meta. Проверьте подключение и повторите попытку.',
    META_INVALID_RESPONSE:'Meta вернула ответ в неожиданном формате.',
    RATE_LIMITED:'Слишком много проверок. Повторите позже.',
    META_ACTIVATION_CONFIRM_REQUIRED:'Необходимо подтвердить активацию.',
    META_WEBHOOK_NOT_CONFIGURED:'Для активации нужен тестовый режим вебхука без сохранения сообщений.',
    META_INBOX_MUST_BE_DISABLED:'Перед активацией отключите приём сообщений в HeySmart.',
    META_ACTIVATION_BUSY:'Подключение занято другой операцией. Попробуйте позже.',
    META_SUBSCRIPTION_UNKNOWN:'Подписка не изменена: текущий статус не определён.',
    META_SUBSCRIPTION_OTHER_FIELDS:'Подписка не изменена: уже есть другие поля. Проверьте настройки в Meta.',
    META_SUBSCRIPTION_UNEXPECTED_FIELDS:'Meta показала дополнительные поля после запроса. Проверьте поля приложения в Meta и не повторяйте активацию.',
    META_ACTIVATION_UNCONFIRMED:'Результат активации не подтверждён. Сначала нажмите «Проверить подписку Instagram».',
  };
  async function runSubscription(activate) {
    if(activate ? igSubscriptionActivate.disabled : igSubscriptionCheck.disabled) return;
    if(activate && !confirm('Запросить у Meta подписку на события messages? Meta начнёт доставлять события. В тестовом режиме HeySmart их подтверждает, но не сохраняет и не отправляет сообщения.')) return;
    updateOAuthControls(true);
    igSubscriptionStatus.textContent=activate?'Активируем подписку и проверяем результат…':'Проверяем подписку Instagram в Meta…';
    try {
      const result=await request('/api/admin/social/oauth/subscription',activate?{method:'POST',body:JSON.stringify({confirm:'messages'})}:{});
      const fields=Array.isArray(result.fields)?result.fields:null;
      const unknown='не удалось определить';
      const subscription=result.status==='subscribed'?'подписка приложения есть':
        result.status==='not_subscribed'?'подписки приложения нет':'статус подписки '+unknown;
      igSubscriptionStatus.textContent='Instagram Graph ID '+result.accountId+': '+subscription+'. '+
        'Наше приложение: '+(result.appPresent===true?'найдено':result.appPresent===false?'не найдено':unknown)+'. '+
        'Поле messages: '+(result.messagesSubscribed===true?'подписано':result.messagesSubscribed===false?'не подписано':unknown)+'. '+
        'Поля: '+(fields===null?unknown:fields.length?fields.join(', '):'нет')+'. Сохранение сообщений этим действием не включается.';
      if(!activate && result.diagnostic && Array.isArray(result.diagnostic.pages)) {
        igSubscriptionStatus.textContent+=' Диагностика (структура ответа): '+JSON.stringify(result.diagnostic.pages);
      }
    } catch(error) {
      igSubscriptionStatus.textContent=igSubscriptionErrors[error.code]||error.message;
    } finally {updateOAuthControls();}
  }
  igSubscriptionCheck.addEventListener('click',()=>runSubscription(false));
  igSubscriptionActivate.addEventListener('click',()=>runSubscription(true));
  let inboxBusy = false, inboxCursor = null;
  const inboxGroups = new Map(), inboxIds = new Set();
  const more = $('social-inbox-more'), refresh = $('social-inbox-refresh');
  function lockInbox(value) {
    inboxBusy = value;
    more.disabled = refresh.disabled = value;
  }
  function node(tag, value) {
    const element = document.createElement(tag);
    element.textContent = value;
    return element;
  }
  async function loadInbox(append = false) {
    if (inboxBusy || (append && !inboxCursor)) return;
    lockInbox(true);
    const status = $('social-inbox-status'), list = $('social-inbox-list');
    status.textContent = 'Загрузка…';
    if (!append) {
      inboxCursor = null; more.hidden = true;
      inboxGroups.clear(); inboxIds.clear(); list.replaceChildren();
    }
    try {
      const result = await request('/api/admin/social/inbox' +
        (append ? '?cursor=' + encodeURIComponent(inboxCursor) : ''));
      const channels = result.configuredChannels || [];
      $('social-meta-state').textContent = channels.length
        ? 'Настроены webhook: ' + channels.join(', ') + '. Реальная подписка Meta не подтверждена.'
        : 'Webhook Meta не настроены или отключены.';
      if (!result.enabled || !channels.length) {
        inboxCursor = null; more.hidden = true;
        inboxGroups.clear(); inboxIds.clear(); list.replaceChildren();
        status.textContent = 'Получение сообщений отключено или не настроено.'; return;
      }
      for (const message of result.messages) {
        if (inboxIds.has(message._id)) continue;
        inboxIds.add(message._id);
        if (!inboxGroups.has(message.conversation)) {
          const article = node('article', '');
          article.className = 'social-message';
          const title = node('strong', (message.channel === 'facebook' ? 'Facebook' : 'Instagram') + ' · Диалог ' + message.conversation.slice(0, 10));
          const remove = node('button', 'Удалить сохранённую переписку');
          remove.type = 'button';
          remove.onclick = async () => {
            if (inboxBusy || !confirm('Удалить сохранённые сообщения этого диалога из HeySmart? В Meta переписка останется.')) return;
            lockInbox(true); remove.disabled = true;
            try {
              await request('/api/admin/social/inbox/' + encodeURIComponent(message.conversation), { method: 'DELETE' });
            } catch (error) {
              status.textContent = error.message; return;
            } finally { lockInbox(false); remove.disabled = false; }
            await loadInbox();
          };
          const body = node('div', '');
          article.append(title, body, remove); list.append(article);
          inboxGroups.set(message.conversation, body);
        }
        const body = inboxGroups.get(message.conversation);
        body.append(node('p', message.text), node('small', new Date(message.timestamp).toLocaleString('ru-LV', { timeZone: 'Europe/Riga' })));
      }
      inboxCursor = result.nextCursor || null; more.hidden = !inboxCursor;
      status.textContent = inboxIds.size ? 'Показано сообщений: ' + inboxIds.size : 'Новых текстовых сообщений пока нет.';
    } catch (error) {
      if (append && error.code === 'INBOX_SCOPE_CHANGED') {
        lockInbox(false);
        return await loadInbox();
      }
      status.textContent = error.message;
    } finally { lockInbox(false); }
  }
  refresh.addEventListener('click', () => loadInbox());
  more.addEventListener('click', () => loadInbox(true));
  function refreshControls() {
    $('social-generate').disabled = !enabled || busy;
    document.querySelectorAll('[data-section]').forEach(button => { button.disabled = busy; });
    $('social-input').disabled = $('social-channel').disabled = $('social-language').disabled = $('social-draft').disabled = busy;
  }
  document.querySelectorAll('[data-section]').forEach(button => button.addEventListener('click', () => {
    if (busy) return;
    if (section === 'reply' || section === 'post') {
      drafts[section] = $('social-draft').value; inputs[section] = $('social-input').value;
    }
    section = button.dataset.section;
    document.querySelectorAll('[data-section]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    $('social-inbox').hidden = section !== 'reply';
    $('social-compose').hidden = !['reply', 'post'].includes(section);
    $('social-analytics').hidden = section !== 'analytics';
    $('social-settings').hidden = section !== 'settings';
    if (['reply', 'post'].includes(section)) {
      $('social-heading').textContent = section === 'reply' ? 'Подготовить ответ' : 'Подготовить публикацию';
      $('social-instructions').textContent = section === 'reply' ? 'Вставьте сообщение клиента без личных данных. AI использует текущие публичные цены и наличие.' : 'Укажите тему публикации. AI использует текущие публичные цены и наличие.';
      $('social-input-label').textContent = section === 'reply' ? 'Сообщение клиента (без личных данных)' : 'Тема публикации';
      $('social-input').value = inputs[section]; $('social-draft').value = drafts[section];
    }
  }));
  $('social-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!enabled || busy || !['reply', 'post'].includes(section)) return;
    if ($('social-draft').value.trim() && !confirm('Заменить текущий черновик?')) return;
    busy = true;
    const input = { kind: section, channel: $('social-channel').value, language: $('social-language').value, text: $('social-input').value };
    refreshControls(); $('social-status').textContent = 'Генерируем черновик…';
    try {
      const result = await request('/api/admin/social/draft', { method: 'POST', body: JSON.stringify(input) });
      $('social-draft').value = result.text;
      $('social-status').textContent = 'Черновик готов. Проверьте перед использованием.';
    } catch (error) { $('social-status').textContent = error.message; }
    finally { busy = false; refreshControls(); }
  });
  $('social-copy').addEventListener('click', async () => {
    if (!$('social-draft').value.trim()) return;
    try {
      await navigator.clipboard.writeText($('social-draft').value);
      $('social-status').textContent = 'Текст скопирован.';
    } catch { $('social-draft').select(); $('social-status').textContent = 'Выделенный текст можно скопировать вручную.'; }
  });
  (async () => {
    try {
      const result = await request('/api/admin/social/status');
      enabled = result.draftEnabled === true;
      $('social-ai-state').textContent = enabled ? 'AI-генерация доступна.' : 'AI-генерация отключена на сервере.';
      $('social-status').textContent = enabled ? 'AI готов. Отправка отключена.' : 'AI отключён. Ручные черновики доступны.';
      $('social-root').hidden = false; refreshControls();
      if(oauthResult) document.querySelector('[data-section="settings"]').click();
      await Promise.all([loadInbox(),loadOAuth()]);
    } catch (error) {
      $('social-status').textContent = error.message;
      if (error.message !== 'Нет доступа') { $('social-root').hidden = false; refreshControls(); }
    }
  })();
})();
