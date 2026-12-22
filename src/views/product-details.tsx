import { useUser } from "skybridge/web";
import { useInvocation } from "@/hooks/useInvocation.js";
import { useProductDetails } from "@/hooks/useProductDetails.js";
import { useCart } from "@/hooks/useCart.js";
import ProductDetails from "@/components/ProductDetails.js";
import "../index.css";

export default function ProductDetailsView() {
  const { theme } = useUser();
  const { input, output, isPending, generation } = useInvocation<"get-product-details">();
  const details = useProductDetails(output, input?.productId, isPending, generation);
  const cart = useCart(undefined, false, generation);
  const needsCheck = details.data && cart.needsVerification.has(details.data.product.id);
  return (
    <main className="shopping-app" data-theme={theme}>
      <p className="shop-muted shop-view-note">Демо: корзина общая для всех пользователей.</p>
      {cart.notice && <p role="status">{cart.notice}</p>}
      {(cart.error || needsCheck) && <div className="shop-empty" role="alert">
        <p>{cart.error ?? "Проверьте количество товара в корзине перед повторным добавлением."}</p>
        <button className="shop-button" type="button" disabled={cart.isLoading} onClick={cart.refresh}>Проверить состояние корзины</button>
      </div>}
      <ProductDetails {...details} onSelectRelated={details.load} onAddToCart={cart.add} pendingProductIds={cart.pendingProductIds} needsVerification={cart.needsVerification} />
    </main>
  );
}
