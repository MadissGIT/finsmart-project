from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import and_, delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.db.database import get_async_session
from src.db.models import Category, HiddenCategory, User
from src.modules.categorization.service import CategorizationService
from src.routes.auth.dependencies import get_current_user
from src.routes.categories.dependencies import get_categorization_service
from src.routes.categories.schemas import (
    CategoryResponse,
    CategoryVisibility,
    PersonalCategoryInput,
    PersonalCategoryResponse,
)

router = APIRouter(prefix="/categories", tags=["Categories"])


@router.get("", response_model=list[CategoryResponse])
async def list_categories(
    response: Response,
    categorization_service: Annotated[CategorizationService, Depends(get_categorization_service)],
) -> list[CategoryResponse]:
    response.headers["Cache-Control"] = "public, max-age=60"
    return [
        CategoryResponse.model_validate(row)
        for row in await categorization_service.list_categories()
    ]


CurrentUser = Annotated[User, Depends(get_current_user)]
Session = Annotated[AsyncSession, Depends(get_async_session)]


@router.get("/mine", response_model=list[PersonalCategoryResponse])
async def list_my_categories(user: CurrentUser, session: Session) -> list[PersonalCategoryResponse]:
    rows = await session.execute(
        select(Category, HiddenCategory.category_id)
        .outerjoin(
            HiddenCategory,
            and_(HiddenCategory.user_id == user.id, HiddenCategory.category_id == Category.id),
        )
        .where(Category.owner_id.is_(None) | (Category.owner_id == user.id))
        .order_by(Category.id)
    )
    return [
        PersonalCategoryResponse(
            id=category.id,
            name=category.name,
            budget_group=category.budget_group,
            personal=category.owner_id is not None,
            hidden=hidden_id is not None,
        )
        for category, hidden_id in rows.tuples()
    ]


@router.post("", response_model=PersonalCategoryResponse, status_code=201)
async def create_category(
    payload: PersonalCategoryInput, user: CurrentUser, session: Session
) -> PersonalCategoryResponse:
    row = Category(owner_id=user.id, name=payload.name, budget_group=payload.budget_group)
    session.add(row)
    try:
        await session.commit()
    except IntegrityError as error:
        await session.rollback()
        raise HTTPException(409, "Личная категория с таким названием уже есть") from error
    return PersonalCategoryResponse(
        id=row.id, name=row.name, budget_group=row.budget_group, personal=True, hidden=False
    )


@router.put("/{category_id}/visibility", status_code=204)
async def set_visibility(
    category_id: int, payload: CategoryVisibility, user: CurrentUser, session: Session
) -> Response:
    category = await session.get(Category, category_id)
    if category is None or category.owner_id not in (None, user.id):
        raise HTTPException(404, "Категория не найдена")
    if payload.hidden:
        await session.execute(
            insert(HiddenCategory)
            .values(user_id=user.id, category_id=category_id)
            .on_conflict_do_nothing(index_elements=["user_id", "category_id"])
        )
    else:
        await session.execute(
            delete(HiddenCategory).where(
                HiddenCategory.user_id == user.id, HiddenCategory.category_id == category_id
            )
        )
    await session.commit()
    return Response(status_code=204)
