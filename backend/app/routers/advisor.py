from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import schemas as s
from app.ai import advisor, waste_parser
from app.db import get_db
from app.models import Conversation, Message
from app.services.catalog import require

router = APIRouter(prefix="/api/v1")
DB = Annotated[Session, Depends(get_db, scope="function")]


@router.post("/advisor/chat", response_model=s.AdvisorOut)
def chat(data: s.AdvisorInput, db: DB):
    return advisor.chat(db, data)


@router.get("/advisor/suggestions", response_model=s.SuggestionsOut)
def suggestions(lang: Literal["ar", "en"] = "ar"):
    return {"questions": advisor.QUESTIONS[lang]}


@router.get("/advisor/conversations/{identity}", response_model=s.ConversationOut)
def conversation(identity: int, db: DB):
    require(db, Conversation, identity)
    rows = db.scalars(
        select(Message).where(Message.conversation_id == identity).order_by(Message.id)
    )
    return {
        "id": identity,
        "messages": [
            {key: getattr(row, key) for key in ("role", "content", "sources", "data", "created_at")}
            for row in rows
        ],
    }


@router.post("/waste/parse", response_model=s.WasteParseOut)
def parse(data: s.WasteParseInput, db: DB):
    return waste_parser.parse(db, data.text, data.lang)
