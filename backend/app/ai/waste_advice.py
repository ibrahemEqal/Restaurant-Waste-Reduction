"""Turn the most costly recorded waste reason into a kitchen action."""

from app.ai import llm

ACTIONS = {
    "overproduction": {
        "ar": "حضّر دفعة أصغر بالبداية وزيد الكمية حسب الطلب. قارن الهدر لكل وردية.",
        "en": "Prep a smaller first batch and replenish to demand. Compare waste by shift.",
    },
    "expiration": {
        "ar": "رتّب الدفعات حسب أقرب تاريخ صلاحية وراجع القريب من الانتهاء قبل طلب كمية جديدة.",
        "en": "Use the earliest-expiring batches first and check expiry dates before reordering.",
    },
    "spoilage": {
        "ar": "راجع ظروف التخزين وسجّل وقت ومكان ظهور التلف عشان تقدر تحدد السبب.",
        "en": "Review storage conditions and record where and when spoilage appears.",
    },
    "prep_error": {
        "ar": "راجع خطوات التحضير مع مسؤول الوردية واعتمد بطاقة وصفة، وسجّل الأخطاء المتكررة.",
        "en": "Review prep steps with the shift lead, use a recipe card and log recurring errors.",
    },
    "customer_return": {
        "ar": "سجّل سبب كل إرجاع مع اسم الطبق، وراجع السبب الأكثر تكراراً مع المطبخ.",
        "en": "Record each return with the dish and reason, then review the most common reason.",
    },
    "portioning_error": {
        "ar": "حدّد وزن الحصة لكل طبق وتحقق منه بعينة خلال الوردية.",
        "en": "Set the serving weight for each dish and check a sample during the shift.",
    },
}
TRACK = {
    "ar": "ابدأ بوزن الهدر لكل وردية وسجّل المكوّن والسبب وتكلفة الكمية المهدورة.",
    "en": "Start weighing waste by shift and record the ingredient, reason and cost.",
}


def polish_action(row, action, lang):
    language = "Arabic" if lang == "ar" else "English"
    messages = [
        {
            "role": "system",
            "content": (
                f"Write one short restaurant prep suggestion in {language}. "
                "Rephrase the proposed action. Use no numbers, claims about results, or markup."
            ),
        },
        {
            "role": "user",
            "content": f"Waste category: {row['label'][lang]}. Proposed action: {action}",
        },
    ]
    try:
        reply = llm.complete(messages, timeout=22, max_tokens=128)
    except llm.DomainError:
        return action
    text = reply.get("content", "").strip()
    if (
        reply.get("finish_reason") == "length"
        or not 0 < len(text) <= 360
        or any(ch.isdigit() or ch in "<>" for ch in text)
        or (lang == "ar" and not any("\u0600" <= ch <= "\u06ff" for ch in text))
    ):
        return action
    return text


def recommendation(result, lang, *, polish=True):
    period = result["period"]
    ingredient = result.get("ingredient", {}).get(lang)
    if lang == "ar":
        when = f"من {period['from']} إلى {period['to']}"
        synthetic = "الأرقام تتضمن بيانات تجريبية."
        scope = f"لهدر {ingredient} " if ingredient else ""
    else:
        when = f"from {period['from']} to {period['to']}"
        synthetic = "These figures include synthetic data."
        scope = f"for {ingredient} waste " if ingredient else ""
    row = next(iter(result["rows"]), None)
    if row and row["cost"] > 0:
        label, cost = row["label"][lang], row["cost"]
        evidence = (
            f"أعلى تكلفة حسب السبب المسجّل {scope}{when} كانت «{label}» ({cost:,.2f} شيكل)."
            if lang == "ar"
            else f"The highest recorded cost by reason {scope}{when} was {label} ({cost:,.2f} ILS)."
        )
        action = ACTIONS.get(row["key"], TRACK)[lang]
        if polish:
            action = polish_action(row, action, lang)
    else:
        evidence = (
            f"سجل الهدر {when} ما فيه تكلفة مسجّلة نقدر نرتّب الأسباب على أساسها."
            if lang == "ar"
            else f"The waste ledger has no recorded cost to rank reasons by {when}."
        )
        action = TRACK[lang]
    if "seed" in result["data_sources"]:
        evidence += f" {synthetic}"
    return f"{evidence}\n\n{action}"
