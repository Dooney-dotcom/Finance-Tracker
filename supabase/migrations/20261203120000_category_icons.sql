-- Each category carries an icon, chosen by its owner from the app's drawn set.
-- Stored as a short lowercase key; an unknown key falls back to the generic icon in the app.
alter table public.categories
  add column icon text check (icon ~ '^[a-z]{1,16}$');

-- Starting icons for categories whose name matches the owner's current lists.
update public.categories c
set icon = v.icon
from (values
  ('Home', 'home'), ('Insurance', 'shield'), ('Subscriptions', 'repeat'), ('Travel', 'plane'),
  ('Taxes / Bills', 'receipt'), ('Transport', 'bus'), ('Shopping', 'bag'), ('Food / Groceries', 'cart'),
  ('Restaurants / Takeaway', 'fork'), ('Sports', 'dumbbell'), ('University', 'cap'), ('Other', 'dots'),
  ('Health', 'heart'), ('Clothing', 'shirt'), ('Leisure', 'cup'), ('Entertainment', 'ticket'),
  ('Work', 'case'), ('Salary', 'note')
) as v(name, icon)
where c.name = v.name;
