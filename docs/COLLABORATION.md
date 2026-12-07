# طريقة الشغل مع بعض

هاد الملف للناس. القواعد اللي Claude بيلتزم فيها موجودة بـ`CLAUDE.md` بالجذر، وكل Claude بيقرأها لحاله.

## 1. الأساسيات
- **كل واحد بمجلده:** يوسف بـ`frontend/` (و`iot/`)، والزميل بـ`backend/`. ممنوع حدا يعدّل بمجلد التاني، حتى لو شاف غلط واضح. بيكتبه بـ`docs/STATUS.md`.
- **العقد هو المرجع:** أي سؤال عن شكل البيانات، الجواب بـ`docs/API_CONTRACT.md`.
- **ملف STATUS.md هو قناة التواصل بين الـClaude تبعنا.** كل Claude بيحدّث القسم تبعه بس.

## 2. تغيير العقد
| نوع التغيير | مين بيقرر | الخطوات |
|---|---|---|
| إضافة (حقل اختياري جديد أو endpoint جديد) | الباك لحاله | تعديل العقد + سطر بالـChangelog + ملاحظة بـSTATUS تحت "Changed" |
| كسر (تغيير اسم أو نوع أو حذف أو حقل يصير إجباري) | الاثنين | اقتراح بـSTATUS تحت "Contract proposals"، رسالة واتساب، استنى موافقة، وبعدها التعديل |
| الفرونت بده شي جديد | الباك بيقرر | طلب بـSTATUS تحت "Requests for BE"، والفرونت بيعمله mock لحد ما يجهز |

## 3. Git باختصار
```bash
git checkout main && git pull --rebase
git checkout -b fe/dashboard-kpis          # أو be/consumption-endpoint
# ... شغل ...
git add -A && git commit -m "feat(fe): dashboard KPI cards"
git pull --rebase origin main
git push -u origin fe/dashboard-kpis
gh pr create --fill
```
- PR بيلمس مجلدك بس: بتعمله merge بنفسك بعد ما الفحوصات تنجح.
- PR بيلمس `docs/` أو ملفات الجذر: لازم موافقة التاني.
- لازم يصير merge لـmain مرتين باليوم على الأقل. الفروع الطويلة ممنوعة.

## 4. أول رسالة لـClaude ببداية كل جلسة

**يوسف (فرونت):**
```
انت Claude تبع مسار الفرونت إند. اقرأ CLAUDE.md وfrontend/CLAUDE.md وdocs/PLAN.md وdocs/API_CONTRACT.md وdocs/STATUS.md.
قلّي وين وصلنا حسب STATUS.md، وكمّل المهمة الجاية بمساري حسب PLAN.md.
لما تخلص كل مجموعة مهام حدّث قسم FE بـSTATUS.md.
```

**الزميل (باك):**
```
انت Claude تبع مسار الباك إند. اقرأ CLAUDE.md وbackend/CLAUDE.md وdocs/PLAN.md وdocs/API_CONTRACT.md وdocs/DATA_MODEL.md وdocs/STATUS.md.
قلّي وين وصلنا حسب STATUS.md، وكمّل المهمة الجاية بمساري حسب PLAN.md.
لما تخلص كل مجموعة مهام حدّث قسم BE بـSTATUS.md.
```

## 5. لما تحتاج مساعدة من التاني
1. اكتبها بـSTATUS.md تحت Questions أو Requests (لحتى Claude تبعه يشوفها).
2. إذا مستعجلة: ابعت واتساب برسالة وحدة فيها: شو المشكلة، وشو جربت، وشو بدك منه.
3. **إذا بدك تشتغل بمجلد التاني لأنه متأخر:** اتفقوا على مهمة محددة بالـID (مثلاً BE-2.5)، واكتبوا بـSTATUS إن المهمة صارت عندك. بعدها بتشتغل على فرع `help/<id>` وبتعمل PR بيراجعه صاحب المجلد.

## 6. الأسرار والمفاتيح
- مفاتيح الـLLM والـDB بتكون بـ`.env` بس، وما بتنرفع على Git.
- بنتبادلها برسالة خاصة، مش بالريبو ولا بـSTATUS.md.
- `.env.example` فيه أسماء المتغيرات بس، بدون قيم.
