import { useUser } from "skybridge/web";
import { useInvocation } from "@/hooks/useInvocation.js";
import { useCart } from "@/hooks/useCart.js";
import CartPanel from "@/components/CartPanel.js";
import "../index.css";

export default function CartView() {
  const { theme } = useUser();
  const { output, isPending, generation } = useInvocation<"get-cart">();
  const cart = useCart(output, isPending, generation);
  return (
    <main className="shopping-app" data-theme={theme}>
      <CartPanel {...cart} onRefresh={cart.refresh} onQuantityChange={cart.update} onRemoveFromCart={cart.remove} />
    </main>
  );
}
