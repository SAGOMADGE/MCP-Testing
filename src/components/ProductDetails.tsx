import type { ToolOutput } from "skybridge/server";
import type { AppType } from "@/server.js";
import ProductImage from "./ProductImage.js";

type Props = {
  data: ToolOutput<AppType, "get-product-details"> | undefined;
  isLoading: boolean;
  error?: string;
  retry?: () => void;
  onSelectRelated: (productId: number) => void;
  onAddToCart: (productId: number) => void;
  needsVerification: ReadonlySet<number>;
  pendingProductIds: ReadonlySet<number>;
};

export default function ProductDetails({ data, isLoading, error, retry, onSelectRelated, onAddToCart, pendingProductIds, needsVerification }: Props) {
  if (isLoading) return <p className="shop-empty" role="status">Загрузка информации о товаре...</p>;
  if (error || !data) return (
    <div className="shop-empty" role="alert">
      <p>{error ?? "Информация о товаре недоступна."}</p>
      {retry && <button className="shop-button" type="button" onClick={retry}>Повторить запрос товара</button>}
    </div>
  );
  const { product, relatedProducts } = data;
  const isAdding = pendingProductIds.has(product.id);
  return (
    <article className="shop-panel shop-detail" data-product-id={product.id}>
      <div className="shop-product-image shop-detail-image">
        <ProductImage src={product.image} alt={product.title} />
      </div>
      <div className="shop-detail-content">
        <p className="shop-product-category">{product.category}</p>
        <h2 className="shop-section-title">{product.title}</h2>
        <p className="shop-product-price">Цена: ${product.price.toFixed(2)}</p>
        <p className="shop-detail-description">{product.description}</p>
        <button className="shop-button shop-button--primary" type="button" disabled={isAdding || needsVerification.has(product.id)} aria-busy={isAdding} onClick={() => onAddToCart(product.id)}>
          {isAdding ? "Добавляем..." : needsVerification.has(product.id) ? "Требуется проверка корзины" : "Добавить в корзину"}
        </button>
      </div>
      <section className="shop-detail-related" aria-label="Похожие товары">
        <h3 className="shop-card-title">Похожие товары</h3>
        {relatedProducts.length === 0 ? <p>Похожих товаров нет.</p> : relatedProducts.map((related) => (
          <div className="shop-related-item" key={related.id}>
            <span>{related.title} — ${related.price.toFixed(2)}</span>
            <button className="shop-button" type="button" onClick={() => onSelectRelated(related.id)} aria-label={`Изучить товар: ${related.title}`}>Изучить товар</button>
          </div>
        ))}
      </section>
    </article>
  );
}
