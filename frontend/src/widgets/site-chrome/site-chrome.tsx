import type { ReactNode } from "react";
import { CartDrawer } from "@/features/cart/cart-drawer";
import { SearchDialog } from "@/features/search/search-dialog";
import { HomeScrollParallax } from "@/shared/ui/home-scroll-parallax";
import { MotionObserver } from "@/shared/ui/motion-observer";
import { ScrollProgress } from "@/shared/ui/scroll-progress";
import { SmoothScroll } from "@/shared/ui/smooth-scroll";
import { BotanicalAtmosphere } from "./botanical-atmosphere";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

export function SiteChrome({ children }: { children: ReactNode }) {
  return (
    <>
      <SmoothScroll />
      <ScrollProgress />
      <MotionObserver />
      <HomeScrollParallax />
      <BotanicalAtmosphere />
      <SiteHeader />
      {children}
      <SiteFooter />
      <SearchDialog />
      <CartDrawer />
    </>
  );
}
