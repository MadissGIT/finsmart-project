from datetime import datetime, timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import (
    Goal,
    GoalContribution,
    OperationType,
    RefreshSession,
    Transaction,
    User,
    UserRule,
)
from src.modules.auth.schemas import UserAlreadyExistsError


class AuthRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_email(self, email: str) -> User | None:
        result = await self._session.scalars(select(User).where(User.email == email))
        return result.one_or_none()

    async def get_user(self, user_id: UUID) -> User | None:
        return await self._session.get(User, user_id)

    async def lock_user(self, user_id: UUID) -> User | None:
        return await self._session.scalar(
            select(User)
            .where(User.id == user_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )

    async def delete_user(self, user: User) -> None:
        # These records can reference categories owned by the account being deleted.
        await self._session.execute(delete(Transaction).where(Transaction.user_id == user.id))
        await self._session.execute(delete(UserRule).where(UserRule.user_id == user.id))
        await self._session.delete(user)
        await self._session.commit()

    async def update_credentials(self, user: User) -> None:
        self._session.add(user)
        try:
            await self._session.commit()
        except IntegrityError as err:
            await self._session.rollback()
            raise UserAlreadyExistsError("Email уже зарегистрирован") from err

    async def add_user(self, user: User) -> None:
        self._session.add(user)
        try:
            await self._session.flush()
        except IntegrityError as err:
            await self._session.rollback()
            raise UserAlreadyExistsError("Email уже зарегистрирован") from err

    def stage_demo_data(self, user_id: UUID, now: datetime) -> None:
        operations = [
            ("Зарплата", 10, 60000, OperationType.CREDIT),
            ("Продукты", 1, 8400, OperationType.DEBIT),
            ("Такси", 2, 2200, OperationType.DEBIT),
            ("Кафе", 5, 3600, OperationType.DEBIT),
        ]
        goal_id = uuid4()
        self._session.add(
            Goal(
                id=goal_id,
                user_id=user_id,
                title="Подушка безопасности",
                icon="shield",
                target_amount=Decimal(30000),
                deadline=now.date() + timedelta(days=120),
            )
        )
        self._session.add(
            GoalContribution(goal_id=goal_id, amount=Decimal(6000), source="free_money")
        )
        self._session.add_all(
            Transaction(
                user_id=user_id,
                category_id=category_id,
                amount=Decimal(amount),
                operation_type=direction,
                transaction_date=now,
                merchant_name=merchant.lower(),
                raw_description=merchant,
                confidence=Decimal(1),
                requires_review=False,
            )
            for merchant, category_id, amount, direction in operations
        )

    async def get_refresh_session(self, session_id: UUID) -> RefreshSession | None:
        result = await self._session.scalars(
            select(RefreshSession)
            .where(
                RefreshSession.id == session_id,
            )
            .with_for_update()
        )
        return result.one_or_none()

    async def save_session(
        self, new_session: RefreshSession, old_session: RefreshSession | None
    ) -> None:
        if old_session is not None:
            await self._session.delete(old_session)
        self._session.add(new_session)
        await self._session.commit()

    async def save_user(self, user: User) -> None:
        self._session.add(user)
        await self._session.commit()
