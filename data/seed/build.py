"""Source of the Juthoor menu, ingredients and (estimated) recipes.

Edit the ING / MENU / CAT_DEMAND tables below, then run from the repo root:
    python3 data/seed/build.py
It regenerates data/seed/ingredients.json, data/seed/menu.json and docs/MENU.md.
Menu items and prices: the restaurant's online menu (juzoor-menu.netlify.app, 7 Dec 2026).
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]

# key, name_ar, name_en, unit, category, unit_cost, shelf_life_days, safety_stock, pack_size, min_stock, lead_time_days
ING = [
    ("pizza_dough", "عجينة بيتزا", "Pizza dough ball", "pcs", "prepared", 2.0, 2, 15, 10, 20, 0),
    ("bread_dough", "عجينة خبز (مناقيش وفوكاتشا)", "Bread dough", "kg", "prepared", 6.0, 2, 3, 5, 4, 0),
    ("mozzarella", "موزاريلا", "Mozzarella", "kg", "dairy", 38.0, 10, 3, 2, 4, 1),
    ("arabic_cheese", "جبنة عربية", "Arabic white cheese", "kg", "dairy", 32.0, 10, 2, 2, 3, 1),
    ("feta", "جبنة فيتا", "Feta", "kg", "dairy", 35.0, 14, 1, 1, 1, 2),
    ("parmesan", "بارميزان", "Parmesan", "kg", "dairy", 80.0, 30, 0.5, 1, 0.5, 3),
    ("labneh", "لبنة", "Labneh", "kg", "dairy", 22.0, 10, 1, 2, 1, 1),
    ("cooking_cream", "كريمة طبخ", "Cooking cream", "l", "dairy", 20.0, 7, 2, 1, 2, 2),
    ("milk", "حليب", "Milk", "l", "dairy", 6.0, 5, 6, 6, 8, 1),
    ("ice_cream", "بوظة فانيلا", "Vanilla ice cream", "l", "dairy", 28.0, 60, 2, 5, 2, 3),
    ("eggs", "بيض", "Eggs", "pcs", "protein", 0.8, 21, 30, 30, 30, 1),
    ("salami", "سلامي", "Salami", "kg", "protein", 50.0, 20, 1, 1, 1, 3),
    ("tomato_sauce", "صلصة طماطم", "Tomato sauce", "kg", "sauce", 12.0, 5, 2, 5, 3, 2),
    ("pesto", "صوص بيستو", "Pesto sauce", "kg", "sauce", 60.0, 7, 0.5, 1, 0.5, 2),
    ("caesar_dressing", "صوص سيزر", "Caesar dressing", "kg", "sauce", 30.0, 14, 0.5, 1, 0.5, 2),
    ("balsamic", "بلسميك", "Balsamic glaze", "l", "sauce", 40.0, 180, 0.3, 1, 0.3, 3),
    ("olive_oil", "زيت زيتون", "Olive oil", "l", "sauce", 35.0, 180, 1, 1, 1, 3),
    ("truffle", "معجون ترافل", "Truffle paste", "kg", "sauce", 400.0, 30, 0.05, 0.1, 0.05, 5),
    ("mushrooms", "فطر", "Mushrooms", "kg", "produce", 22.0, 4, 1, 1, 1, 1),
    ("vegetables", "خضار بيتزا (فليفلة وبصل)", "Pizza vegetables", "kg", "produce", 9.0, 4, 2, 5, 2, 1),
    ("tomatoes", "بندورة", "Tomatoes", "kg", "produce", 5.0, 6, 3, 5, 3, 1),
    ("cucumbers", "خيار", "Cucumbers", "kg", "produce", 5.0, 6, 2, 5, 2, 1),
    ("lettuce", "خس", "Lettuce", "kg", "produce", 14.0, 4, 1, 2, 1, 1),
    ("arugula", "جرجير", "Arugula", "kg", "produce", 20.0, 3, 0.5, 1, 0.5, 1),
    ("green_zaatar", "زعتر أخضر", "Fresh green za'atar", "kg", "produce", 25.0, 3, 0.5, 1, 0.5, 1),
    ("mint", "نعنع", "Mint", "kg", "produce", 20.0, 4, 0.5, 1, 0.5, 1),
    ("lemons", "ليمون", "Lemons", "kg", "produce", 7.0, 14, 2, 5, 2, 1),
    ("fresh_fruit", "فواكه طازجة", "Fresh fruit mix", "kg", "produce", 15.0, 4, 3, 5, 3, 1),
    ("olives", "زيتون", "Olives", "kg", "dry", 25.0, 60, 1, 2, 1, 3),
    ("linguine", "لينغويني", "Linguine", "kg", "dry", 9.0, 180, 2, 5, 2, 3),
    ("penne", "بنا", "Penne", "kg", "dry", 9.0, 180, 2, 5, 2, 3),
    ("ravioli", "رافيولي طازج", "Fresh ravioli", "kg", "prepared", 45.0, 4, 1, 2, 1, 2),
    ("freekeh", "فريكة", "Freekeh", "kg", "dry", 18.0, 180, 1, 5, 1, 3),
    ("quinoa", "كينوا", "Quinoa", "kg", "dry", 30.0, 180, 0.5, 1, 0.5, 3),
    ("nuts_dried", "مكسرات وفواكه مجففة", "Nuts & dried fruit", "kg", "dry", 70.0, 90, 0.5, 1, 0.5, 3),
    ("zaatar_mix", "زعتر ناشف", "Za'atar mix", "kg", "dry", 40.0, 120, 1, 1, 1, 3),
    ("coffee_beans", "بن إسبريسو", "Espresso beans", "kg", "beverage", 90.0, 60, 1, 1, 1, 3),
    ("turkish_coffee", "قهوة تركية", "Turkish coffee", "kg", "beverage", 70.0, 90, 0.5, 1, 0.5, 3),
    ("instant_coffee", "نسكافيه", "Instant coffee", "kg", "beverage", 70.0, 365, 0.3, 0.5, 0.3, 5),
    ("tea", "شاي وأعشاب", "Tea & herbs", "kg", "beverage", 60.0, 365, 0.3, 0.5, 0.3, 5),
    ("syrups", "سيروبات نكهات", "Flavor syrups", "l", "beverage", 45.0, 180, 1, 1, 1, 3),
    ("chocolate", "صوص شوكولاتة", "Chocolate sauce", "kg", "beverage", 35.0, 90, 1, 1, 1, 3),
    ("pistachio_cream", "كريمة فستق", "Pistachio cream", "kg", "beverage", 120.0, 60, 0.3, 0.5, 0.3, 3),
    ("water_small", "ماء صغير", "Small water bottle", "pcs", "beverage", 1.0, 365, 24, 24, 24, 2),
    ("water_large", "ماء كبير", "Large water bottle", "pcs", "beverage", 4.0, 365, 6, 6, 6, 2),
    ("soft_drink", "مشروب غازي", "Soft drink can", "pcs", "beverage", 1.8, 270, 24, 24, 24, 2),
    ("soda", "صودا", "Soda can", "pcs", "beverage", 3.0, 270, 12, 12, 12, 2),
    ("shisha_tobacco", "معسل", "Shisha tobacco", "kg", "hookah", 120.0, 365, 0.5, 0.5, 0.5, 3),
    ("charcoal", "فحم", "Charcoal", "kg", "hookah", 8.0, 365, 5, 10, 5, 3),
]

# category key -> (ar, en, prepped default)
CATS = {
    "pizza": ("البيتزا", "Pizza"), "pasta": ("الباستا", "Pasta"), "manakish": ("مناقيش", "Manakish"),
    "focaccia": ("فوكاتشا", "Focaccia"), "salad": ("السلطات", "Salads"), "calzone": ("كلزوني", "Calzone"),
    "appetizer": ("المقبلات", "Appetizers"), "hot_drink": ("مشروبات ساخنة", "Hot drinks"),
    "cold_drink": ("مشروبات باردة", "Cold drinks"), "iced_coffee": ("قهوة مثلجة", "Iced coffee"),
    "mojito": ("موهيتو", "Mojito"), "milkshake": ("ميلك شيك", "Milkshake"), "smoothie": ("سموذي", "Smoothie"),
    "hookah": ("أراجيل", "Hookah"), "dessert": ("حلويات", "Desserts"),
    "main": ("أطباق رئيسية", "Main dishes"), "breakfast": ("الفطور", "Breakfast"), "sandwich": ("ساندويشات", "Sandwiches"),
}

MOJ = {"mint": 0.01, "lemons": 0.05, "soda": 1, "syrups": 0.03}
HOOKAH = {"shisha_tobacco": 0.015, "charcoal": 0.15}

# name_ar, name_en, category, price, prepped, popularity, recipe
MENU = [
    ("بيتزا جذور", "Juthoor Pizza", "pizza", 35, True, 1.4, {"pizza_dough": 1, "mozzarella": 0.16, "tomato_sauce": 0.10, "mushrooms": 0.04, "vegetables": 0.05, "olives": 0.02, "green_zaatar": 0.01}),
    ("بيتزا مارجاريتا", "Margherita Pizza", "pizza", 30, True, 1.6, {"pizza_dough": 1, "mozzarella": 0.18, "tomato_sauce": 0.10, "olive_oil": 0.01}),
    ("بيتزا الفريدو مشروم", "Alfredo Mushroom Pizza", "pizza", 40, True, 1.0, {"pizza_dough": 1, "mozzarella": 0.15, "cooking_cream": 0.08, "parmesan": 0.015, "mushrooms": 0.08}),
    ("بيتزا سلامي", "Salami Pizza", "pizza", 35, True, 1.1, {"pizza_dough": 1, "mozzarella": 0.16, "tomato_sauce": 0.10, "salami": 0.08}),
    ("بيتزا خضار", "Vegetable Pizza", "pizza", 33, True, 0.9, {"pizza_dough": 1, "mozzarella": 0.15, "tomato_sauce": 0.10, "vegetables": 0.12, "mushrooms": 0.04, "olives": 0.02}),
    ("بيتزا صقليه", "Sicilian Pizza", "pizza", 37, True, 0.7, {"pizza_dough": 1, "mozzarella": 0.15, "tomato_sauce": 0.12, "olives": 0.03, "vegetables": 0.05, "olive_oil": 0.01}),
    ("بيتزا اجبان", "Cheese Pizza", "pizza", 42, True, 1.0, {"pizza_dough": 1, "mozzarella": 0.14, "arabic_cheese": 0.05, "feta": 0.04, "parmesan": 0.02}),
    ("بيتزا ترافل", "Truffle Pizza", "pizza", 40, True, 0.6, {"pizza_dough": 1, "mozzarella": 0.15, "cooking_cream": 0.05, "mushrooms": 0.06, "truffle": 0.008, "parmesan": 0.01}),
    ("لينغويني باستا", "Linguine Pasta", "pasta", 35, False, 1.0, {"linguine": 0.15, "tomato_sauce": 0.12, "parmesan": 0.015, "olive_oil": 0.01, "mushrooms": 0.03}),
    ("جراتان رافيولي", "Ravioli Gratin", "pasta", 40, True, 0.9, {"ravioli": 0.22, "cooking_cream": 0.10, "mozzarella": 0.06, "parmesan": 0.015}),
    ("بنا بالبيستو", "Pesto Penne", "pasta", 25, False, 1.2, {"penne": 0.15, "pesto": 0.05, "parmesan": 0.01}),
    ("فريكة بالكريمة", "Creamy Freekeh", "pasta", 27, False, 0.8, {"freekeh": 0.12, "cooking_cream": 0.10, "mushrooms": 0.04, "parmesan": 0.01}),
    ("جبنه عربيه", "Arabic Cheese Manakish", "manakish", 22, True, 1.4, {"bread_dough": 0.15, "arabic_cheese": 0.10}),
    ("جبنه عربيه وزعتر اخضر", "Arabic Cheese & Green Za'atar Manakish", "manakish", 24, True, 1.0, {"bread_dough": 0.15, "arabic_cheese": 0.09, "green_zaatar": 0.03}),
    ("بيض", "Egg Manakish", "manakish", 19, True, 0.8, {"bread_dough": 0.15, "eggs": 2, "olive_oil": 0.005}),
    ("زعتر", "Za'atar Manakish", "manakish", 20, True, 1.4, {"bread_dough": 0.15, "zaatar_mix": 0.04, "olive_oil": 0.03}),
    ("بيض وجبنه", "Egg & Cheese Manakish", "manakish", 21, True, 0.9, {"bread_dough": 0.15, "eggs": 2, "arabic_cheese": 0.06}),
    ("فوكاتشا", "Focaccia", "focaccia", 18, True, 0.8, {"bread_dough": 0.25, "olive_oil": 0.02}),
    ("فوكاتشا جذور", "Juthoor Focaccia", "focaccia", 21, True, 1.2, {"bread_dough": 0.25, "tomatoes": 0.06, "feta": 0.05, "olives": 0.03, "green_zaatar": 0.02, "olive_oil": 0.02}),
    ("فوكاتشا لبنه", "Labneh Focaccia", "focaccia", 24, True, 1.0, {"bread_dough": 0.25, "labneh": 0.10, "arugula": 0.03, "tomatoes": 0.05, "cucumbers": 0.05, "vegetables": 0.02}),
    ("سلطة جذور", "Juthoor Salad", "salad", 24, False, 1.2, {"arugula": 0.08, "tomatoes": 0.08, "cucumbers": 0.08, "vegetables": 0.04, "mint": 0.01, "feta": 0.05, "balsamic": 0.02}),
    ("سلطة سيزر", "Caesar Salad", "salad", 19, False, 1.0, {"lettuce": 0.18, "parmesan": 0.02, "caesar_dressing": 0.05, "bread_dough": 0.03}),
    ("سلطة سويت كينوا", "Sweet Quinoa Salad", "salad", 29, False, 0.8, {"quinoa": 0.06, "lettuce": 0.08, "fresh_fruit": 0.06, "nuts_dried": 0.03, "tomatoes": 0.04, "lemons": 0.02}),
    ("كلزوني اجبان", "Cheese Calzone", "calzone", 29, True, 1.0, {"pizza_dough": 1, "mozzarella": 0.10, "arabic_cheese": 0.06, "feta": 0.04, "parmesan": 0.015}),
    ("كلزوني بيتزا", "Pizza Calzone", "calzone", 30, True, 1.0, {"pizza_dough": 1, "mozzarella": 0.14, "tomato_sauce": 0.08, "vegetables": 0.05, "olives": 0.02, "mushrooms": 0.04}),
    ("كلزوني جبنه عربيه", "Arabic Cheese Calzone", "calzone", 20, True, 0.9, {"pizza_dough": 1, "arabic_cheese": 0.14}),
    ("كلزوني جبنه عربي وزعتر اخضر", "Arabic Cheese & Green Za'atar Calzone", "calzone", 20, True, 0.8, {"pizza_dough": 1, "arabic_cheese": 0.12, "green_zaatar": 0.03}),
    ("زعتر جولاني", "Golan Za'atar", "calzone", 21, True, 0.7, {"pizza_dough": 1, "zaatar_mix": 0.04, "olive_oil": 0.03, "vegetables": 0.03}),
    ("خبز مثوم بالبيستو", "Pesto Garlic Bread", "appetizer", 18, True, 1.0, {"bread_dough": 0.20, "pesto": 0.03, "mozzarella": 0.04}),
    ("بيستو رول", "Pesto Roll", "appetizer", 25, True, 1.0, {"pizza_dough": 1, "mozzarella": 0.12, "mushrooms": 0.04, "olives": 0.02, "pesto": 0.03, "balsamic": 0.01}),
    ("شاي اسود", "Black Tea", "hot_drink", 8, False, 1.2, {"tea": 0.004}),
    ("شاي اخضر", "Green Tea", "hot_drink", 8, False, 0.6, {"tea": 0.004}),
    ("زهورات", "Herbal Tea", "hot_drink", 8, False, 0.6, {"tea": 0.005}),
    ("شاي لاتيه", "Tea Latte", "hot_drink", 13, False, 0.5, {"tea": 0.004, "milk": 0.20, "syrups": 0.01}),
    ("نسكافيه", "Nescafé", "hot_drink", 12, False, 1.0, {"instant_coffee": 0.006, "milk": 0.18}),
    ("اسبريسو", "Espresso", "hot_drink", 10, False, 1.2, {"coffee_beans": 0.018}),
    ("اسبريسو دبل", "Double Espresso", "hot_drink", 12, False, 0.8, {"coffee_beans": 0.036}),
    ("امريكانو", "Americano", "hot_drink", 13, False, 1.0, {"coffee_beans": 0.018}),
    ("قهوة تركية", "Turkish Coffee", "hot_drink", 10, False, 1.3, {"turkish_coffee": 0.010}),
    ("تركية دبل", "Double Turkish Coffee", "hot_drink", 13, False, 0.7, {"turkish_coffee": 0.020}),
    ("موكا", "Mocha", "hot_drink", 14, False, 0.8, {"coffee_beans": 0.018, "milk": 0.18, "chocolate": 0.03}),
    ("كافيه لاتيه", "Café Latte", "hot_drink", 14, False, 1.5, {"coffee_beans": 0.018, "milk": 0.22}),
    ("فرنش فانيلا", "French Vanilla", "hot_drink", 13, False, 0.7, {"coffee_beans": 0.018, "milk": 0.20, "syrups": 0.02}),
    ("بندق", "Hazelnut Latte", "hot_drink", 13, False, 0.7, {"coffee_beans": 0.018, "milk": 0.20, "syrups": 0.02}),
    ("هوت شوكلاته", "Hot Chocolate", "hot_drink", 14, False, 0.9, {"chocolate": 0.05, "milk": 0.22}),
    ("كابتشينو", "Cappuccino", "hot_drink", 14, False, 1.5, {"coffee_beans": 0.018, "milk": 0.15}),
    ("هوت بستاشيو", "Hot Pistachio", "hot_drink", 14, False, 0.8, {"pistachio_cream": 0.04, "milk": 0.22}),
    ("سبانيش لاتيه", "Spanish Latte", "hot_drink", 14, False, 1.4, {"coffee_beans": 0.018, "milk": 0.20, "syrups": 0.02}),
    ("كارميل مكياتو", "Caramel Macchiato", "hot_drink", 14, False, 1.0, {"coffee_beans": 0.018, "milk": 0.20, "syrups": 0.025}),
    ("شوكلت افوچاتو", "Chocolate Affogato", "hot_drink", 16, False, 0.5, {"coffee_beans": 0.018, "ice_cream": 0.08, "chocolate": 0.02}),
    ("افوچاتو كلاسيك", "Classic Affogato", "hot_drink", 15, False, 0.5, {"coffee_beans": 0.018, "ice_cream": 0.08}),
    ("ماء", "Water", "cold_drink", 3, False, 1.6, {"water_small": 1}),
    ("ماء كبير", "Large Water", "cold_drink", 10, False, 0.6, {"water_large": 1}),
    ("صودا", "Soda", "cold_drink", 8, False, 0.6, {"soda": 1}),
    ("صودا ايطالية", "Italian Soda", "cold_drink", 13, False, 0.6, {"soda": 1, "syrups": 0.03}),
    ("مشروبات غازيه", "Soft Drinks", "cold_drink", 3, False, 1.6, {"soft_drink": 1}),
    ("عصائر موسمية", "Seasonal Juice", "cold_drink", 15, False, 1.0, {"fresh_fruit": 0.30}),
    ("بيناكولادا", "Piña Colada", "cold_drink", 13, False, 0.7, {"fresh_fruit": 0.15, "milk": 0.10, "syrups": 0.02}),
    ("ايس تي خوخ", "Peach Iced Tea", "cold_drink", 13, False, 0.8, {"tea": 0.004, "syrups": 0.03}),
    ("ايس كوفي", "Iced Coffee", "iced_coffee", 15, False, 1.3, {"coffee_beans": 0.018, "milk": 0.15, "ice_cream": 0.05}),
    ("ايس سبانيش لاتيه", "Iced Spanish Latte", "iced_coffee", 15, False, 1.4, {"coffee_beans": 0.018, "milk": 0.20, "syrups": 0.02}),
    ("ايس امريكانو", "Iced Americano", "iced_coffee", 14, False, 0.9, {"coffee_beans": 0.018}),
    ("ايس لاتيه بستاشيو", "Iced Pistachio Latte", "iced_coffee", 15, False, 1.0, {"coffee_beans": 0.018, "milk": 0.20, "pistachio_cream": 0.03}),
    ("ايس كارميل مكياتو", "Iced Caramel Macchiato", "iced_coffee", 15, False, 1.0, {"coffee_beans": 0.018, "milk": 0.20, "syrups": 0.025}),
    ("ايس موكا", "Iced Mocha", "iced_coffee", 15, False, 0.8, {"coffee_beans": 0.018, "milk": 0.20, "chocolate": 0.03}),
    ("ايس لاتيه", "Iced Latte", "iced_coffee", 14, False, 1.1, {"coffee_beans": 0.018, "milk": 0.22}),
    ("موهيتو مسفلورا", "Passion Fruit Mojito", "mojito", 13, False, 1.2, {**MOJ, "fresh_fruit": 0.04}),
    ("موهيتو ليمون ونعنع", "Lemon & Mint Mojito", "mojito", 13, False, 1.5, dict(MOJ)),
    ("موهيتو ليتشي", "Lychee Mojito", "mojito", 13, False, 0.8, dict(MOJ)),
    ("موهيتو بلو كرساو", "Blue Curaçao Mojito", "mojito", 13, False, 0.9, dict(MOJ)),
    ("موهيتو بطيخ", "Watermelon Mojito", "mojito", 13, False, 1.0, {**MOJ, "fresh_fruit": 0.08}),
    ("موهيتو شمام", "Melon Mojito", "mojito", 13, False, 0.6, {**MOJ, "fresh_fruit": 0.08}),
    ("موهيتو اناناس", "Pineapple Mojito", "mojito", 13, False, 0.7, {**MOJ, "fresh_fruit": 0.06}),
    ("موهيتو مكس بيريز", "Mixed Berries Mojito", "mojito", 13, False, 0.9, {**MOJ, "fresh_fruit": 0.06}),
    ("ميلك شيك فانيلا", "Vanilla Milkshake", "milkshake", 16, False, 1.0, {"ice_cream": 0.15, "milk": 0.15}),
    ("ميلك شيك شوكلاته", "Chocolate Milkshake", "milkshake", 16, False, 1.2, {"ice_cream": 0.15, "milk": 0.15, "chocolate": 0.03}),
    ("ميلك شيك فراولة", "Strawberry Milkshake", "milkshake", 16, False, 1.0, {"ice_cream": 0.15, "milk": 0.15, "fresh_fruit": 0.08}),
    ("ميلك شيك جذور سبيشال", "Juthoor Special Milkshake", "milkshake", 17, False, 0.9, {"ice_cream": 0.15, "milk": 0.15, "pistachio_cream": 0.03, "chocolate": 0.02}),
    ("سموذي فراولة", "Strawberry Smoothie", "smoothie", 15, False, 1.2, {"fresh_fruit": 0.25, "syrups": 0.01}),
    ("سموذي مانجا", "Mango Smoothie", "smoothie", 15, False, 1.2, {"fresh_fruit": 0.25, "syrups": 0.01}),
    ("سموذي اناناس", "Pineapple Smoothie", "smoothie", 15, False, 0.8, {"fresh_fruit": 0.25, "syrups": 0.01}),
    ("سموذي اناناس وجوز هند", "Pineapple & Coconut Smoothie", "smoothie", 15, False, 0.8, {"fresh_fruit": 0.22, "milk": 0.05, "syrups": 0.01}),
    ("سموذي مسفلورا", "Passion Fruit Smoothie", "smoothie", 15, False, 0.9, {"fresh_fruit": 0.20, "syrups": 0.02}),
    ("أرجيلة تفاحتين", "Double Apple Hookah", "hookah", 30, False, 1.8, dict(HOOKAH)),
    ("أرجيلة ليمون ونعنع", "Lemon & Mint Hookah", "hookah", 25, False, 1.2, dict(HOOKAH)),
    ("أرجيلة برتقال ونعنع", "Orange & Mint Hookah", "hookah", 25, False, 0.8, dict(HOOKAH)),
    ("أرجيلة سهم وقرفة", "Cinnamon & Gum Hookah", "hookah", 25, False, 0.7, dict(HOOKAH)),
    ("أرجيلة بلوبري", "Blueberry Hookah", "hookah", 25, False, 1.0, dict(HOOKAH)),
    ("أرجيلة تمباك", "Tumbak Hookah", "hookah", 25, False, 0.6, dict(HOOKAH)),
    ("أرجيلة بطيخ ونعنع", "Watermelon & Mint Hookah", "hookah", 25, False, 0.9, dict(HOOKAH)),
    ("أرجيلة لوف 66", "Love 66 Hookah", "hookah", 30, False, 1.4, dict(HOOKAH)),
    ("كلزوني شوكولاته", "Chocolate Calzone", "dessert", 26, True, 1.0, {"pizza_dough": 1, "chocolate": 0.08, "nuts_dried": 0.01}),
]

# weekday base demand per category (units/day), and daypart profile
CAT_DEMAND = {
    "pizza": (45, "lunch_dinner"), "pasta": (16, "lunch_dinner"), "manakish": (30, "morning"),
    "focaccia": (14, "morning"), "salad": (15, "lunch_dinner"), "calzone": (15, "lunch_dinner"),
    "appetizer": (12, "evening"), "hot_drink": (120, "all_day"), "cold_drink": (45, "afternoon_evening"),
    "iced_coffee": (35, "afternoon_evening"), "mojito": (30, "evening"), "milkshake": (14, "afternoon_evening"),
    "smoothie": (14, "afternoon_evening"), "hookah": (35, "evening"), "dessert": (6, "evening"),
}

ids = {k: i + 1 for i, (k, *_) in enumerate(ING)}
ing_by_key = {r[0]: r for r in ING}
ingredients = [
    {"id": ids[k], "key": k, "name": {"ar": ar, "en": en}, "unit": u, "category": c, "unit_cost": cost,
     "shelf_life_days": sl, "safety_stock": ss, "pack_size": pk, "min_stock": ms, "lead_time_days": lt}
    for (k, ar, en, u, c, cost, sl, ss, pk, ms, lt) in ING
]

menu = []
for i, (ar, en, cat, price, prepped, pop, recipe) in enumerate(MENU, start=1):
    for k in recipe:
        assert k in ids, (en, k)
    cost = round(sum(q * ing_by_key[k][5] for k, q in recipe.items()), 2)
    menu.append({
        "id": i, "name": {"ar": ar, "en": en}, "category": cat, "price": float(price),
        "is_prepped": prepped, "popularity": pop,
        "recipe": [{"ingredient_id": ids[k], "ingredient_key": k, "qty": q} for k, q in recipe.items()],
        "food_cost": cost, "food_cost_pct": round(cost / price, 3),
    })

assert len(menu) == 92, len(menu)
out = ROOT / "data" / "seed"
out.mkdir(parents=True, exist_ok=True)
(out / "ingredients.json").write_text(json.dumps(ingredients, ensure_ascii=False, indent=2) + "\n")
(out / "menu.json").write_text(json.dumps({
    "restaurant": {"name": {"ar": "جذور", "en": "Juthoor Café & Pizzeria"}, "currency": "ILS", "timezone": "Asia/Hebron",
                   "source": "https://juzoor-menu.netlify.app (menu as of 2026-12-07)"},
    "categories": [{"key": k, "name": {"ar": a, "en": e}, "weekday_demand": CAT_DEMAND.get(k, (0, None))[0],
                    "daypart": CAT_DEMAND.get(k, (0, None))[1]} for k, (a, e) in CATS.items()],
    "items": menu,
}, ensure_ascii=False, indent=2) + "\n")

# MENU.md
L = ["# Juthoor menu, ingredients and recipes", "",
     "Generated from `data/seed/menu.json` and `data/seed/ingredients.json` (the machine-readable source of truth). "
     "Menu items and prices come from the restaurant's online menu (juzoor-menu.netlify.app, 7 Dec 2026): 97 items. "
     "**Recipes and ingredient costs are our estimates for the demo**; replace them with the kitchen's real numbers when we get them.", "",
     "Categories `main`, `breakfast` and `sandwich` exist on the restaurant's menu but have no items yet.", "",
     "## Ingredients (%d)" % len(ingredients), "",
     "| id | key | الاسم | Name | unit | category | ₪/unit | shelf life (d) | safety | pack |", "|---|---|---|---|---|---|---|---|---|---|"]
for g in ingredients:
    L.append(f"| {g['id']} | `{g['key']}` | {g['name']['ar']} | {g['name']['en']} | {g['unit']} | {g['category']} | {g['unit_cost']:.2f} | {g['shelf_life_days']} | {g['safety_stock']} | {g['pack_size']} |")
L += ["", "## Menu (%d items)" % len(menu), ""]
for cat, (car, cen) in CATS.items():
    items = [m for m in menu if m["category"] == cat]
    if not items:
        continue
    dem, dp = CAT_DEMAND[cat]
    L += [f"### {cen} · {car}", "", f"Weekday demand ≈ {dem}/day · daypart: `{dp}`", "",
          "| id | الصنف | Item | ₪ | prepped | food cost ₪ | cost % | recipe (per item) |", "|---|---|---|---|---|---|---|---|"]
    for m in items:
        rec = ", ".join(f"{ing_by_key[r['ingredient_key']][2]} {r['qty']:g}{ing_by_key[r['ingredient_key']][3]}" for r in m["recipe"])
        L.append(f"| {m['id']} | {m['name']['ar']} | {m['name']['en']} | {m['price']:.0f} | {'yes' if m['is_prepped'] else '–'} | {m['food_cost']:.2f} | {m['food_cost_pct']*100:.0f}% | {rec} |")
    L.append("")
(ROOT / "docs" / "MENU.md").write_text("\n".join(L))
print(len(ingredients), "ingredients;", len(menu), "items")
for c in CATS:
    its = [m for m in menu if m["category"] == c]
    if its:
        print(c, len(its), "avg cost%", round(sum(m["food_cost_pct"] for m in its) / len(its) * 100))
