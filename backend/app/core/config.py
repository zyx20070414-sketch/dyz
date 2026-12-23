"""应用配置：从环境变量 / .env 读取（pydantic-settings）。"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # 数据库
    DATABASE_URL: str = "mysql+aiomysql://root:password@localhost:3306/deepseek_chat?charset=utf8mb4"

    # DeepSeek
    DEEPSEEK_API_KEY: str = ""
    DEEPSEEK_BASE_URL: str = "https://api.deepseek.com"
    DEEPSEEK_TIMEOUT: float = 60.0  # 流式整体超时（秒）

    # JWT
    JWT_SECRET: str = "change-me-to-a-random-32-byte-secret"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_DAYS: int = 7

    # CORS（逗号分隔字符串，避免 list[str] 从 .env 解析的兼容问题）
    CORS_ORIGINS: str = "http://localhost:5173"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    # 上下文窗口
    CONTEXT_MAX_MESSAGES: int = 20
    CONTEXT_MAX_TOKENS: int = 32000
    MAX_USER_MESSAGE_CHARS: int = 16000  # 约 4000 tokens


settings = Settings()
