# Juthoor menu, ingredients and recipes

Generated from `data/seed/menu.json` and `data/seed/ingredients.json` (the machine-readable source of truth). Menu items and prices come from the restaurant's online menu (juzoor-menu.netlify.app, 7 Dec 2026): 97 items. **Recipes and ingredient costs are our estimates for the demo**; replace them with the kitchen's real numbers when we get them.

Categories `main`, `breakfast` and `sandwich` exist on the restaurant's menu but have no items yet.

## Ingredients (49)

| id | key | الاسم | Name | unit | category | ₪/unit | shelf life (d) | safety | pack |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `pizza_dough` | عجينة بيتزا | Pizza dough ball | pcs | prepared | 2.00 | 2 | 15 | 10 |
| 2 | `bread_dough` | عجينة خبز (مناقيش وفوكاتشا) | Bread dough | kg | prepared | 6.00 | 2 | 3 | 5 |
| 3 | `mozzarella` | موزاريلا | Mozzarella | kg | dairy | 38.00 | 10 | 3 | 2 |
| 4 | `arabic_cheese` | جبنة عربية | Arabic white cheese | kg | dairy | 32.00 | 10 | 2 | 2 |
| 5 | `feta` | جبنة فيتا | Feta | kg | dairy | 35.00 | 14 | 1 | 1 |
| 6 | `parmesan` | بارميزان | Parmesan | kg | dairy | 80.00 | 30 | 0.5 | 1 |
| 7 | `labneh` | لبنة | Labneh | kg | dairy | 22.00 | 10 | 1 | 2 |
| 8 | `cooking_cream` | كريمة طبخ | Cooking cream | l | dairy | 20.00 | 7 | 2 | 1 |
| 9 | `milk` | حليب | Milk | l | dairy | 6.00 | 5 | 6 | 6 |
| 10 | `ice_cream` | بوظة فانيلا | Vanilla ice cream | l | dairy | 28.00 | 60 | 2 | 5 |
| 11 | `eggs` | بيض | Eggs | pcs | protein | 0.80 | 21 | 30 | 30 |
| 12 | `salami` | سلامي | Salami | kg | protein | 50.00 | 20 | 1 | 1 |
| 13 | `tomato_sauce` | صلصة طماطم | Tomato sauce | kg | sauce | 12.00 | 5 | 2 | 5 |
| 14 | `pesto` | صوص بيستو | Pesto sauce | kg | sauce | 60.00 | 7 | 0.5 | 1 |
| 15 | `caesar_dressing` | صوص سيزر | Caesar dressing | kg | sauce | 30.00 | 14 | 0.5 | 1 |
| 16 | `balsamic` | بلسميك | Balsamic glaze | l | sauce | 40.00 | 180 | 0.3 | 1 |
| 17 | `olive_oil` | زيت زيتون | Olive oil | l | sauce | 35.00 | 180 | 1 | 1 |
| 18 | `truffle` | معجون ترافل | Truffle paste | kg | sauce | 400.00 | 30 | 0.05 | 0.1 |
| 19 | `mushrooms` | فطر | Mushrooms | kg | produce | 22.00 | 4 | 1 | 1 |
| 20 | `vegetables` | خضار بيتزا (فليفلة وبصل) | Pizza vegetables | kg | produce | 9.00 | 4 | 2 | 5 |
| 21 | `tomatoes` | بندورة | Tomatoes | kg | produce | 5.00 | 6 | 3 | 5 |
| 22 | `cucumbers` | خيار | Cucumbers | kg | produce | 5.00 | 6 | 2 | 5 |
| 23 | `lettuce` | خس | Lettuce | kg | produce | 14.00 | 4 | 1 | 2 |
| 24 | `arugula` | جرجير | Arugula | kg | produce | 20.00 | 3 | 0.5 | 1 |
| 25 | `green_zaatar` | زعتر أخضر | Fresh green za'atar | kg | produce | 25.00 | 3 | 0.5 | 1 |
| 26 | `mint` | نعنع | Mint | kg | produce | 20.00 | 4 | 0.5 | 1 |
| 27 | `lemons` | ليمون | Lemons | kg | produce | 7.00 | 14 | 2 | 5 |
| 28 | `fresh_fruit` | فواكه طازجة | Fresh fruit mix | kg | produce | 15.00 | 4 | 3 | 5 |
| 29 | `olives` | زيتون | Olives | kg | dry | 25.00 | 60 | 1 | 2 |
| 30 | `linguine` | لينغويني | Linguine | kg | dry | 9.00 | 180 | 2 | 5 |
| 31 | `penne` | بنا | Penne | kg | dry | 9.00 | 180 | 2 | 5 |
| 32 | `ravioli` | رافيولي طازج | Fresh ravioli | kg | prepared | 45.00 | 4 | 1 | 2 |
| 33 | `freekeh` | فريكة | Freekeh | kg | dry | 18.00 | 180 | 1 | 5 |
| 34 | `quinoa` | كينوا | Quinoa | kg | dry | 30.00 | 180 | 0.5 | 1 |
| 35 | `nuts_dried` | مكسرات وفواكه مجففة | Nuts & dried fruit | kg | dry | 70.00 | 90 | 0.5 | 1 |
| 36 | `zaatar_mix` | زعتر ناشف | Za'atar mix | kg | dry | 40.00 | 120 | 1 | 1 |
| 37 | `coffee_beans` | بن إسبريسو | Espresso beans | kg | beverage | 90.00 | 60 | 1 | 1 |
| 38 | `turkish_coffee` | قهوة تركية | Turkish coffee | kg | beverage | 70.00 | 90 | 0.5 | 1 |
| 39 | `instant_coffee` | نسكافيه | Instant coffee | kg | beverage | 70.00 | 365 | 0.3 | 0.5 |
| 40 | `tea` | شاي وأعشاب | Tea & herbs | kg | beverage | 60.00 | 365 | 0.3 | 0.5 |
| 41 | `syrups` | سيروبات نكهات | Flavor syrups | l | beverage | 45.00 | 180 | 1 | 1 |
| 42 | `chocolate` | صوص شوكولاتة | Chocolate sauce | kg | beverage | 35.00 | 90 | 1 | 1 |
| 43 | `pistachio_cream` | كريمة فستق | Pistachio cream | kg | beverage | 120.00 | 60 | 0.3 | 0.5 |
| 44 | `water_small` | ماء صغير | Small water bottle | pcs | beverage | 1.00 | 365 | 24 | 24 |
| 45 | `water_large` | ماء كبير | Large water bottle | pcs | beverage | 4.00 | 365 | 6 | 6 |
| 46 | `soft_drink` | مشروب غازي | Soft drink can | pcs | beverage | 1.80 | 270 | 24 | 24 |
| 47 | `soda` | صودا | Soda can | pcs | beverage | 3.00 | 270 | 12 | 12 |
| 48 | `shisha_tobacco` | معسل | Shisha tobacco | kg | hookah | 120.00 | 365 | 0.5 | 0.5 |
| 49 | `charcoal` | فحم | Charcoal | kg | hookah | 8.00 | 365 | 5 | 10 |

