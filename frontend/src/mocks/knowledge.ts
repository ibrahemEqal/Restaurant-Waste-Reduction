/**
 * Mock knowledge base (FE-6.5): the restaurant's own short procedures (SOPs) the advisor can cite.
 * Demo drafts written for this app, with conservative food-safety values; the restaurant should review them.
 */
import type { KnowledgeDoc, KnowledgeDocSummary } from '@/api/proposed'
import { MockError } from './engine'

const UPDATED = '2026-11-20T10:00:00+02:00'

const DOCS: KnowledgeDoc[] = [
  {
    id: 'mozzarella-storage',
    title: { ar: 'تخزين الموزريلا', en: 'Storing mozzarella' },
    summary: { ar: 'درجة الحرارة، الفتح، وكم يوم بتظل صالحة.', en: 'Temperature, opening and how long it stays good.' },
    tags: ['mozzarella', 'موزريلا', 'dairy', 'storage', 'تخزين', 'جبنة', 'cheese'],
    updated_at: UPDATED,
    body: {
      ar: `**الحرارة**
- خزّنها بالثلاجة بين 0 و4 درجات، بالرف الخلفي مش عند الباب.
- لا تتركها برا الثلاجة أكثر من ساعتين خلال الشغل.

**بعد الفتح**
- اكتب تاريخ الفتح على العلبة.
- استعملها خلال 3 أيام من الفتح، أو حسب الملصق إذا أقصر.
- غطّيها منيح حتى ما تنشف أو تاخد ريحة.

**الطلب**
- اطلب كميات بتخلص قبل الصلاحية، وطبّق FEFO: الأقرب انتهاءً بينستعمل أول.
- إذا التالف من مورد معيّن عالي، سجّله بسبب "تلف" حتى يبيّن بصفحة الموردين.`,
      en: `**Temperature**
- Keep it in the fridge at 0–4 °C, on a back shelf, not in the door.
- Do not leave it out of the fridge for more than 2 hours during service.

**After opening**
- Write the opening date on the tub.
- Use within 3 days of opening, or by the label date if that is sooner.
- Keep it covered so it does not dry out or pick up smells.

**Ordering**
- Order amounts that run out before expiry and use FEFO: first to expire, first out.
- If one supplier's cheese spoils more, log it as "spoilage" so it shows on the suppliers page.`,
    },
  },
  {
    id: 'dough-leftovers',
    title: { ar: 'عجين البيتزا الزايد', en: 'Leftover pizza dough' },
    summary: { ar: 'كيف نقلل العجين الزايد ونستفيد منه.', en: 'How to make less extra dough and use what is left.' },
    tags: ['dough', 'عجين', 'عجينة', 'pizza', 'بيتزا', 'overproduction', 'تحضير', 'prep'],
    updated_at: UPDATED,
    body: {
      ar: `**قبل التحضير**
- حضّر حسب رقم "التحضير المقترح" بصفحة التنبؤ، مش حسب أكثر يوم مشغول.
- آخر الأسبوع (الخميس–السبت) بيحتاج أكثر؛ أول الأسبوع أقل.

**آخر الليل**
- العجين اللي ما انخبز: غطّيه وحطّه بالثلاجة (0–4 درجات) واستعمله أول شي تاني يوم.
- العجين اللي صار عمره أكثر من يوم بالثلاجة: استعمله لخبز الفوكاتشيا أو اعرضه للتبرع إذا صالح.
- سجّل الباقي بالتطبيق بسبب "إنتاج زايد".`,
      en: `**Before prep**
- Prep to the "suggested prep" number on the forecast page, not to the busiest day.
- The weekend (Thu–Sat) needs more; early week needs less.

**End of night**
- Unbaked dough: cover it, chill it (0–4 °C) and use it first the next day.
- Dough older than a day in the fridge: use it for focaccia, or offer it for donation if still safe.
- Log what is left in the app with the reason "overproduction".`,
    },
  },
  {
    id: 'fefo',
    title: { ar: 'قاعدة FEFO بالمخزن', en: 'FEFO in the storeroom' },
    summary: { ar: 'الأقرب انتهاءً بينطلع أول.', en: 'First to expire, first out.' },
    tags: ['fefo', 'مخزن', 'storage', 'تخزين', 'expiry', 'صلاحية', 'تنتهي', 'expire'],
    updated_at: UPDATED,
    body: {
      ar: `- كل دفعة بتوصل لازم يكون عليها تاريخ الاستلام وتاريخ الانتهاء.
- رتّب الرف: الأقرب انتهاءً قدّام، الجديد ورا.
- قبل ما تفتح دفعة جديدة، تأكد ما في دفعة أقدم مفتوحة.
- كل صبح شوف صفحة "قربت تنتهي" وخطط الاستعمال حسبها.
- المواد اللي انتهت ما بتنستعمل؛ سجّلها بسبب "انتهاء صلاحية".`,
      en: `- Every delivered batch gets its received date and expiry date.
- Arrange shelves: soonest expiry in front, newest at the back.
- Before opening a new batch, check no older batch is already open.
- Every morning check the "expiring soon" page and plan usage around it.
- Expired items are never used; log them with the reason "expiration".`,
    },
  },
  {
    id: 'receiving',
    title: { ar: 'استلام البضاعة', en: 'Receiving deliveries' },
    summary: { ar: 'شو نفحص قبل ما نوقّع على الاستلام.', en: 'What to check before signing for a delivery.' },
    tags: ['receiving', 'استلام', 'delivery', 'توريد', 'supplier', 'مورد', 'موردين'],
    updated_at: UPDATED,
    body: {
      ar: `- قيس حرارة المبرّد: المواد الباردة لازم تكون 4 درجات أو أقل.
- افحص التغليف: لا شي مفتوح أو منفوخ أو مبلول.
- افحص الصلاحية: ارفض اللي صلاحيته أقصر من المتفق عليه.
- وازن أو عدّ وقارن مع الفاتورة.
- سجّل الاستلام بصفحة الإدخال، والكمية المرفوضة كمان، حتى تظهر نسبة الرفض لكل مورد.
- دخّل البارد للثلاجة خلال 15 دقيقة.`,
      en: `- Check the cold items' temperature: 4 °C or below.
- Check packaging: nothing open, swollen or wet.
- Check dates: reject anything with a shorter shelf life than agreed.
- Weigh or count and compare with the invoice.
- Record the delivery on the data-entry page, including any rejected quantity, so each supplier's rejection rate shows.
- Put chilled items away within 15 minutes.`,
    },
  },
  {
    id: 'fresh-ravioli',
    title: { ar: 'الرافيولي الطازجة', en: 'Fresh ravioli' },
    summary: { ar: 'عمرها قصير: كيف نطلب ونستعمل.', en: 'Short shelf life: how to order and use it.' },
    tags: ['ravioli', 'رافيولي', 'pasta', 'معكرونة', 'expiry', 'صلاحية'],
    updated_at: UPDATED,
    body: {
      ar: `- خزّنها بالثلاجة 0–4 درجات بعلبتها المسكّرة.
- عمرها قصير (بضعة أيام)؛ اطلب كميات صغيرة أكثر من مرة بدل كمية كبيرة.
- إذا في دفعة قربت تنتهي: اعملها طبق اليوم أو اقترحها على الزباين.
- الطبخ: لازم تغلي لحد ما تطفو وتنطبخ كويس.`,
      en: `- Keep it at 0–4 °C in its sealed pack.
- It lasts only a few days; order small amounts more often instead of one big batch.
- When a batch is close to expiry, make it the dish of the day or suggest it to guests.
- Cook in boiling water until it floats and is cooked through.`,
    },
  },
  {
    id: 'salad-greens',
    title: { ar: 'الخس والجرجير والأعشاب', en: 'Lettuce, arugula and herbs' },
    summary: { ar: 'كيف نحافظ على الورقيات تعيش أطول.', en: 'Keeping leafy greens fresh for longer.' },
    tags: ['lettuce', 'خس', 'arugula', 'جرجير', 'herbs', 'نعنع', 'زعتر', 'produce', 'خضار', 'salad', 'سلطة'],
    updated_at: UPDATED,
    body: {
      ar: `- لا تغسلها إلا قبل الاستعمال بوقت قصير.
- خزّنها بعلبة مع ورق مطبخ ينشف الرطوبة، بالثلاجة 0–4 درجات.
- حضّر كمية الخدمة الوحدة بس، مش اليوم كله.
- الأوراق الذبلانة الصالحة بتنفع للصلصات أو الشوربة.`,
      en: `- Wash only shortly before use.
- Store in a box lined with kitchen paper to absorb moisture, at 0–4 °C.
- Prep one service at a time, not the whole day.
- Wilted but safe leaves can go into sauces or soup.`,
    },
  },
  {
    id: 'rescue-safety',
    title: { ar: 'سلامة الأكل المتبرع فيه', en: 'Food safety for donations' },
    summary: { ar: 'شو بنتبرع فيه وشو لأ.', en: 'What we can and cannot donate.' },
    tags: ['donation', 'تبرع', 'rescue', 'انقاذ', 'charity', 'جمعية', 'safety', 'سلامة'],
    updated_at: UPDATED,
    body: {
      ar: `**بنتبرع فقط إذا:**
- الأكل ظل بالثلاجة (0–4 درجات) أو ظل سخن فوق 60 درجة.
- لسا ضمن الصلاحية.
- مغلّف وعليه ملصق: الاسم، تاريخ التحضير، والمكونات المسببة للحساسية.
- ما انقدّم لزبون أبداً.

**الأكل المطبوخ**
- برّده بسرعة: خلال ساعتين لازم يكون بالثلاجة.
- الجهة المستلمة لازم تسخّنه لحد 75 درجة بالنص.

**ما بنتبرع فيه:** أي شي ظل برا الثلاجة أكثر من ساعتين، أو رجع من طاولة زبون.`,
      en: `**Donate only if:**
- The food stayed chilled (0–4 °C) or hot above 60 °C.
- It is within its date.
- It is packed and labelled: name, prep date and allergens.
- It was never served to a guest.

**Cooked food**
- Cool it fast: it must be in the fridge within 2 hours.
- The receiving partner reheats it to 75 °C in the centre.

**Never donate:** anything left out of the fridge for more than 2 hours, or returned from a guest's table.`,
    },
  },
  {
    id: 'waste-logging',
    title: { ar: 'تسجيل الهدر', en: 'Logging waste' },
    summary: { ar: 'متى وكيف نسجّل، وليش السبب مهم.', en: 'When and how to log, and why the reason matters.' },
    tags: ['waste', 'هدر', 'log', 'تسجيل', 'kitchen', 'مطبخ', 'scale', 'ميزان'],
    updated_at: UPDATED,
    body: {
      ar: `- سجّل وقت ما ترمي، مش آخر اليوم من الذاكرة.
- استعمل الميزان إذا موجود، أو اكتب/احكي الكمية بصفحة المطبخ.
- اختار السبب الصح: إنتاج زايد، انتهاء صلاحية، تلف، غلط تحضير، مرتجع زبون، أو غلط بالكمية.
- السبب بيفرق: هو اللي بيخلي التطبيق يقترح الحل الصح.
- التسجيل مش لوم لحدا؛ الهدف نلاقي الخطوة اللي بتحتاج تعديل.`,
      en: `- Log when you throw something away, not at the end of the day from memory.
- Use the scale if there is one, or type or say the amount on the kitchen page.
- Pick the right reason: overproduction, expiration, spoilage, prep error, customer return or portioning error.
- The reason matters: it is how the app suggests the right fix.
- Logging is not about blame; the goal is to find the step that needs changing.`,
    },
  },
]

const summary = ({ body: _body, ...rest }: KnowledgeDoc): KnowledgeDocSummary => rest

export function knowledgeList(q: string | null): KnowledgeDocSummary[] {
  const needle = q?.trim().toLowerCase()
  const docs = needle ? DOCS.filter((d) => [d.title.ar, d.title.en, d.summary.ar, d.summary.en, ...d.tags].some((s) => s.toLowerCase().includes(needle))) : DOCS
  return docs.map(summary)
}

export function knowledgeDoc(id: string): KnowledgeDoc {
  const doc = DOCS.find((d) => d.id === id)
  if (!doc) throw new MockError(404, { error: { code: 'not_found', message: `Document ${id} not found` } })
  return doc
}

/** The document whose tags best match a (normalized) question, for the advisor. */
export function findDoc(text: string): KnowledgeDoc | null {
  let best: { doc: KnowledgeDoc; score: number } | null = null
  for (const doc of DOCS) {
    const score = doc.tags.filter((tag) => text.includes(tag.toLowerCase().replace(/ة/g, 'ه'))).length
    if (score > 0 && (!best || score > best.score)) best = { doc, score }
  }
  return best?.doc ?? null
}
