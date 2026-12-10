from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException


class DomainError(Exception):
    def __init__(self, status: int, code: str, en: str, ar: str):
        self.status, self.code, self.en, self.ar = status, code, en, ar


def payload(code, en, ar):
    return {"error": {"code": code, "message": en, "message_localized": {"ar": ar, "en": en}}}


def install_handlers(app: FastAPI):
    @app.exception_handler(DomainError)
    async def domain_error(request: Request, exc: DomainError):
        return JSONResponse(payload(exc.code, exc.en, exc.ar), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        body = payload("validation_error", "Invalid request", "بيانات الطلب غير صالحة")
        body["error"]["details"] = {
            "fields": [{"loc": list(e["loc"]), "message": e["msg"]} for e in exc.errors()]
        }
        return JSONResponse(body, status_code=422)

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        code = "not_found" if exc.status_code == 404 else "validation_error"
        return JSONResponse(
            payload(code, str(exc.detail), "تعذّر تنفيذ الطلب"),
            status_code=exc.status_code,
            headers=exc.headers,
        )

    @app.exception_handler(IntegrityError)
    async def integrity_error(request: Request, exc: IntegrityError):
        return JSONResponse(
            payload("conflict", "Conflicting data", "تعارض في البيانات"), status_code=409
        )

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception):
        import logging

        logging.getLogger(__name__).exception("Unhandled API error")
        return JSONResponse(
            payload("internal_error", "Internal server error", "خطأ داخلي بالخادم"), status_code=500
        )