## Menu (92 items)

### Pizza · البيتزا

Weekday demand ≈ 45/day · daypart: `lunch_dinner`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 1 | بيتزا جذور | Juthoor Pizza | 35 | yes | 11.36 | 32% | Pizza dough ball 1pcs, Mozzarella 0.16kg, Tomato sauce 0.1kg, Mushrooms 0.04kg, Pizza vegetables 0.05kg, Olives 0.02kg, Fresh green za'atar 0.01kg |
| 2 | بيتزا مارجاريتا | Margherita Pizza | 30 | yes | 10.39 | 35% | Pizza dough ball 1pcs, Mozzarella 0.18kg, Tomato sauce 0.1kg, Olive oil 0.01l |
| 3 | بيتزا الفريدو مشروم | Alfredo Mushroom Pizza | 40 | yes | 12.26 | 31% | Pizza dough ball 1pcs, Mozzarella 0.15kg, Cooking cream 0.08l, Parmesan 0.015kg, Mushrooms 0.08kg |
| 4 | بيتزا سلامي | Salami Pizza | 35 | yes | 13.28 | 38% | Pizza dough ball 1pcs, Mozzarella 0.16kg, Tomato sauce 0.1kg, Salami 0.08kg |
| 5 | بيتزا خضار | Vegetable Pizza | 33 | yes | 11.36 | 34% | Pizza dough ball 1pcs, Mozzarella 0.15kg, Tomato sauce 0.1kg, Pizza vegetables 0.12kg, Mushrooms 0.04kg, Olives 0.02kg |
| 6 | بيتزا صقليه | Sicilian Pizza | 37 | yes | 10.69 | 29% | Pizza dough ball 1pcs, Mozzarella 0.15kg, Tomato sauce 0.12kg, Olives 0.03kg, Pizza vegetables 0.05kg, Olive oil 0.01l |
| 7 | بيتزا اجبان | Cheese Pizza | 42 | yes | 11.92 | 28% | Pizza dough ball 1pcs, Mozzarella 0.14kg, Arabic white cheese 0.05kg, Feta 0.04kg, Parmesan 0.02kg |
| 8 | بيتزا ترافل | Truffle Pizza | 40 | yes | 14.02 | 35% | Pizza dough ball 1pcs, Mozzarella 0.15kg, Cooking cream 0.05l, Mushrooms 0.06kg, Truffle paste 0.008kg, Parmesan 0.01kg |

