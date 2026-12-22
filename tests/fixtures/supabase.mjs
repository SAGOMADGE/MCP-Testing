// Only loaded by scripts/preview-mock.mjs. No Supabase client or network access.
const picture = (color, label) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" fill="#edf2f7"/><rect x="85" y="65" width="150" height="190" rx="30" fill="${color}"/><path d="M120 65V45h80v20" fill="none" stroke="${color}" stroke-width="14"/><text x="160" y="290" text-anchor="middle" font-family="sans-serif" font-size="20">${label}</text></svg>`)}`;
export const fixture = {
  cart: new Map([[1, 2]]), failNextCartRead: false,
  products: [
    { id: 1, title: "Рюкзак для прогулок", price: 25, category: "Сумки", image: picture("#4169a1", "BACKPACK"), description: "Вместительный рюкзак с мягкими лямками. Изолированные данные для проверки интерфейса." },
    { id: 2, title: "Компактная сумка", price: 10, category: "Сумки", image: picture("#a16841", "SMALL BAG"), description: "Лёгкая сумка для коротких прогулок. Цена, изображение и действие относятся к товару 2." },
    { id: 3, title: "Сумка без фотографии", price: 15, category: "Сумки", image: "data:image/png;base64,broken", description: "Тест обработки недоступного изображения." },
  ],
};

export function createClient() {
  return { from(table) {
    if (!["products", "cart_items"].includes(table)) throw new Error("Unknown fixture table");
    let operation = "select", payload = {}, excludeId, limit = Infinity;
    const filters = {};
    const query = {
      select() { return query; }, order() { return query; },
      eq(key, value) { filters[key] = value; return query; },
      neq(_key, value) { excludeId = value; return query; },
      limit(value) { limit = value; return query; },
      upsert(value) { operation = "upsert"; payload = value; return query; },
      update(value) { operation = "update"; payload = value; return query; },
      delete() { operation = "delete"; return query; },
      maybeSingle() { return resolve(true); }, single() { return resolve(true, true); },
      then(fulfilled, rejected) { return resolve(false).then(fulfilled, rejected); },
    };
    async function resolve(single, required = false) {
      await new Promise(done => setTimeout(done, 300));
      if (table === "products") {
        const rows = fixture.products.filter(p => (filters.id === undefined || p.id === filters.id)
          && (filters.category === undefined || p.category === filters.category) && p.id !== excludeId).slice(0, limit);
        return { data: single ? rows[0] ?? null : rows, error: null };
      }
      if ((operation === "upsert" ? payload.cart_id : filters.cart_id) !== "isolated-preview-cart") throw new Error("Invalid preview cart scope");
      if (operation === "select" && !single) {
        if (fixture.failNextCartRead) {
          fixture.failNextCartRead = false;
          return { data: null, error: { message: "Simulated cart read failure" } };
        }
        return { data: [...fixture.cart].map(([product_id, quantity]) => ({ product_id, quantity, products: fixture.products.find(p => p.id === product_id) })), error: null };
      }
      const id = Number(filters.product_id ?? payload.product_id);
      const previous = fixture.cart.get(id);
      if (operation === "upsert" || (operation === "update" && previous !== undefined)) fixture.cart.set(id, payload.quantity);
      if (operation === "delete") fixture.cart.delete(id);
      const quantity = operation === "delete" ? previous : fixture.cart.get(id);
      return quantity === undefined
        ? { data: null, error: required ? { message: "Fixture row not found" } : null }
        : { data: { product_id: id, quantity }, error: null };
    }
    return query;
  } };
}
