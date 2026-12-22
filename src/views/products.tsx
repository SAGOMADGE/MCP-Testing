import { useState } from "react";
import { useUser } from "skybridge/web";
import { useInvocation } from "@/hooks/useInvocation.js";
import { useCart } from "@/hooks/useCart.js";
import { useProductDetails } from "@/hooks/useProductDetails.js";
import CatalogFilters from "@/components/CatalogFilters.js";
import ProductCard from "@/components/ProductCard.js";
import ProductDetails from "@/components/ProductDetails.js";
import CartPanel from "@/components/CartPanel.js";
import ScenarioPlanner from "@/components/ScenarioPlanner.js";
import "../index.css";

export default function Products() {
  const { theme } = useUser();
  const { output, isPending, generation } = useInvocation<"get-products">();
  const cart = useCart(undefined, false, generation);
  return <Catalog key={generation} {...{ cart, theme, output, isPending }} />;
}

type CatalogProps = {
  cart: ReturnType<typeof useCart>;
  theme: ReturnType<typeof useUser>["theme"];
  output: ReturnType<typeof useInvocation<"get-products">>["output"];
  isPending: boolean;
};

function Catalog({ cart, theme, output, isPending }: CatalogProps) {
  const [screen, setScreen] = useState<"catalog" | "details" | "cart">("catalog");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [maxPrice, setMaxPrice] = useState("");
  const [isPlannerOpen, setIsPlannerOpen] = useState(false);
  const details = useProductDetails();
  const products = output?.products ?? [];
  const categories = [...new Set(products.map(product => product.category))].sort();
  const filteredProducts = products.filter(product =>
    product.title.toLowerCase().includes(searchQuery.trim().toLowerCase()) &&
    (selectedCategory === "all" || product.category === selectedCategory) &&
    (maxPrice === "" || product.price <= Number(maxPrice)),
  );

  function openDetails(productId: number) {
    setScreen("details");
    details.load(productId);
  }
  function openCart() {
    setScreen("cart");
    cart.refresh();
  }

  if (isPending) return <main className="shopping-app" data-theme={theme}><p className="shop-empty" role="status">Загрузка товаров...</p></main>;
  if (!output?.products) return <main className="shopping-app" data-theme={theme}><p className="shop-empty" role="alert">Не удалось загрузить каталог. Повторите запрос каталога.</p></main>;

  return (
    <main className="shopping-app" data-theme={theme}>
      {screen !== "catalog" && <button className="shop-button shop-back" type="button" onClick={() => setScreen("catalog")}>Назад к каталогу</button>}
      {cart.notice && <p role="status">{cart.notice}</p>}
      {screen !== "cart" && (cart.error || cart.needsVerification.size > 0) && (
        <div className="shop-empty" role="alert">
          <p>{cart.error ?? "Проверьте количество товара в корзине перед повторным добавлением."}</p>
          <button className="shop-button" type="button" onClick={openCart}>Проверить корзину</button>
        </div>
      )}

      {/* Keep this subtree mounted to preserve the planner and filter state. */}
      <section hidden={screen !== "catalog"} aria-label="Каталог товаров">
        <h2 className="shop-title">Каталог товаров</h2>
        <p className="shop-muted shop-view-note">Демо: корзина общая для всех пользователей.</p>
        <CatalogFilters
          searchQuery={searchQuery} selectedCategory={selectedCategory} maxPrice={maxPrice}
          categories={categories} onSearchChange={setSearchQuery}
          onCategoryChange={setSelectedCategory} onMaxPriceChange={setMaxPrice}
        />
        <p className="shop-results">Найдено товаров: {filteredProducts.length}</p>
        <button className="shop-button shop-planner-toggle" type="button" onClick={() => setIsPlannerOpen(!isPlannerOpen)} aria-expanded={isPlannerOpen}>
          {isPlannerOpen ? "Скрывать планировщик" : "Спланировать покупки"}
        </button>
        <div className="shop-planner-region" hidden={!isPlannerOpen}>
          <ScenarioPlanner products={products} />
        </div>
        <button className="shop-button shop-cart-toggle" type="button" onClick={openCart}>Посмотреть корзину</button>
        <div className="shop-product-grid">
          {filteredProducts.map(product => (
            <ProductCard key={product.id} product={product} isAdding={cart.pendingProductIds.has(product.id)} needsVerification={cart.needsVerification.has(product.id)} onShowDetails={openDetails} onAddToCart={cart.add} />
          ))}
        </div>
      </section>

      {screen === "details" && <ProductDetails {...details} onSelectRelated={details.load} onAddToCart={cart.add} pendingProductIds={cart.pendingProductIds} needsVerification={cart.needsVerification} />}
      {screen === "cart" && <CartPanel {...cart} onRefresh={cart.refresh} onQuantityChange={cart.update} onRemoveFromCart={cart.remove} />}
    </main>
  );
}