### Pasta · الباستا

Weekday demand ≈ 16/day · daypart: `lunch_dinner`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 9 | لينغويني باستا | Linguine Pasta | 35 | – | 5.00 | 14% | Linguine 0.15kg, Tomato sauce 0.12kg, Parmesan 0.015kg, Olive oil 0.01l, Mushrooms 0.03kg |
| 10 | جراتان رافيولي | Ravioli Gratin | 40 | yes | 15.38 | 38% | Fresh ravioli 0.22kg, Cooking cream 0.1l, Mozzarella 0.06kg, Parmesan 0.015kg |
| 11 | بنا بالبيستو | Pesto Penne | 25 | – | 5.15 | 21% | Penne 0.15kg, Pesto sauce 0.05kg, Parmesan 0.01kg |
| 12 | فريكة بالكريمة | Creamy Freekeh | 27 | – | 5.84 | 22% | Freekeh 0.12kg, Cooking cream 0.1l, Mushrooms 0.04kg, Parmesan 0.01kg |

### Manakish · مناقيش

Weekday demand ≈ 30/day · daypart: `morning`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 13 | جبنه عربيه | Arabic Cheese Manakish | 22 | yes | 4.10 | 19% | Bread dough 0.15kg, Arabic white cheese 0.1kg |
| 14 | جبنه عربيه وزعتر اخضر | Arabic Cheese & Green Za'atar Manakish | 24 | yes | 4.53 | 19% | Bread dough 0.15kg, Arabic white cheese 0.09kg, Fresh green za'atar 0.03kg |
| 15 | بيض | Egg Manakish | 19 | yes | 2.67 | 14% | Bread dough 0.15kg, Eggs 2pcs, Olive oil 0.005l |
| 16 | زعتر | Za'atar Manakish | 20 | yes | 3.55 | 18% | Bread dough 0.15kg, Za'atar mix 0.04kg, Olive oil 0.03l |
| 17 | بيض وجبنه | Egg & Cheese Manakish | 21 | yes | 4.42 | 21% | Bread dough 0.15kg, Eggs 2pcs, Arabic white cheese 0.06kg |

### Focaccia · فوكاتشا

