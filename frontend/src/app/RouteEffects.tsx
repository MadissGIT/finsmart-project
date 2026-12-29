import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const titles: Record<string, string> = {
  '/': 'Обзор', '/register': 'Регистрация',
  '/register/profile': 'Немного о себе', '/register/success': 'Регистрация успешна',
  '/setup': 'Первичная настройка', '/transactions': 'Операции', '/transactions/categories': 'Мои категории', '/analytics': 'Аналитика',
  '/goals': 'Финансовые цели', '/auth': 'Профиль', '/discounts': 'Скидки', '/more': 'Ещё',
  '/more/profile': 'Профиль', '/more/profile/settings': 'Настройки профиля',
  '/more/profile/achievements': 'Достижения', '/more/profile/achievements/statistics': 'Статистика достижений',
  '/more/profile/challenges': 'Челленджи',
  '/more/calculator': 'Калькулятор экономии', '/more/knowledge': 'База знаний', '/more/faq': 'Вопрос-ответ',
  '/more/support': 'Поддержка', '/more/about': 'О приложении',
};

export function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    let title = titles[pathname];
    if (!title && pathname.startsWith('/more/knowledge/')) title = 'Статья';
    if (!title && pathname.startsWith('/goals/')) title = 'Копилка';
    title ||= 'Страница не найдена';
    document.title = title + ' — ФинСмарт';
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
