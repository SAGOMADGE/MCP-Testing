import type { ToolOutput } from "skybridge/server";
import type { AppType } from "@/server.js";
import ProductImage from "./ProductImage.js";

type Props = {
  product: ToolOutput<AppType, "get-products">["products"][number];
  isAdding: boolean;
  needsVerification: boolean;
  onShowDetails: (productId: number) => void;
  onAddToCart: (productId: number) => void;
};

export default function ProductCard({ product, isAdding, needsVerification, onShowDetails, onAddToCart }: Props) {
  return (
    <article className="shop-product-card">
      <div className="shop-product-image"><ProductImage src={product.image} alt={product.title} /></div>
      <p className="shop-product-category">{product.category}</p>
      <h3 className="shop-card-title">{product.title}</h3>
      <p className="shop-product-price">Цена: ${product.price}</p>
      <button className="shop-button" type="button" onClick={() => onShowDetails(product.id)}>Подробнее</button>
      <button className="shop-button shop-button--primary" type="button" disabled={isAdding || needsVerification} aria-busy={isAdding} onClick={() => onAddToCart(product.id)}>
        {isAdding ? "Добавляем..." : needsVerification ? "Требуется проверка корзины" : "Добавить в корзину"}
      </button>
    </article>
  );
}