Weekday demand ≈ 14/day · daypart: `morning`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 18 | فوكاتشا | Focaccia | 18 | yes | 2.20 | 12% | Bread dough 0.25kg, Olive oil 0.02l |
| 19 | فوكاتشا جذور | Juthoor Focaccia | 21 | yes | 5.50 | 26% | Bread dough 0.25kg, Tomatoes 0.06kg, Feta 0.05kg, Olives 0.03kg, Fresh green za'atar 0.02kg, Olive oil 0.02l |
| 20 | فوكاتشا لبنه | Labneh Focaccia | 24 | yes | 4.98 | 21% | Bread dough 0.25kg, Labneh 0.1kg, Arugula 0.03kg, Tomatoes 0.05kg, Cucumbers 0.05kg, Pizza vegetables 0.02kg |

### Salads · السلطات

Weekday demand ≈ 15/day · daypart: `lunch_dinner`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 21 | سلطة جذور | Juthoor Salad | 24 | – | 5.51 | 23% | Arugula 0.08kg, Tomatoes 0.08kg, Cucumbers 0.08kg, Pizza vegetables 0.04kg, Mint 0.01kg, Feta 0.05kg, Balsamic glaze 0.02l |
| 22 | سلطة سيزر | Caesar Salad | 19 | – | 5.80 | 30% | Lettuce 0.18kg, Parmesan 0.02kg, Caesar dressing 0.05kg, Bread dough 0.03kg |
| 23 | سلطة سويت كينوا | Sweet Quinoa Salad | 29 | – | 6.26 | 22% | Quinoa 0.06kg, Lettuce 0.08kg, Fresh fruit mix 0.06kg, Nuts & dried fruit 0.03kg, Tomatoes 0.04kg, Lemons 0.02kg |

### Calzone · كلزوني

Weekday demand ≈ 15/day · daypart: `lunch_dinner`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 24 | كلزوني اجبان | Cheese Calzone | 29 | yes | 10.32 | 36% | Pizza dough ball 1pcs, Mozzarella 0.1kg, Arabic white cheese 0.06kg, Feta 0.04kg, Parmesan 0.015kg |
| 25 | كلزوني بيتزا | Pizza Calzone | 30 | yes | 10.11 | 34% | Pizza dough ball 1pcs, Mozzarella 0.14kg, Tomato sauce 0.08kg, Pizza vegetables 0.05kg, Olives 0.02kg, Mushrooms 0.04kg |
| 26 | كلزوني جبنه عربيه | Arabic Cheese Calzone | 20 | yes | 6.48 | 32% | Pizza dough ball 1pcs, Arabic white cheese 0.14kg |
| 27 | كلزوني جبنه عربي وزعتر اخضر | Arabic Cheese & Green Za'atar Calzone | 20 | yes | 6.59 | 33% | Pizza dough ball 1pcs, Arabic white cheese 0.12kg, Fresh green za'atar 0.03kg |
| 28 | زعتر جولاني | Golan Za'atar | 21 | yes | 4.92 | 23% | Pizza dough ball 1pcs, Za'atar mix 0.04kg, Olive oil 0.03l, Pizza vegetables 0.03kg |

### Appetizers · المقبلات

Weekday demand ≈ 12/day · daypart: `evening`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 29 | خبز مثوم بالبيستو | Pesto Garlic Bread | 18 | yes | 4.52 | 25% | Bread dough 0.2kg, Pesto sauce 0.03kg, Mozzarella 0.04kg |
| 30 | بيستو رول | Pesto Roll | 25 | yes | 10.14 | 41% | Pizza dough ball 1pcs, Mozzarella 0.12kg, Mushrooms 0.04kg, Olives 0.02kg, Pesto sauce 0.03kg, Balsamic glaze 0.01l |

### Hot drinks · مشروبات ساخنة

