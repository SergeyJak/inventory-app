const { test, expect } = require('@playwright/test');

const messages = {
  ru: ['Слишком много попыток входа. Повторите через 2 мин.', 'Неверный email или пароль.', 'Ошибка соединения'],
  lv: ['Pārāk daudz pieteikšanās mēģinājumu. Mēģiniet pēc 2 min.', 'Nepareizs email vai parole.', 'Savienojuma kļūda'],
  en: ['Too many sign-in attempts. Try again in 2 min.', 'Incorrect email or password.', 'Connection error'],
};

for (const [language, [limited, invalid, offline]] of Object.entries(messages)) {
  test(`mail login distinguishes rate limits, credentials and network errors in ${language}`, async ({ page }) => {
    await page.addInitScript(lang => localStorage.setItem('catalogLanguage', lang), language);
    await page.route('**/api/mail/me', route => route.fulfill({ status: 401, json: {} }));
    await page.goto('/mail.html');
    await page.fill('#mail-email', 'client');
    await page.fill('#mail-password', 'wrong');

    async function submit(handler, expected) {
      await page.route('**/api/mail/login', handler, { times: 1 });
      await page.click('#login-btn');
      await expect(page.locator('#login-error')).toBeVisible();
      await expect(page.locator('#login-error')).toHaveText(expected);
      await expect(page.locator('#login-btn')).toBeEnabled();
    }

    await submit(route => route.fulfill({ status: 429, headers: { 'Retry-After': '61' }, json: {} }), limited);
    await submit(route => route.fulfill({ status: 401, json: {} }), invalid);
    await submit(route => route.abort('internetdisconnected'), offline);
  });
}
