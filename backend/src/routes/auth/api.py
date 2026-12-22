from datetime import datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Response, status

from src.core.settings import get_project_settings
from src.db.models import User
from src.modules.auth.schemas import (
    AccountPassword,
    CredentialUpdate,
    CurrencyPreference,
    InvalidCredentialsError,
    LoginRequest,
    NotificationPreference,
    ProfileUpdate,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserAlreadyExistsError,
    UserResponse,
)
from src.modules.auth.service import AuthService
from src.routes.auth.dependencies import get_auth_service, get_current_user

router = APIRouter(tags=["Auth"])


@router.post("/auth/register", response_model=TokenResponse, status_code=201)
async def register(
    request: RegisterRequest,
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
) -> TokenResponse:
    try:
        return await auth_service.register(request)
    except UserAlreadyExistsError as err:
        raise HTTPException(status.HTTP_409_CONFLICT, str(err)) from err


@router.post("/auth/login", response_model=TokenResponse)
async def login(
    request: LoginRequest,
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
) -> TokenResponse:
    try:
        return await auth_service.login(request)
    except InvalidCredentialsError as err:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, str(err), headers={"WWW-Authenticate": "Bearer"}
        ) from err


@router.get("/auth/demo")
async def demo_status() -> dict[str, bool]:
    return {"enabled": get_project_settings().demo_login}


@router.post("/auth/demo", response_model=TokenResponse, status_code=201)
async def demo_login(
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
) -> TokenResponse:
    settings = get_project_settings()
    if not settings.demo_login:
        raise HTTPException(404, "Демовход доступен на демонстрационном стенде")
    return await auth_service.demo_login(datetime.now(ZoneInfo(settings.financial_timezone)))


@router.post("/auth/refresh", response_model=TokenResponse)
async def refresh(
    request: RefreshRequest,
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
) -> TokenResponse:
    try:
        return await auth_service.refresh(request.refresh_token)
    except InvalidCredentialsError as err:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, str(err), headers={"WWW-Authenticate": "Bearer"}
        ) from err


@router.get("/users/me", response_model=UserResponse)
async def profile(user: Annotated[User, Depends(get_current_user)]) -> UserResponse:
    return UserResponse.model_validate(user)


@router.patch("/users/me")
async def update_profile(
    payload: ProfileUpdate,
    user: Annotated[User, Depends(get_current_user)],
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
) -> UserResponse:
    return UserResponse.model_validate(await auth_service.update_profile(user, payload))


@router.patch("/users/me/notifications", response_model=UserResponse)
async def update_notifications(
    payload: NotificationPreference,
    user: Annotated[User, Depends(get_current_user)],
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
) -> UserResponse:
    return UserResponse.model_validate(
        await auth_service.update_notifications(user, payload.enabled)
    )


@router.patch("/users/me/credentials", status_code=204)
async def update_credentials(
    payload: CredentialUpdate,
    user: Annotated[User, Depends(get_current_user)],
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
) -> Response:
    try:
        await auth_service.update_credentials(user, payload)
    except UserAlreadyExistsError as err:
        raise HTTPException(409, str(err)) from err
    except ValueError as err:
        raise HTTPException(400, str(err)) from err
    return Response(status_code=204)


@router.delete("/users/me", status_code=204)
async def delete_account(
    payload: AccountPassword,
    user: Annotated[User, Depends(get_current_user)],
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
) -> Response:
    try:
        await auth_service.delete_account(user, payload.current_password)
    except InvalidCredentialsError as err:
        raise HTTPException(400, str(err)) from err
    except PermissionError as err:
        raise HTTPException(403, str(err)) from err
    return Response(status_code=204)


@router.patch("/users/me/currency", response_model=UserResponse)
async def update_currency(
    payload: CurrencyPreference,
    user: Annotated[User, Depends(get_current_user)],
    auth_service: Annotated[AuthService, Depends(get_auth_service)],
) -> UserResponse:
    return UserResponse.model_validate(await auth_service.update_currency(user, payload.currency))