Weekday demand ≈ 120/day · daypart: `all_day`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 31 | شاي اسود | Black Tea | 8 | – | 0.24 | 3% | Tea & herbs 0.004kg |
| 32 | شاي اخضر | Green Tea | 8 | – | 0.24 | 3% | Tea & herbs 0.004kg |
| 33 | زهورات | Herbal Tea | 8 | – | 0.30 | 4% | Tea & herbs 0.005kg |
| 34 | شاي لاتيه | Tea Latte | 13 | – | 1.89 | 14% | Tea & herbs 0.004kg, Milk 0.2l, Flavor syrups 0.01l |
| 35 | نسكافيه | Nescafé | 12 | – | 1.50 | 12% | Instant coffee 0.006kg, Milk 0.18l |
| 36 | اسبريسو | Espresso | 10 | – | 1.62 | 16% | Espresso beans 0.018kg |
| 37 | اسبريسو دبل | Double Espresso | 12 | – | 3.24 | 27% | Espresso beans 0.036kg |
| 38 | امريكانو | Americano | 13 | – | 1.62 | 12% | Espresso beans 0.018kg |
| 39 | قهوة تركية | Turkish Coffee | 10 | – | 0.70 | 7% | Turkish coffee 0.01kg |
| 40 | تركية دبل | Double Turkish Coffee | 13 | – | 1.40 | 11% | Turkish coffee 0.02kg |
| 41 | موكا | Mocha | 14 | – | 3.75 | 27% | Espresso beans 0.018kg, Milk 0.18l, Chocolate sauce 0.03kg |
| 42 | كافيه لاتيه | Café Latte | 14 | – | 2.94 | 21% | Espresso beans 0.018kg, Milk 0.22l |
| 43 | فرنش فانيلا | French Vanilla | 13 | – | 3.72 | 29% | Espresso beans 0.018kg, Milk 0.2l, Flavor syrups 0.02l |
| 44 | بندق | Hazelnut Latte | 13 | – | 3.72 | 29% | Espresso beans 0.018kg, Milk 0.2l, Flavor syrups 0.02l |
| 45 | هوت شوكلاته | Hot Chocolate | 14 | – | 3.07 | 22% | Chocolate sauce 0.05kg, Milk 0.22l |
| 46 | كابتشينو | Cappuccino | 14 | – | 2.52 | 18% | Espresso beans 0.018kg, Milk 0.15l |
| 47 | هوت بستاشيو | Hot Pistachio | 14 | – | 6.12 | 44% | Pistachio cream 0.04kg, Milk 0.22l |
| 48 | سبانيش لاتيه | Spanish Latte | 14 | – | 3.72 | 27% | Espresso beans 0.018kg, Milk 0.2l, Flavor syrups 0.02l |
| 49 | كارميل مكياتو | Caramel Macchiato | 14 | – | 3.95 | 28% | Espresso beans 0.018kg, Milk 0.2l, Flavor syrups 0.025l |
| 50 | شوكلت افوچاتو | Chocolate Affogato | 16 | – | 4.56 | 28% | Espresso beans 0.018kg, Vanilla ice cream 0.08l, Chocolate sauce 0.02kg |
| 51 | افوچاتو كلاسيك | Classic Affogato | 15 | – | 3.86 | 26% | Espresso beans 0.018kg, Vanilla ice cream 0.08l |

### Cold drinks · مشروبات باردة

Weekday demand ≈ 45/day · daypart: `afternoon_evening`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 52 | ماء | Water | 3 | – | 1.00 | 33% | Small water bottle 1pcs |
| 53 | ماء كبير | Large Water | 10 | – | 4.00 | 40% | Large water bottle 1pcs |
| 54 | صودا | Soda | 8 | – | 3.00 | 38% | Soda can 1pcs |
| 55 | صودا ايطالية | Italian Soda | 13 | – | 4.35 | 34% | Soda can 1pcs, Flavor syrups 0.03l |
| 56 | مشروبات غازيه | Soft Drinks | 3 | – | 1.80 | 60% | Soft drink can 1pcs |
| 57 | عصائر موسمية | Seasonal Juice | 15 | – | 4.50 | 30% | Fresh fruit mix 0.3kg |
| 58 | بيناكولادا | Piña Colada | 13 | – | 3.75 | 29% | Fresh fruit mix 0.15kg, Milk 0.1l, Flavor syrups 0.02l |
| 59 | ايس تي خوخ | Peach Iced Tea | 13 | – | 1.59 | 12% | Tea & herbs 0.004kg, Flavor syrups 0.03l |

