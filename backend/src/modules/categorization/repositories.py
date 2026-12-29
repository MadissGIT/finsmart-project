from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import Category, CategoryRule, UserRule


class CategorizationRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_user_category(self, user_id: UUID, merchant_name: str) -> Category | None:
        result = await self._session.scalars(
            select(Category)
            .join(UserRule, UserRule.category_id == Category.id)
            .where(UserRule.user_id == user_id, UserRule.merchant_name == merchant_name),
        )
        return result.one_or_none()

    async def list_rules(self) -> list[tuple[CategoryRule, Category]]:
        result = await self._session.execute(
            select(CategoryRule, Category)
            .join(Category, CategoryRule.category_id == Category.id)
            .order_by(CategoryRule.priority, CategoryRule.id),
        )
        return [(rule, category) for rule, category in result.tuples()]

    async def get_category(self, category_id: int) -> Category | None:
        return await self._session.get(Category, category_id)

    async def list_user_rules(self, user_id: UUID) -> dict[str, Category]:
        result = await self._session.execute(
            select(UserRule.merchant_name, Category)
            .join(Category, UserRule.category_id == Category.id)
            .where(UserRule.user_id == user_id),
        )
        return dict(result.tuples().all())

    async def list_categories(self) -> list[Category]:
        result = await self._session.scalars(
            select(Category).where(Category.owner_id.is_(None)).order_by(Category.id)
        )
        return list(result.all())
