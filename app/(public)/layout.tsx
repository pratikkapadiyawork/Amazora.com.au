import { Navbar }       from '@/components/layout/Navbar'
import { NavbarMobile } from '@/components/layout/NavbarMobile'
import { Footer }       from '@/components/layout/Footer'
import { CartDrawer }   from '@/components/layout/CartDrawer'
import { SearchModal }  from '@/components/layout/SearchModal'
import { SmoothScroll } from '@/components/motion/SmoothScroll'
import { ScrollProgress } from '@/components/motion/ScrollProgress'
import { IntroCurtain } from '@/components/motion/IntroCurtain'
import { SiteBackdrop } from '@/components/layout/SiteBackdrop'
import { Snowfall } from '@/components/xmas/Snowfall'
import { CHRISTMAS } from '@/lib/constants'
import { MotionDirector } from '@/components/motion/MotionDirector'

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex flex-col min-h-screen">
      <SiteBackdrop />
      {CHRISTMAS.enabled && <Snowfall />}
      <MotionDirector />
      <SmoothScroll />
      <ScrollProgress />
      <IntroCurtain />
      <Navbar />
      <main
        id="main-content"
        style={{ position: 'relative', zIndex: 1 }}
        className="flex-1 pt-[108px] pb-[68px] lg:pb-0"
      >
        {children}
      </main>
      <Footer />
      <NavbarMobile />
      {/* Overlays last in DOM + z-drawer so they sit above page content */}
      <CartDrawer />
      <SearchModal />
    </div>
  )
}
