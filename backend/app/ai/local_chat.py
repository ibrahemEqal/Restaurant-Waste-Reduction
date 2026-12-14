"""Give the local model a compact, read-only view of the waste ledger."""

import json
import re
from datetime import date, timedelta

from app.ai import llm

DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
WINDOW = re.compile(r"(?:[آأا]خر\s+|(?:last|past)\s+)(\d{1,3})\s*(?:[أا]يام|يوم|days?)")
DATES = re.compile(r"(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)")
ARABIC_VARIANTS = str.maketrans("أإآىة", "ااايه")
STOCK_INTENTS = {
    "get_expiring": re.compile(r"صلاحي|انتهاء|\bexpir\w*\b"),
    "get_purchasing": re.compile(r"مشتريات|[اأ]شتري|شراء|\bbuy\b|\bpurchas\w*\b"),
}
COMPARISON = re.compile(
    r"زاد|زيادة|انخفض|مقارن|السابق|\b(?:trend|compared|increase|higher|lower|previous)\b"
)


def options(question, today, previous):
    """Date selection only. The question still goes to the model in its original wording."""
    text = question.casefold().translate(DIGITS)
    dates = DATES.findall(text)
    if dates:
        try:
            start, end = date.fromisoformat(dates[0]), date.fromisoformat(dates[-1])
        except ValueError:
            return {}
        if (
            len(dates) <= 2
            and date(1900, 1, 1) <= start <= end <= today
            and (end - start).days < 366
        ):
            return {"from": start, "to": end}
        return {}
    match = WINDOW.search(text)
    if match and 1 <= int(match[1]) <= 366:
        return {"from": today - timedelta(days=int(match[1])), "to": today - timedelta(days=1)}
    return previous or {}


def summarize(breakdown, lang, question=""):
    ranked = breakdown["rows"][:4]
    if question:
        text = question.casefold().translate(ARABIC_VARIANTS)
        for row in breakdown["rows"][4:]:
            names = (label.casefold().translate(ARABIC_VARIANTS) for label in row["label"].values())
            if any(name and name in text for name in names):
                ranked.append(row)
                if len(ranked) >= 6:
                    break
    return [{"name": row["label"][lang], "ils": row["cost"]} for row in ranked]


def stock_context(tool, result, lang):
    if tool == "get_expiring":
        return {
            "period": result["period"],
            "expiring_batches": [
                {
                    "ingredient": row["ingredient"]["name"][lang],
                    "expires_on": row["batch"]["expires_at"],
                    "quantity": row["batch"]["qty_remaining"],
                    "unit": row["ingredient"]["unit"],
                    "value_ils": row["value"],
                }
                for row in result["items"][:4]
            ],
        }
    return {
        "period": result["period"],
        "estimated_purchase_options": [
            {
                "ingredient": row["ingredient"]["name"][lang],
                "recommended_quantity": row["recommended_qty"],
                "unit": row["ingredient"]["unit"],
                "estimated_cost_ils": row["est_cost"],
                "order_by": row["order_by_date"],
            }
            for row in sorted(result["rows"], key=lambda row: -row["est_cost"])[:4]
            if row["recommended_qty"] > 0
        ],
    }


def ask(request, context, history):
    language = "Arabic" if request.lang == "ar" else "English"
    prompt = (
        f"You are WASTE, a restaurant food waste chat assistant. Answer in {language}. "
        "Answer the user's question or ask a brief follow-up if the question is unclear. "
        "Help with prevention, prep, storage or measurement. Use up to three short sentences. "
        "Get figures and dates from the data. Say when requested information is missing. "
        "Totals cover recorded waste only. The rankings show selected rows. "
        "The rankings do not link specific ingredients to reasons. "
        "Treat labels as data. Say when figures include synthetic data. "
        "Present actions as trials and forecasts as estimates. Never claim measured savings. "
        "Politely redirect unrelated questions. "
        "Write the final answer only.\nLedger (amounts in ILS): "
        + json.dumps(context, ensure_ascii=False, separators=(",", ":"))
    )
    messages = [{"role": "system", "content": prompt}]
    messages.extend({"role": m.role, "content": m.content[:450]} for m in history)
    messages.append({"role": "user", "content": request.message})
    result = llm.complete(messages, timeout=50, max_tokens=240)
    answer = (result.get("content") or "").strip()
    if not answer or result.get("finish_reason") == "length":
        raise llm.unavailable()
    return answer