### Iced coffee · قهوة مثلجة

Weekday demand ≈ 35/day · daypart: `afternoon_evening`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 60 | ايس كوفي | Iced Coffee | 15 | – | 3.92 | 26% | Espresso beans 0.018kg, Milk 0.15l, Vanilla ice cream 0.05l |
| 61 | ايس سبانيش لاتيه | Iced Spanish Latte | 15 | – | 3.72 | 25% | Espresso beans 0.018kg, Milk 0.2l, Flavor syrups 0.02l |
| 62 | ايس امريكانو | Iced Americano | 14 | – | 1.62 | 12% | Espresso beans 0.018kg |
| 63 | ايس لاتيه بستاشيو | Iced Pistachio Latte | 15 | – | 6.42 | 43% | Espresso beans 0.018kg, Milk 0.2l, Pistachio cream 0.03kg |
| 64 | ايس كارميل مكياتو | Iced Caramel Macchiato | 15 | – | 3.95 | 26% | Espresso beans 0.018kg, Milk 0.2l, Flavor syrups 0.025l |
| 65 | ايس موكا | Iced Mocha | 15 | – | 3.87 | 26% | Espresso beans 0.018kg, Milk 0.2l, Chocolate sauce 0.03kg |
| 66 | ايس لاتيه | Iced Latte | 14 | – | 2.94 | 21% | Espresso beans 0.018kg, Milk 0.22l |

### Mojito · موهيتو

Weekday demand ≈ 30/day · daypart: `evening`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 67 | موهيتو مسفلورا | Passion Fruit Mojito | 13 | – | 5.50 | 42% | Mint 0.01kg, Lemons 0.05kg, Soda can 1pcs, Flavor syrups 0.03l, Fresh fruit mix 0.04kg |
| 68 | موهيتو ليمون ونعنع | Lemon & Mint Mojito | 13 | – | 4.90 | 38% | Mint 0.01kg, Lemons 0.05kg, Soda can 1pcs, Flavor syrups 0.03l |
| 69 | موهيتو ليتشي | Lychee Mojito | 13 | – | 4.90 | 38% | Mint 0.01kg, Lemons 0.05kg, Soda can 1pcs, Flavor syrups 0.03l |
| 70 | موهيتو بلو كرساو | Blue Curaçao Mojito | 13 | – | 4.90 | 38% | Mint 0.01kg, Lemons 0.05kg, Soda can 1pcs, Flavor syrups 0.03l |
| 71 | موهيتو بطيخ | Watermelon Mojito | 13 | – | 6.10 | 47% | Mint 0.01kg, Lemons 0.05kg, Soda can 1pcs, Flavor syrups 0.03l, Fresh fruit mix 0.08kg |
| 72 | موهيتو شمام | Melon Mojito | 13 | – | 6.10 | 47% | Mint 0.01kg, Lemons 0.05kg, Soda can 1pcs, Flavor syrups 0.03l, Fresh fruit mix 0.08kg |
| 73 | موهيتو اناناس | Pineapple Mojito | 13 | – | 5.80 | 45% | Mint 0.01kg, Lemons 0.05kg, Soda can 1pcs, Flavor syrups 0.03l, Fresh fruit mix 0.06kg |
| 74 | موهيتو مكس بيريز | Mixed Berries Mojito | 13 | – | 5.80 | 45% | Mint 0.01kg, Lemons 0.05kg, Soda can 1pcs, Flavor syrups 0.03l, Fresh fruit mix 0.06kg |

### Milkshake · ميلك شيك

