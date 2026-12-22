from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from src.db.models import BudgetGroup


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    budget_group: BudgetGroup


class PersonalCategoryInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: Annotated[str, Field(min_length=1, max_length=100)]
    budget_group: BudgetGroup


class CategoryVisibility(BaseModel):
    model_config = ConfigDict(extra="forbid")

    hidden: bool


class PersonalCategoryResponse(CategoryResponse):
    personal: bool
    hidden: bool
