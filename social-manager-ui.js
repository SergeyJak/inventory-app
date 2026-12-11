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
    if (!res.ok) throw new Error(res.status === 429 ? 'Лимит запросов. Попробуйте позже.' : 'Запрос не выполнен (' + res.status + ')');
    return res.json();
  }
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
      $('social-status').textContent = enabled ? 'AI готов. Meta не подключена.' : 'AI отключён. Ручные черновики доступны.';
      $('social-root').hidden = false; refreshControls();
    } catch (error) {
      $('social-status').textContent = error.message;
      if (error.message !== 'Нет доступа') { $('social-root').hidden = false; refreshControls(); }
    }
  })();
})();
