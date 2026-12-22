import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { signIn, TEST_PASSWORD } from './helpers';

test('калькулятор берёт расходы и остаток из копилки через API', async ({ page, request }, info) => {
  const email = 'calculator-' + randomUUID() + '@example.com';
  const registration = await request.post('/api/v1/auth/register', {
    data: { email, password: TEST_PASSWORD, full_name: 'Проверка калькулятора' },
  });
  expect(registration.status()).toBe(201);
  const { access_token: accessToken } = await registration.json();
  const headers = { Authorization: 'Bearer ' + accessToken };

  for (const [categoryId, amount, day] of [
    [1, 6000, '2025-09-12'], [5, 10000, '2025-09-15'], [1, 4000, '2025-10-05'], [5, 3000, '2025-10-20'],
  ] as const) {
    const transaction = await request.post('/api/v1/transactions', { headers, data: {
      amount, operation_type: 'DEBIT', category_id: categoryId,
      merchant_name: 'Проверка калькулятора', transaction_date: day + 'T12:00:00Z',
    } });
    expect(transaction.status()).toBe(201);
  }
  const deadline = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
  const createdGoal = await request.post('/api/v1/goals', { headers, data: {
    title: 'Поездка', target_amount: 12500, deadline,
  } });
  expect(createdGoal.status()).toBe(201);
  const { id: goalId } = await createdGoal.json();
  const contribution = await request.post('/api/v1/goals/' + goalId + '/deposit', { headers, data: {
    amount: 7000, source: 'free_money',
  } });
  expect(contribution.ok()).toBe(true);

  await page.clock.setFixedTime(new Date('2025-10-15T12:00:00Z'));
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/more/calculator');
  await page.getByRole('link', { name: 'Войдите', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL('/more/calculator');

  const source = page.getByLabel('Откуда взять расходы');
  const spending = page.getByLabel('Расходы в месяц');
  await source.selectOption('current_month');
  await expect(spending).toHaveValue('4000');
  await source.selectOption('previous_month');
  await expect(spending).toHaveValue('16000');
  await page.getByLabel('Категория расходов').selectOption('5');
  await expect(spending).toHaveValue('10000');
  await expect(page.locator('output')).toContainText(/2\s*000\s*₽ в месяц/);
  await expect(page.locator('output')).toContainText(/8\s*000\s*₽ в месяц/);

  await page.getByLabel('Копилка', { exact: true }).selectOption(goalId);
  await expect(page.getByText(/Осталось накопить\s*5\s*500\s*₽/)).toBeVisible();
  await expect(page.getByText('Примерно 3 месяца')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('link', { name: 'Открыть копилку', exact: true }).click();
  await expect(page).toHaveURL('/goals/' + goalId);
  await expect(page.getByRole('heading', { name: 'Поездка', exact: true })).toBeVisible();
});

test('читатель получает баллы за статью один раз', async ({ page, request }) => {
  const email = 'reading-' + randomUUID() + '@example.com';
  const registration = await request.post('/api/v1/auth/register', {
    data: { email, password: TEST_PASSWORD, full_name: 'Читатель' },
  });
  expect(registration.status()).toBe(201);
  const { access_token: token } = await registration.json();
  const headers = { Authorization: 'Bearer ' + token };
  await signIn(page, email);
  await page.goto('/more/knowledge/art-01');
  await page.getByRole('button', { name: 'Отметить как прочитанное' }).click();
  await expect(page.getByText('Прочитано · +5 баллов финансовой грамотности')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Прочитано · +5 баллов финансовой грамотности')).toBeVisible();

  const repeated = await request.put('/api/v1/articles/art-01/reading', { headers });
  expect(repeated.status()).toBe(200);
  const progress = await request.post('/api/v1/gamification/progress', { headers });
  expect((await progress.json()).reward_points).toBe(5);
});

test('личная категория доступна владельцу, а скрытие стандартной не затрагивает чужой аккаунт', async ({ page, request }) => {
  const accounts = await Promise.all(['owner', 'neighbor'].map(async (name) => {
    const email = name + '-' + randomUUID() + '@example.com';
    const registration = await request.post('/api/v1/auth/register', {
      data: { email, password: TEST_PASSWORD, full_name: 'Тест категорий' },
    });
    expect(registration.status()).toBe(201);
    const { access_token: token } = await registration.json();
    return { email, headers: { Authorization: 'Bearer ' + token } };
  }));
  const [owner, neighbor] = accounts;
  await signIn(page, owner.email);
  await page.goto('/transactions/categories');
  await page.getByLabel('Название категории').fill('Керамика');
  await page.getByRole('button', { name: 'Добавить категорию', exact: true }).click();
  await expect(page.getByText('Керамика', { exact: false })).toBeVisible();
  const shops = page.getByRole('checkbox', { name: 'Показывать категорию «Супермаркеты»' });
  await shops.click();
  await expect(shops).not.toBeChecked();

  const ownReply = await request.get('/api/v1/categories/mine', { headers: owner.headers });
  const neighborReply = await request.get('/api/v1/categories/mine', { headers: neighbor.headers });
  const own = await ownReply.json();
  const other = await neighborReply.json();
  const category = own.find((row: { name: string }) => row.name === 'Керамика');
  expect(category).toMatchObject({ personal: true, hidden: false });
  expect(own.find((row: { id: number }) => row.id === 1).hidden).toBe(true);
  expect(other.find((row: { id: number }) => row.id === 1).hidden).toBe(false);
  expect(other.some((row: { id: number }) => row.id === category.id)).toBe(false);
  const invalid = await request.post('/api/v1/transactions', {
    headers: neighbor.headers,
    data: {
      category_id: category.id, amount: 100, operation_type: 'DEBIT',
      transaction_date: new Date().toISOString(), merchant_name: 'Тест',
    },
  });
  expect(invalid.status()).toBe(422);
});
