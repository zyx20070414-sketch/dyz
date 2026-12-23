"""认证业务逻辑：注册、登录。"""
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserOut


async def register(db: AsyncSession, data: RegisterRequest) -> TokenResponse:
    # 检查用户名 / 邮箱唯一性
    existing = await db.execute(
        select(User).where(
            (User.username == data.username) | (User.email == data.email)
        )
    )
    if existing.scalars().first() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="用户名或邮箱已被占用",
        )

    user = User(
        username=data.username,
        email=data.email,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    return TokenResponse(
        token=create_access_token(user.id),
        user=UserOut.model_validate(user),
    )


async def login(db: AsyncSession, data: LoginRequest) -> TokenResponse:
    user = (
        await db.execute(select(User).where(User.username == data.username))
    ).scalars().first()

    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
        )

    return TokenResponse(
        token=create_access_token(user.id),
        user=UserOut.model_validate(user),
    )
