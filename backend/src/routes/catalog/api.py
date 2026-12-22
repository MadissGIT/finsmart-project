from datetime import datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.settings import get_project_settings
from src.db.database import get_async_session
from src.db.models import ArticleRead, KnowledgeArticle, User
from src.modules.achievements.repositories import AchievementRepository
from src.modules.catalog.repositories import CatalogRepository
from src.modules.catalog.service import (
    Article,
    CatalogService,
    DiscountResponse,
    RecommendedDiscounts,
)
from src.routes.auth.dependencies import get_current_user

router = APIRouter(tags=["Catalog"])


def get_catalog_service(
    session: Annotated[AsyncSession, Depends(get_async_session)],
) -> CatalogService:
    return CatalogService(CatalogRepository(session), AchievementRepository(session))


Service = Annotated[CatalogService, Depends(get_catalog_service)]


@router.get("/articles")
async def articles(
    service: Service,
    tags: Annotated[list[str] | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Article]:
    return (await service.articles(tags or []))[offset : offset + limit]


@router.get("/articles/{article_id}")
async def article(article_id: str, service: Service) -> Article:
    for item in await service.articles([]):
        if item.id == article_id:
            return item
    raise HTTPException(404, "Статья не найдена")


ARTICLE_READING_POINTS = 5
CurrentUser = Annotated[User, Depends(get_current_user)]
Session = Annotated[AsyncSession, Depends(get_async_session)]


async def published_article(article_id: str, session: AsyncSession) -> None:
    if (
        await session.scalar(
            select(KnowledgeArticle.id).where(
                KnowledgeArticle.id == article_id, KnowledgeArticle.status == "published"
            )
        )
        is None
    ):
        raise HTTPException(404, "Статья не найдена")


@router.get("/articles/{article_id}/reading")
async def article_reading(article_id: str, user: CurrentUser, session: Session) -> dict[str, int]:
    await published_article(article_id, session)
    points = await session.scalar(
        select(ArticleRead.points).where(
            ArticleRead.user_id == user.id, ArticleRead.article_id == article_id
        )
    )
    return {"points": points or 0}


@router.put("/articles/{article_id}/reading")
async def mark_article_read(article_id: str, user: CurrentUser, session: Session) -> dict[str, int]:
    await published_article(article_id, session)
    await session.execute(
        insert(ArticleRead)
        .values(user_id=user.id, article_id=article_id, points=ARTICLE_READING_POINTS)
        .on_conflict_do_nothing(index_elements=["user_id", "article_id"])
    )
    return_value = await article_reading(article_id, user, session)
    await session.commit()
    return return_value


@router.get("/discounts")
async def discounts(
    service: Service,
    category_id: Annotated[int | None, Query(ge=1)] = None,
) -> list[DiscountResponse]:
    today = datetime.now(ZoneInfo(get_project_settings().financial_timezone)).date()
    return await service.discounts(category_id, today)


@router.get("/achievements")
async def achievements(
    user: Annotated[User, Depends(get_current_user)],
    service: Service,
) -> dict:
    return await service.achievements(user.id)


@router.get("/discounts/recommended")
async def recommended_discounts(
    user: Annotated[User, Depends(get_current_user)],
    service: Service,
) -> RecommendedDiscounts:
    timezone = ZoneInfo(get_project_settings().financial_timezone)
    return await service.recommended_discounts(user.id, datetime.now(timezone).date(), timezone)