Weekday demand ≈ 14/day · daypart: `afternoon_evening`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 75 | ميلك شيك فانيلا | Vanilla Milkshake | 16 | – | 5.10 | 32% | Vanilla ice cream 0.15l, Milk 0.15l |
| 76 | ميلك شيك شوكلاته | Chocolate Milkshake | 16 | – | 6.15 | 38% | Vanilla ice cream 0.15l, Milk 0.15l, Chocolate sauce 0.03kg |
| 77 | ميلك شيك فراولة | Strawberry Milkshake | 16 | – | 6.30 | 39% | Vanilla ice cream 0.15l, Milk 0.15l, Fresh fruit mix 0.08kg |
| 78 | ميلك شيك جذور سبيشال | Juthoor Special Milkshake | 17 | – | 9.40 | 55% | Vanilla ice cream 0.15l, Milk 0.15l, Pistachio cream 0.03kg, Chocolate sauce 0.02kg |

### Smoothie · سموذي

Weekday demand ≈ 14/day · daypart: `afternoon_evening`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 79 | سموذي فراولة | Strawberry Smoothie | 15 | – | 4.20 | 28% | Fresh fruit mix 0.25kg, Flavor syrups 0.01l |
| 80 | سموذي مانجا | Mango Smoothie | 15 | – | 4.20 | 28% | Fresh fruit mix 0.25kg, Flavor syrups 0.01l |
| 81 | سموذي اناناس | Pineapple Smoothie | 15 | – | 4.20 | 28% | Fresh fruit mix 0.25kg, Flavor syrups 0.01l |
| 82 | سموذي اناناس وجوز هند | Pineapple & Coconut Smoothie | 15 | – | 4.05 | 27% | Fresh fruit mix 0.22kg, Milk 0.05l, Flavor syrups 0.01l |
| 83 | سموذي مسفلورا | Passion Fruit Smoothie | 15 | – | 3.90 | 26% | Fresh fruit mix 0.2kg, Flavor syrups 0.02l |

### Hookah · أراجيل

Weekday demand ≈ 35/day · daypart: `evening`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 84 | أرجيلة تفاحتين | Double Apple Hookah | 30 | – | 3.00 | 10% | Shisha tobacco 0.015kg, Charcoal 0.15kg |
| 85 | أرجيلة ليمون ونعنع | Lemon & Mint Hookah | 25 | – | 3.00 | 12% | Shisha tobacco 0.015kg, Charcoal 0.15kg |
| 86 | أرجيلة برتقال ونعنع | Orange & Mint Hookah | 25 | – | 3.00 | 12% | Shisha tobacco 0.015kg, Charcoal 0.15kg |
| 87 | أرجيلة سهم وقرفة | Cinnamon & Gum Hookah | 25 | – | 3.00 | 12% | Shisha tobacco 0.015kg, Charcoal 0.15kg |
| 88 | أرجيلة بلوبري | Blueberry Hookah | 25 | – | 3.00 | 12% | Shisha tobacco 0.015kg, Charcoal 0.15kg |
| 89 | أرجيلة تمباك | Tumbak Hookah | 25 | – | 3.00 | 12% | Shisha tobacco 0.015kg, Charcoal 0.15kg |
| 90 | أرجيلة بطيخ ونعنع | Watermelon & Mint Hookah | 25 | – | 3.00 | 12% | Shisha tobacco 0.015kg, Charcoal 0.15kg |
| 91 | أرجيلة لوف 66 | Love 66 Hookah | 30 | – | 3.00 | 10% | Shisha tobacco 0.015kg, Charcoal 0.15kg |

### Desserts · حلويات

Weekday demand ≈ 6/day · daypart: `evening`

| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |
|---|---|---|---|---|---|---|---|
| 92 | كلزوني شوكولاته | Chocolate Calzone | 26 | yes | 5.50 | 21% | Pizza dough ball 1pcs, Chocolate sauce 0.08kg, Nuts & dried fruit 0.01kg |
