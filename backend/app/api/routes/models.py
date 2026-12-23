"""可用模型列表。"""
from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.models.user import User
from app.schemas.conversation import ModelInfo

router = APIRouter()

MODELS = [
    ModelInfo(
        id="deepseek-chat",
        name="DeepSeek Chat",
        description="通用对话模型，响应更快",
    ),
    ModelInfo(
        id="deepseek-reasoner",
        name="DeepSeek Reasoner",
        description="深度思考模型，输出推理过程",
    ),
]


@router.get("", response_model=list[ModelInfo])
async def list_models(_current_user: User = Depends(get_current_user)):
    return MODELS
