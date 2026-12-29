import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from pydantic import BaseModel, SecretStr, ValidationError
from starlette.concurrency import run_in_threadpool

from src.core.settings import AuthSettings
from src.db.models import RefreshSession, User
from src.modules.auth.repositories import AuthRepository
from src.modules.auth.schemas import (
    CredentialUpdate,
    InvalidCredentialsError,
    LoginRequest,
    ProfileUpdate,
    RegisterRequest,
    TokenResponse,
    UserAlreadyExistsError,
)


class TokenIdentity(BaseModel):
    sub: UUID
    jti: UUID
    type: str
    session_version: int = 0


class AuthService:
    def __init__(
        self,
        auth_repository: AuthRepository,
        auth_settings: AuthSettings,
        password_hasher: PasswordHasher,
        dummy_password_hash: str,
    ) -> None:
        self._auth_repository = auth_repository
        self._auth_settings = auth_settings
        self._password_hasher = password_hasher
        self._dummy_password_hash = dummy_password_hash

    async def register(self, request: RegisterRequest) -> TokenResponse:
        email = str(request.email).lower()
        if await self._auth_repository.get_by_email(email) is not None:
            raise UserAlreadyExistsError("Email уже зарегистрирован")
        password_hash = await run_in_threadpool(
            self._password_hasher.hash, request.password.get_secret_value()
        )
        user = User(
            id=uuid4(),
            email=email,
            hashed_password=password_hash,
            full_name=request.full_name.strip(),
            birth_date=request.birth_date,
            welcome_started_at=datetime.now(UTC) if request.welcome else None,
            goal=request.goal,
            income_range=request.income_range,
            preferences_saved=bool({"goal", "income_range"} & request.model_fields_set),
        )
        await self._auth_repository.add_user(user)
        return await self._issue_tokens(user, None)

    async def demo_login(self, now: datetime) -> TokenResponse:
        account_id = uuid4()
        user = User(
            id=account_id,
            email=f"demo-{account_id.hex}@example.com",
            hashed_password=await run_in_threadpool(
                self._password_hasher.hash, secrets.token_urlsafe(32)
            ),
            full_name="Демо ФинСмарт",
        )
        await self._auth_repository.add_user(user)
        self._auth_repository.stage_demo_data(account_id, now)
        return await self._issue_tokens(user, None)

    async def login(self, request: LoginRequest) -> TokenResponse:
        user = await self._auth_repository.get_by_email(str(request.email).lower())
        try:
            await run_in_threadpool(
                self._password_hasher.verify,
                user.hashed_password if user is not None else self._dummy_password_hash,
                request.password.get_secret_value(),
            )
        except (VerificationError, InvalidHashError) as err:
            raise InvalidCredentialsError("Неверный email или пароль") from err
        if user is None:
            raise InvalidCredentialsError("Неверный email или пароль")
        if user.blocked_at is not None:
            raise InvalidCredentialsError("Учетная запись заблокирована")
        return await self._issue_tokens(user, None)

    def decode_token(self, token: str, token_type: str) -> TokenIdentity:
        try:
            payload = jwt.decode(
                token,
                self._auth_settings.jwt_secret.get_secret_value(),
                algorithms=["HS256"],
                audience="finsmart-api",
                issuer="finsmart",
                options={"require": ["exp", "iat", "sub", "jti", "type", "iss", "aud"]},
            )
            identity = TokenIdentity.model_validate(payload)
            if identity.type != token_type:
                raise InvalidCredentialsError("Неверный тип токена")
            return identity
        except (jwt.InvalidTokenError, ValidationError) as err:
            raise InvalidCredentialsError("Недействительный токен") from err

    async def current_user(self, token: str) -> User:
        identity = self.decode_token(token, "access")
        if (user := await self._auth_repository.get_user(identity.sub)) is None:
            raise InvalidCredentialsError("Пользователь не найден")
        if user.blocked_at is not None or identity.session_version != user.session_version:
            raise InvalidCredentialsError("Сессия больше не действует")
        return user

    async def refresh(self, token: str) -> TokenResponse:
        identity = self.decode_token(token, "refresh")
        session = await self._auth_repository.get_refresh_session(identity.jti)
        if (
            session is None
            or session.user_id != identity.sub
            or not hmac.compare_digest(
                session.token_hash,
                hashlib.sha256(token.encode()).hexdigest(),
            )
            or session.expires_at <= datetime.now(UTC)
        ):
            raise InvalidCredentialsError("Сессия истекла или токен уже использован")
        if (user := await self._auth_repository.get_user(identity.sub)) is None:
            raise InvalidCredentialsError("Пользователь не найден")
        if user.blocked_at is not None or identity.session_version != user.session_version:
            raise InvalidCredentialsError("Сессия больше не действует")
        return await self._issue_tokens(user, session)

    async def _issue_tokens(self, user: User, old_session: RefreshSession | None) -> TokenResponse:
        now = datetime.now(UTC)
        expires_at = now + timedelta(days=self._auth_settings.refresh_token_days)
        session_id = uuid4()
        common = {
            "sub": str(user.id),
            "iat": now,
            "iss": "finsmart",
            "aud": "finsmart-api",
            "session_version": user.session_version,
        }
        secret = self._auth_settings.jwt_secret.get_secret_value()
        access = jwt.encode(
            {
                **common,
                "jti": str(uuid4()),
                "type": "access",
                "exp": now + timedelta(minutes=self._auth_settings.access_token_minutes),
            },
            secret,
            algorithm="HS256",
        )
        refresh = jwt.encode(
            {
                **common,
                "jti": str(session_id),
                "type": "refresh",
                "exp": expires_at,
            },
            secret,
            algorithm="HS256",
        )
        await self._auth_repository.save_session(
            RefreshSession(
                id=session_id,
                user_id=user.id,
                token_hash=hashlib.sha256(refresh.encode()).hexdigest(),
                expires_at=expires_at,
            ),
            old_session,
        )
        return TokenResponse(
            user_id=user.id, email=user.email, access_token=access, refresh_token=refresh
        )

    async def _verify_account_change(self, user: User, password: SecretStr) -> User:
        version = user.session_version
        locked = await self._auth_repository.lock_user(user.id)
        if locked is None or locked.blocked_at is not None or locked.session_version != version:
            raise InvalidCredentialsError("Войдите в аккаунт заново")
        try:
            await run_in_threadpool(
                self._password_hasher.verify, locked.hashed_password, password.get_secret_value()
            )
        except (VerificationError, InvalidHashError) as err:
            raise InvalidCredentialsError("Текущий пароль указан неверно") from err
        return locked

    async def update_credentials(self, user: User, request: CredentialUpdate) -> None:
        user = await self._verify_account_change(user, request.current_password)
        email = str(request.email).lower() if request.email is not None else user.email
        if email == user.email and request.password is None:
            raise ValueError("Укажите новый email или пароль")
        user.email = email
        if request.password is not None:
            user.hashed_password = await run_in_threadpool(
                self._password_hasher.hash, request.password.get_secret_value()
            )
        user.session_version += 1
        await self._auth_repository.update_credentials(user)

    async def delete_account(self, user: User, password: SecretStr) -> None:
        user = await self._verify_account_change(user, password)
        if user.role != "user":
            raise PermissionError("Сначала снимите служебную роль с аккаунта")
        await self._auth_repository.delete_user(user)

    async def update_notifications(self, user: User, enabled: bool) -> User:
        user.notifications_enabled = enabled
        await self._auth_repository.save_user(user)
        return user

    async def update_currency(self, user: User, currency: str) -> User:
        user.display_currency = currency
        await self._auth_repository.save_user(user)
        return user

    async def update_profile(self, user: User, request: ProfileUpdate) -> User:
        user.full_name = request.full_name
        if "avatar" in request.model_fields_set:
            user.avatar = request.avatar
        if "goal" in request.model_fields_set:
            user.goal = request.goal
        if "income_range" in request.model_fields_set:
            user.income_range = request.income_range
        if {"goal", "income_range"} & request.model_fields_set:
            user.preferences_saved = True
        await self._auth_repository.save_user(user)
        return user
