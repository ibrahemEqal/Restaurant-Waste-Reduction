# Demo Script — "Where Is Your Money Going?" (≈ 4 minutes)

Run on the **deployed** URLs. Before every rehearsal: Settings → **Demo reset** (`POST /demo/reset`). Language: Arabic. Have the iPhone with the PWA installed and the scale (or the simulate button) ready.

| Scene | Time | Screen | What we do | What we say |
|---|---|---|---|---|
| 1. The problem | 0:00–0:30 | Dashboard | Show sales and the waste cost KPI (+18% this week, red). | "جذور بيبيع منيح، بس هالأسبوع خسر أكثر بـ18% على الهدر، وصاحب المطعم مش عارف وين راحت المصاري." |
| 2. Finding the loss | 0:30–1:15 | Consumption → Mozzarella | Sort by unexplained cost; open mozzarella; show the Thursday bar in "by weekday". Then Insights: the automatic anomaly with its evidence. | "النظام قارن المبيعات بالوصفات وبالجرد: مساء الخميس بنصرف موزاريلا أكثر بـ25% من اللي لازم للبيتزا المباعة. السبب المرجّح حصص أكبر من الوصفة وقت الضغط." |
| 3. Ask the AI | 1:15–2:00 | Advisor | Ask: "ليش خسرنا مصاري أكثر هالأسبوع؟" Point at the source chips (period + query). Follow-up: "شو لازم أحضّر بكرة؟" | "المساعد ما بيخترع أرقام: كل رقم جاي من قاعدة البيانات، ومكتوب مصدره والفترة." |
| 4. The scale | 2:00–2:40 | iPhone → Kitchen → Scale | Put food on the scale (or tap simulate); assign "Pizza dough · overproduction"; show the dashboard updating. Then speak: "رمينا نص كيلو موزاريلا خربانة" → confirm. | "الموظف بيسجل الهدر بثواني: بالميزان، أو بالصوت، أو بكبسة." |
| 5. The decision | 2:40–3:30 | Simulator → Insights | Margherita prep −15% → saving + low risk; try −50% → high stock-out risk. Accept the recommendation. Show the old recommendation that saved ₪310/month (realized vs estimated). | "مش بس بنقول قلّل. بنوريك كم رح توفّر، وشو الخطر، وبعدين بنقيس إذا فعلاً وفّرت." |
| Close | 3:30–4:00 | Dashboard | Estimated vs realized savings KPI. | "WASTE: من تسجيل الهدر لتحسين الربح. اعرف هدرك، تحكّم بتكلفتك، ضاعف ربحك." |

## Backup plans
| If | Then |
|---|---|
| LLM is down | Advisor shows its error; switch to Insights (anomaly text is template-based, no LLM). Parse falls back to rules. |
| Scale/Wi-Fi fails | Use the **Simulate scale** button. |
| Backend is down | Switch FE to mock mode (`VITE_API_MODE=mock` build kept as a second Vercel deployment). |
| Everything fails | Play the recorded backup video. |

## Likely judge questions
- *How do you know it's waste and not theft or bad counting?* We don't claim it: we show expected vs actual vs recorded waste and label the rest "unexplained", with likely causes.
- *Where does the AI get its numbers?* Tool calls to SQL/analytics functions; sources and period are shown; the LLM only phrases.
- *Is the forecast better than guessing?* `/forecast/accuracy` shows model MAPE vs the weekday-average baseline.
- *Business model?* SaaS tiers (Starter / Professional / Enterprise) + IoT add-on; subscription must cost less than the savings it finds.
- *Real data?* The menu and prices are Juthoor's real 92-item menu; the 3 months of sales, stock and waste are synthetic. Real data goes in through CSV import (`POST /import/{kind}`), and the demo data can be cleared without touching it.
