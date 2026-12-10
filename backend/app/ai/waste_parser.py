import json
import re
import unicodedata
from decimal import Decimal, InvalidOperation

from sqlalchemy import select

from app.ai import llm
from app.models import Ingredient
from app.schemas import WasteReason, WasteStage
from app.services.catalog import DATA_DIR, money, ref


def normalize(text):
    text = unicodedata.normalize("NFKC", text).lower()
    text = re.sub(r"[\u064b-\u065f\u0640]", "", text)
    return text.translate(str.maketrans("أإآىة٠١٢٣٤٥٦٧٨٩٫", "ااايه0123456789."))


def ingredient_matches(ingredients, text):
    raw = normalize(text)
    aliases = {
        "mozzarella": ["موزريلا", "موزاريلا"],
        "arabic_cheese": ["جبنه عربي", "جبنه عربيه", "عكاوي"],
    }
    keys = {i["id"]: i["key"] for i in json.loads((DATA_DIR / "ingredients.json").read_text())}
    matches = []
    for i in ingredients:
        terms = [i.name_ar, i.name_en, *aliases.get(keys.get(i.id), [])]
        patterns = []
        for term in terms:
            term = normalize(term)
            prefix = r"(?:و)?(?:ال)?" if re.search(r"[؀-ۿ]", term) else ""
            patterns.append(r"(?<!\w)" + prefix + re.escape(term) + r"(?!\w)")
        if any(re.search(pattern, raw) for pattern in patterns):
            matches.append(i)
    return matches


def parse(db, text, lang):
    ingredients = list(db.scalars(select(Ingredient).order_by(Ingredient.id)))
    raw = normalize(text)
    matches = ingredient_matches(ingredients, text)
    ingredient = matches[0] if len(matches) == 1 else None
    qty = None
    if re.search(r"(?:نص|نصف)\s*كيلو", raw):
        qty = Decimal(".5")
    elif re.search(r"ربع\s*كيلو", raw):
        qty = Decimal(".25")
    elif re.search(r"كيلو\s*و\s*(?:نص|نصف)", raw):
        qty = Decimal("1.5")
    else:
        number = re.search(r"(?<![\w.])(\d+(?:\.\d+)?)(?![\w.])", raw)
        if number:
            qty = Decimal(number.group(1))
        elif re.search(r"(?<!\w)كيلو(?!\w)", raw):
            qty = Decimal(1)
    declared = (
        "kg"
        if re.search(r"كيلو|\bkg\b", raw)
        else (
            "g"
            if re.search(r"غرام|جرام|\bg\b", raw)
            else (
                "l"
                if re.search(r"لتر|lit(?:er|re)|\bl\b", raw)
                else ("pcs" if re.search(r"قطع|حبه|pcs|pieces", raw) else None)
            )
        )
    )
    unit = ingredient.unit if ingredient else None
    if declared == "g" and ingredient and ingredient.unit == "kg" and qty is not None:
        qty /= 1000
        declared = "kg"
    if declared and unit and declared != unit:
        qty, unit = None, None
    if qty is not None and (
        qty <= 0 or qty > Decimal("999999999.999") or qty.as_tuple().exponent < -3
    ):
        qty = None
    reasons = {
        "overproduction": ["زايد", "زياده", "زائد", "overproduction", "surplus"],
        "expiration": ["صلاحي", "expired", "expiration"],
        "spoilage": ["خرب", "تلف", "spoil"],
        "prep_error": ["خطا تحضير", "preparation error"],
        "customer_return": ["مرتجع", "رجعه الزبون", "customer return"],
        "portioning_error": ["حصه", "حصص", "portion"],
    }
    stages = {
        "storage": ["تخزين", "مخزن", "storage"],
        "prep": ["تحضير", "prep"],
        "cooking": ["طبخ", "cooking"],
        "service": ["تقديم", "service"],
    }

    def match(mapping):
        found = [k for k, terms in mapping.items() if any(normalize(t) in raw for t in terms)]
        return found[0] if len(found) == 1 else None

    reason, stage = match(reasons), match(stages)
    parser = "rules"
    # Optional model extraction: validate IDs/enums and quantities, then price on the server.
    if llm.configured():
        schema = {
            "type": "object",
            "properties": {
                "ingredient_id": {"type": ["integer", "null"]},
                "qty": {"type": ["number", "null"]},
                "unit": {"type": ["string", "null"], "enum": ["kg", "l", "pcs", None]},
                "reason": {"type": ["string", "null"], "enum": [*WasteReason.__args__, None]},
                "stage": {"type": ["string", "null"], "enum": [*WasteStage.__args__, None]},
            },
            "required": ["ingredient_id", "qty", "unit", "reason", "stage"],
            "additionalProperties": False,
        }
        try:
            message = llm.complete(
                [
                    {
                        "role": "system",
                        "content": (
                            "Extract a waste draft. Never guess missing information; use null. "
                            "Convert grams to kg only for kg ingredients. Match only this catalog: "
                            + json.dumps([ref(i) for i in ingredients], ensure_ascii=False)
                        ),
                    },
                    {"role": "user", "content": text},
                ],
                json_schema=schema,
            )
            draft = json.loads(message["content"])
            chosen = next((i for i in ingredients if i.id == draft["ingredient_id"]), None)
            value = Decimal(str(draft["qty"])) if draft["qty"] is not None else None
            if value is not None and (
                not value.is_finite()
                or not 0 < value <= Decimal("999999999.999")
                or value.as_tuple().exponent < -3
            ):
                raise ValueError("Invalid quantity")
            if draft["reason"] not in (*WasteReason.__args__, None) or draft["stage"] not in (
                *WasteStage.__args__,
                None,
            ):
                raise ValueError("Invalid fields")
            if draft["ingredient_id"] is not None and chosen is None:
                raise ValueError("Unknown ingredient")
            if draft["unit"] not in ("kg", "l", "pcs", None):
                raise ValueError("Invalid unit")
            if chosen and draft["unit"] not in (chosen.unit, None):
                raise ValueError("Unit mismatch")
            ingredient, qty, unit = chosen, value, draft["unit"]
            reason, stage, parser = draft["reason"], draft["stage"], "llm"
        except (llm.DomainError, ValueError, TypeError, KeyError, StopIteration, InvalidOperation):
            pass
    output = {
        "ingredient": ref(ingredient) if ingredient else None,
        "qty": float(qty) if qty is not None else None,
        "unit": unit,
        "reason": reason,
        "stage": stage,
        "note": text,
        "estimated_cost": money(qty * ingredient.unit_cost)
        if ingredient and qty is not None and unit == ingredient.unit
        else None,
    }
    missing = [k for k in ("ingredient", "qty", "unit", "reason", "stage") if output[k] is None]
    return {
        "draft": output,
        "confidence": 0.85 if not missing else 0.35,
        "missing_fields": missing,
        "parser": parser,
    }
