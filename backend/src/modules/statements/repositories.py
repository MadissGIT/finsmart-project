from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.models import (
    Category,
    GoalContribution,
    OperationType,
    StatementImport,
    Transaction,
    User,
    UserRule,
)
from src.modules.achievements.repositories import AchievementRepository

RUSSIAN_UPPERCASE = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ"


class TransactionRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def import_transactions(
        self, transactions: list[Transaction], *, user_id: UUID, recognized: int
    ) -> list[Transaction]:
        self._session.add(
            StatementImport(user_id=user_id, total=len(transactions), recognized=recognized)
        )
        if not transactions:
            await self._session.commit()
            return []
        records = [
            {
                "user_id": item.user_id,
                "amount": item.amount,
                "operation_type": item.operation_type,
                "transaction_date": item.transaction_date,
                "merchant_name": item.merchant_name,
                "raw_description": item.raw_description,
                "bank_source": item.bank_source,
                "currency": item.currency,
                "bank_category_raw": item.bank_category_raw,
                "mcc_code": item.mcc_code,
                "import_hash": item.import_hash,
                "category_id": item.category_id,
                "confidence": item.confidence,
                "requires_review": item.requires_review,
            }
            for item in transactions
        ]
        result = await self._session.scalars(
            insert(Transaction)
            .values(records)
            .on_conflict_do_nothing(index_elements=[Transaction.user_id, Transaction.import_hash])
            .returning(Transaction),
        )
        imported = list(result.all())
        if imported:
            await AchievementRepository(self._session).award_event(user_id, "first_import")
        await self._session.commit()
        return imported

    async def list_transactions(
        self,
        user_id: UUID,
        limit: int,
        offset: int,
        start: datetime | None,
        end: datetime | None,
        category_id: int | None,
        operation_type: OperationType | None,
        search: str | None,
    ) -> list[tuple[Transaction, Category]]:
        query = (
            select(Transaction, Category)
            .join(Category, Transaction.category_id == Category.id)
            .where(Transaction.user_id == user_id)
            .order_by(Transaction.transaction_date.desc(), Transaction.id)
            .limit(limit)
            .offset(offset)
        )
        if start is not None:
            query = query.where(Transaction.transaction_date >= start)
        if end is not None:
            query = query.where(Transaction.transaction_date < end)
        if category_id is not None:
            query = query.where(Transaction.category_id == category_id)
        if operation_type is not None:
            query = query.where(Transaction.operation_type == operation_type)
        if search:
            query = query.where(
                or_(
                    func.translate(
                        Transaction.merchant_name,
                        RUSSIAN_UPPERCASE,
                        RUSSIAN_UPPERCASE.lower(),
                        type_=Transaction.merchant_name.type,
                    ).icontains(search.lower(), autoescape=True),
                    func.translate(
                        Transaction.raw_description,
                        RUSSIAN_UPPERCASE,
                        RUSSIAN_UPPERCASE.lower(),
                        type_=Transaction.raw_description.type,
                    ).icontains(search.lower(), autoescape=True),
                )
            )
        result = await self._session.execute(query)
        return [(transaction, category) for transaction, category in result.tuples()]

    async def save_transaction(self, transaction: Transaction) -> None:
        if transaction.id is None:
            await self._session.execute(
                update(User)
                .where(
                    User.id == transaction.user_id,
                    User.welcome_started_at.is_not(None),
                    User.first_manual_at.is_(None),
                )
                .values(first_manual_at=func.now())
            )
        self._session.add(transaction)
        await self._session.commit()

    async def delete_transaction(self, transaction: Transaction) -> None:
        await self._session.delete(transaction)
        await self._session.commit()

    async def get_transaction(
        self, *, user_id: UUID, transaction_id: UUID, lock: bool = False
    ) -> Transaction | None:
        query = select(Transaction).where(
            Transaction.user_id == user_id,
            Transaction.id == transaction_id,
        )
        if lock:
            query = query.with_for_update()
        return await self._session.scalar(query)

    async def get_discount_contribution(self, transaction_id: UUID) -> GoalContribution | None:
        return await self._session.scalar(
            select(GoalContribution).where(GoalContribution.transaction_id == transaction_id)
        )

    async def get_category(self, category_id: int, user_id: UUID) -> Category | None:
        return await self._session.scalar(
            select(Category).where(
                Category.id == category_id,
                (Category.owner_id.is_(None) | (Category.owner_id == user_id)),
            )
        )

    async def correct_category(
        self,
        *,
        transaction: Transaction,
        category: Category,
        save_rule: bool,
    ) -> None:
        if save_rule:
            # Upsert the rule first to serialize concurrent corrections of the same merchant.
            await self._session.execute(
                insert(UserRule)
                .values(
                    user_id=transaction.user_id,
                    merchant_name=transaction.merchant_name,
                    category_id=category.id,
                )
                .on_conflict_do_update(
                    index_elements=[UserRule.user_id, UserRule.merchant_name],
                    set_={"category_id": category.id},
                )
            )
            await self._session.execute(
                update(Transaction)
                .where(
                    Transaction.user_id == transaction.user_id,
                    Transaction.merchant_name == transaction.merchant_name,
                )
                .values(category_id=category.id, confidence=1, requires_review=False)
            )
        transaction.category_id = category.id
        transaction.confidence = Decimal("1.00")
        transaction.requires_review = False
        await self._session.commit()
