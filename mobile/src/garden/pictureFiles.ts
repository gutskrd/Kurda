// The garden's painted pictures bundled with the app, by name; scripts/generate-garden-art.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
import type { GardenPictureName } from '@kurda/shared';
import albumButterflies from '../../assets/garden/album-butterflies.webp';
import albumCat from '../../assets/garden/album-cat.webp';
import albumDuck from '../../assets/garden/album-duck.webp';
import albumFrog from '../../assets/garden/album-frog.webp';
import albumHare from '../../assets/garden/album-hare.webp';
import albumHedgehog from '../../assets/garden/album-hedgehog.webp';
import albumHen from '../../assets/garden/album-hen.webp';
import albumHoopoe from '../../assets/garden/album-hoopoe.webp';
import albumLadybird from '../../assets/garden/album-ladybird.webp';
import albumNightingale from '../../assets/garden/album-nightingale.webp';
import albumPartridge from '../../assets/garden/album-partridge.webp';
import albumStork from '../../assets/garden/album-stork.webp';
import albumTortoise from '../../assets/garden/album-tortoise.webp';
import albumWoodpecker from '../../assets/garden/album-woodpecker.webp';
import anvil from '../../assets/garden/anvil.webp';
import anvilShadow from '../../assets/garden/anvil.shadow.webp';
import apple0 from '../../assets/garden/apple-0.webp';
import apple0Shadow from '../../assets/garden/apple-0.shadow.webp';
import apple1 from '../../assets/garden/apple-1.webp';
import apple1Shadow from '../../assets/garden/apple-1.shadow.webp';
import apple2 from '../../assets/garden/apple-2.webp';
import apple2Shadow from '../../assets/garden/apple-2.shadow.webp';
import appleFruit from '../../assets/garden/apple-fruit.webp';
import appleFruitShadow from '../../assets/garden/apple-fruit.shadow.webp';
import appleCup from '../../assets/garden/appleCup.webp';
import appleCupShadow from '../../assets/garden/appleCup.shadow.webp';
import awardCup from '../../assets/garden/awardCup.webp';
import awardCupShadow from '../../assets/garden/awardCup.shadow.webp';
import bed from '../../assets/garden/bed.webp';
import bedLook2 from '../../assets/garden/bed-look2.webp';
import bedLook3 from '../../assets/garden/bed-look3.webp';
import bedLook4 from '../../assets/garden/bed-look4.webp';
import bedLook5 from '../../assets/garden/bed-look5.webp';
import beehive from '../../assets/garden/beehive.webp';
import beehiveShadow from '../../assets/garden/beehive.shadow.webp';
import behiv0 from '../../assets/garden/behiv-0.webp';
import behiv0Shadow from '../../assets/garden/behiv-0.shadow.webp';
import behiv1 from '../../assets/garden/behiv-1.webp';
import behiv1Shadow from '../../assets/garden/behiv-1.shadow.webp';
import behiv2 from '../../assets/garden/behiv-2.webp';
import behiv2Shadow from '../../assets/garden/behiv-2.shadow.webp';
import bench from '../../assets/garden/bench.webp';
import benchShadow from '../../assets/garden/bench.shadow.webp';
import beru0 from '../../assets/garden/beru-0.webp';
import beru0Shadow from '../../assets/garden/beru-0.shadow.webp';
import beru1 from '../../assets/garden/beru-1.webp';
import beru1Shadow from '../../assets/garden/beru-1.shadow.webp';
import beru2 from '../../assets/garden/beru-2.webp';
import beru2Shadow from '../../assets/garden/beru-2.shadow.webp';
import bi0 from '../../assets/garden/bi-0.webp';
import bi0Shadow from '../../assets/garden/bi-0.shadow.webp';
import bi1 from '../../assets/garden/bi-1.webp';
import bi1Shadow from '../../assets/garden/bi-1.shadow.webp';
import bi2 from '../../assets/garden/bi-2.webp';
import bi2Shadow from '../../assets/garden/bi-2.shadow.webp';
import birdhouse from '../../assets/garden/birdhouse.webp';
import birdhouseShadow from '../../assets/garden/birdhouse.shadow.webp';
import buildBread from '../../assets/garden/build-bread.webp';
import buildDust from '../../assets/garden/build-dust.webp';
import buildFire from '../../assets/garden/build-fire.webp';
import buildFlour from '../../assets/garden/build-flour.webp';
import buildKulice from '../../assets/garden/build-kulice.webp';
import buildStone from '../../assets/garden/build-stone.webp';
import cabbage from '../../assets/garden/cabbage.webp';
import cabbageShadow from '../../assets/garden/cabbage.shadow.webp';
import cart from '../../assets/garden/cart.webp';
import cartBundle from '../../assets/garden/cart-bundle.webp';
import cartBundleCard from '../../assets/garden/cart-bundle-card.webp';
import cartCard from '../../assets/garden/cart-card.webp';
import cartFrontCard from '../../assets/garden/cart-front-card.webp';
import cartSide from '../../assets/garden/cart-side.webp';
import cartWalk1 from '../../assets/garden/cart-walk-1.webp';
import cartWalk2 from '../../assets/garden/cart-walk-2.webp';
import cartWheel from '../../assets/garden/cart-wheel.webp';
import cartShadow from '../../assets/garden/cart.shadow.webp';
import clouds from '../../assets/garden/clouds.webp';
import cloudsAutumn from '../../assets/garden/clouds-autumn.webp';
import cloudsCandy from '../../assets/garden/clouds-candy.webp';
import cloudsDiamond from '../../assets/garden/clouds-diamond.webp';
import cloudsNight from '../../assets/garden/clouds-night.webp';
import cloudsSpring from '../../assets/garden/clouds-spring.webp';
import cloudsVolcano from '../../assets/garden/clouds-volcano.webp';
import cloudsWinter from '../../assets/garden/clouds-winter.webp';
import colan from '../../assets/garden/colan.webp';
import colanShadow from '../../assets/garden/colan.shadow.webp';
import critterBee from '../../assets/garden/critter-bee.webp';
import critterPigeonDown from '../../assets/garden/critter-pigeon-down.webp';
import critterPigeonUp from '../../assets/garden/critter-pigeon-up.webp';
import critterSparrow from '../../assets/garden/critter-sparrow.webp';
import critterSparrowDown from '../../assets/garden/critter-sparrow-down.webp';
import critterSparrowUp from '../../assets/garden/critter-sparrow-up.webp';
import crownImperials from '../../assets/garden/crownImperials.webp';
import crownImperialsLook2 from '../../assets/garden/crownImperials-look2.webp';
import crownImperialsLook2Shadow from '../../assets/garden/crownImperials-look2.shadow.webp';
import crownImperialsLook3 from '../../assets/garden/crownImperials-look3.webp';
import crownImperialsLook3Shadow from '../../assets/garden/crownImperials-look3.shadow.webp';
import crownImperialsLook4 from '../../assets/garden/crownImperials-look4.webp';
import crownImperialsLook4Shadow from '../../assets/garden/crownImperials-look4.shadow.webp';
import crownImperialsLook5 from '../../assets/garden/crownImperials-look5.webp';
import crownImperialsLook5Shadow from '../../assets/garden/crownImperials-look5.shadow.webp';
import crownImperialsShadow from '../../assets/garden/crownImperials.shadow.webp';
import dahol from '../../assets/garden/dahol.webp';
import daholShadow from '../../assets/garden/dahol.shadow.webp';
import daisies from '../../assets/garden/daisies.webp';
import daisiesLook2 from '../../assets/garden/daisies-look2.webp';
import daisiesLook2Shadow from '../../assets/garden/daisies-look2.shadow.webp';
import daisiesLook3 from '../../assets/garden/daisies-look3.webp';
import daisiesLook3Shadow from '../../assets/garden/daisies-look3.shadow.webp';
import daisiesLook4 from '../../assets/garden/daisies-look4.webp';
import daisiesLook4Shadow from '../../assets/garden/daisies-look4.shadow.webp';
import daisiesLook5 from '../../assets/garden/daisies-look5.webp';
import daisiesLook5Shadow from '../../assets/garden/daisies-look5.shadow.webp';
import daisiesShadow from '../../assets/garden/daisies.shadow.webp';
import destar from '../../assets/garden/destar.webp';
import destarShadow from '../../assets/garden/destar.shadow.webp';
import fireBowl from '../../assets/garden/fireBowl.webp';
import fireBowlShadow from '../../assets/garden/fireBowl.shadow.webp';
import flag from '../../assets/garden/flag.webp';
import flagShadow from '../../assets/garden/flag.shadow.webp';
import flowerBush from '../../assets/garden/flowerBush.webp';
import flowerBushShadow from '../../assets/garden/flowerBush.shadow.webp';
import goodApple from '../../assets/garden/good-apple.webp';
import goodBeehive from '../../assets/garden/good-beehive.webp';
import goodBread from '../../assets/garden/good-bread.webp';
import goodCabbage from '../../assets/garden/good-cabbage.webp';
import goodCrownImperials from '../../assets/garden/good-crownImperials.webp';
import goodDaisies from '../../assets/garden/good-daisies.webp';
import goodFlour from '../../assets/garden/good-flour.webp';
import goodHinar from '../../assets/garden/good-hinar.webp';
import goodIrises from '../../assets/garden/good-irises.webp';
import goodKulice from '../../assets/garden/good-kulice.webp';
import goodLavender from '../../assets/garden/good-lavender.webp';
import goodNarcissus from '../../assets/garden/good-narcissus.webp';
import goodPoppies from '../../assets/garden/good-poppies.webp';
import goodPumpkin from '../../assets/garden/good-pumpkin.webp';
import goodRoses from '../../assets/garden/good-roses.webp';
import goodSunflowers from '../../assets/garden/good-sunflowers.webp';
import goodTomatoes from '../../assets/garden/good-tomatoes.webp';
import goodTu from '../../assets/garden/good-tu.webp';
import goodTulips from '../../assets/garden/good-tulips.webp';
import goodWheat from '../../assets/garden/good-wheat.webp';
import hill1 from '../../assets/garden/hill-1.webp';
import hill2 from '../../assets/garden/hill-2.webp';
import hill3 from '../../assets/garden/hill-3.webp';
import hillAutumn1 from '../../assets/garden/hill-autumn-1.webp';
import hillAutumn2 from '../../assets/garden/hill-autumn-2.webp';
import hillAutumn3 from '../../assets/garden/hill-autumn-3.webp';
import hillCandy1 from '../../assets/garden/hill-candy-1.webp';
import hillCandy2 from '../../assets/garden/hill-candy-2.webp';
import hillCandy3 from '../../assets/garden/hill-candy-3.webp';
import hillDiamond1 from '../../assets/garden/hill-diamond-1.webp';
import hillDiamond2 from '../../assets/garden/hill-diamond-2.webp';
import hillDiamond3 from '../../assets/garden/hill-diamond-3.webp';
import hillNight1 from '../../assets/garden/hill-night-1.webp';
import hillNight2 from '../../assets/garden/hill-night-2.webp';
import hillNight3 from '../../assets/garden/hill-night-3.webp';
import hillSpring1 from '../../assets/garden/hill-spring-1.webp';
import hillSpring2 from '../../assets/garden/hill-spring-2.webp';
import hillSpring3 from '../../assets/garden/hill-spring-3.webp';
import hillVolcano1 from '../../assets/garden/hill-volcano-1.webp';
import hillVolcano2 from '../../assets/garden/hill-volcano-2.webp';
import hillVolcano3 from '../../assets/garden/hill-volcano-3.webp';
import hillWinter1 from '../../assets/garden/hill-winter-1.webp';
import hillWinter2 from '../../assets/garden/hill-winter-2.webp';
import hillWinter3 from '../../assets/garden/hill-winter-3.webp';
import hinar0 from '../../assets/garden/hinar-0.webp';
import hinar0Shadow from '../../assets/garden/hinar-0.shadow.webp';
import hinar1 from '../../assets/garden/hinar-1.webp';
import hinar1Shadow from '../../assets/garden/hinar-1.shadow.webp';
import hinar2 from '../../assets/garden/hinar-2.webp';
import hinar2Shadow from '../../assets/garden/hinar-2.shadow.webp';
import hinarFruit from '../../assets/garden/hinar-fruit.webp';
import hinarFruitShadow from '../../assets/garden/hinar-fruit.shadow.webp';
import hut from '../../assets/garden/hut.webp';
import hutShadow from '../../assets/garden/hut.shadow.webp';
import irises from '../../assets/garden/irises.webp';
import irisesLook2 from '../../assets/garden/irises-look2.webp';
import irisesLook2Shadow from '../../assets/garden/irises-look2.shadow.webp';
import irisesLook3 from '../../assets/garden/irises-look3.webp';
import irisesLook3Shadow from '../../assets/garden/irises-look3.shadow.webp';
import irisesLook4 from '../../assets/garden/irises-look4.webp';
import irisesLook4Shadow from '../../assets/garden/irises-look4.shadow.webp';
import irisesLook5 from '../../assets/garden/irises-look5.webp';
import irisesLook5Shadow from '../../assets/garden/irises-look5.shadow.webp';
import irisesShadow from '../../assets/garden/irises.shadow.webp';
import kaj0 from '../../assets/garden/kaj-0.webp';
import kaj0Shadow from '../../assets/garden/kaj-0.shadow.webp';
import kaj1 from '../../assets/garden/kaj-1.webp';
import kaj1Shadow from '../../assets/garden/kaj-1.shadow.webp';
import kaj2 from '../../assets/garden/kaj-2.webp';
import kaj2Shadow from '../../assets/garden/kaj-2.shadow.webp';
import kani from '../../assets/garden/kani.webp';
import kaniShadow from '../../assets/garden/kani.shadow.webp';
import kela from '../../assets/garden/kela.webp';
import kelaShadow from '../../assets/garden/kela.shadow.webp';
import kepir from '../../assets/garden/kepir.webp';
import kepirShadow from '../../assets/garden/kepir.shadow.webp';
import kevokxane from '../../assets/garden/kevokxane.webp';
import kevokxaneShadow from '../../assets/garden/kevokxane.shadow.webp';
import kilim from '../../assets/garden/kilim.webp';
import kilimCard from '../../assets/garden/kilim-card.webp';
import koz from '../../assets/garden/koz.webp';
import kozShadow from '../../assets/garden/koz.shadow.webp';
import lavender from '../../assets/garden/lavender.webp';
import lavenderLook2 from '../../assets/garden/lavender-look2.webp';
import lavenderLook2Shadow from '../../assets/garden/lavender-look2.shadow.webp';
import lavenderLook3 from '../../assets/garden/lavender-look3.webp';
import lavenderLook3Shadow from '../../assets/garden/lavender-look3.shadow.webp';
import lavenderLook4 from '../../assets/garden/lavender-look4.webp';
import lavenderLook4Shadow from '../../assets/garden/lavender-look4.shadow.webp';
import lavenderLook5 from '../../assets/garden/lavender-look5.webp';
import lavenderLook5Shadow from '../../assets/garden/lavender-look5.shadow.webp';
import lavenderShadow from '../../assets/garden/lavender.shadow.webp';
import mailPigeon from '../../assets/garden/mail-pigeon.webp';
import mailPigeonShadow from '../../assets/garden/mail-pigeon.shadow.webp';
import market from '../../assets/garden/market.webp';
import marketShadow from '../../assets/garden/market.shadow.webp';
import meadow from '../../assets/garden/meadow.webp';
import meadowLook2 from '../../assets/garden/meadow-look2.webp';
import meadowLook3 from '../../assets/garden/meadow-look3.webp';
import meadowLook4 from '../../assets/garden/meadow-look4.webp';
import meadowLook5 from '../../assets/garden/meadow-look5.webp';
import mesk from '../../assets/garden/mesk.webp';
import meskShadow from '../../assets/garden/mesk.shadow.webp';
import mill0 from '../../assets/garden/mill-0.webp';
import mill1 from '../../assets/garden/mill-1.webp';
import mill1Shadow from '../../assets/garden/mill-1.shadow.webp';
import mill10 from '../../assets/garden/mill-10.webp';
import mill10Shadow from '../../assets/garden/mill-10.shadow.webp';
import mill11 from '../../assets/garden/mill-11.webp';
import mill11Shadow from '../../assets/garden/mill-11.shadow.webp';
import mill12 from '../../assets/garden/mill-12.webp';
import mill12Shadow from '../../assets/garden/mill-12.shadow.webp';
import mill13 from '../../assets/garden/mill-13.webp';
import mill13Shadow from '../../assets/garden/mill-13.shadow.webp';
import mill14 from '../../assets/garden/mill-14.webp';
import mill14Shadow from '../../assets/garden/mill-14.shadow.webp';
import mill15 from '../../assets/garden/mill-15.webp';
import mill15Shadow from '../../assets/garden/mill-15.shadow.webp';
import mill16 from '../../assets/garden/mill-16.webp';
import mill16Shadow from '../../assets/garden/mill-16.shadow.webp';
import mill2 from '../../assets/garden/mill-2.webp';
import mill2Shadow from '../../assets/garden/mill-2.shadow.webp';
import mill3 from '../../assets/garden/mill-3.webp';
import mill3Shadow from '../../assets/garden/mill-3.shadow.webp';
import mill4 from '../../assets/garden/mill-4.webp';
import mill4Shadow from '../../assets/garden/mill-4.shadow.webp';
import mill5 from '../../assets/garden/mill-5.webp';
import mill5Shadow from '../../assets/garden/mill-5.shadow.webp';
import mill6 from '../../assets/garden/mill-6.webp';
import mill6Shadow from '../../assets/garden/mill-6.shadow.webp';
import mill7 from '../../assets/garden/mill-7.webp';
import mill7Shadow from '../../assets/garden/mill-7.shadow.webp';
import mill8 from '../../assets/garden/mill-8.webp';
import mill8Shadow from '../../assets/garden/mill-8.shadow.webp';
import mill9 from '../../assets/garden/mill-9.webp';
import mill9Shadow from '../../assets/garden/mill-9.shadow.webp';
import miraz0 from '../../assets/garden/miraz-0.webp';
import miraz0Shadow from '../../assets/garden/miraz-0.shadow.webp';
import miraz1 from '../../assets/garden/miraz-1.webp';
import miraz1Shadow from '../../assets/garden/miraz-1.shadow.webp';
import miraz2 from '../../assets/garden/miraz-2.webp';
import miraz2Shadow from '../../assets/garden/miraz-2.shadow.webp';
import narcissus from '../../assets/garden/narcissus.webp';
import narcissusLook2 from '../../assets/garden/narcissus-look2.webp';
import narcissusLook2Shadow from '../../assets/garden/narcissus-look2.shadow.webp';
import narcissusLook3 from '../../assets/garden/narcissus-look3.webp';
import narcissusLook3Shadow from '../../assets/garden/narcissus-look3.shadow.webp';
import narcissusLook4 from '../../assets/garden/narcissus-look4.webp';
import narcissusLook4Shadow from '../../assets/garden/narcissus-look4.shadow.webp';
import narcissusLook5 from '../../assets/garden/narcissus-look5.webp';
import narcissusLook5Shadow from '../../assets/garden/narcissus-look5.shadow.webp';
import narcissusShadow from '../../assets/garden/narcissus.shadow.webp';
import newroz0 from '../../assets/garden/newroz-0.webp';
import newroz0Shadow from '../../assets/garden/newroz-0.shadow.webp';
import newroz1 from '../../assets/garden/newroz-1.webp';
import newroz2 from '../../assets/garden/newroz-2.webp';
import orchard from '../../assets/garden/orchard.webp';
import orchardShadow from '../../assets/garden/orchard.shadow.webp';
import oven0 from '../../assets/garden/oven-0.webp';
import oven1 from '../../assets/garden/oven-1.webp';
import oven1Shadow from '../../assets/garden/oven-1.shadow.webp';
import oven2 from '../../assets/garden/oven-2.webp';
import oven2Shadow from '../../assets/garden/oven-2.shadow.webp';
import oven3 from '../../assets/garden/oven-3.webp';
import oven3Shadow from '../../assets/garden/oven-3.shadow.webp';
import oven4 from '../../assets/garden/oven-4.webp';
import oven4Shadow from '../../assets/garden/oven-4.shadow.webp';
import oven5 from '../../assets/garden/oven-5.webp';
import oven5Shadow from '../../assets/garden/oven-5.shadow.webp';
import oven6 from '../../assets/garden/oven-6.webp';
import oven6Shadow from '../../assets/garden/oven-6.shadow.webp';
import oven7 from '../../assets/garden/oven-7.webp';
import oven7Shadow from '../../assets/garden/oven-7.shadow.webp';
import oven8 from '../../assets/garden/oven-8.webp';
import oven8Shadow from '../../assets/garden/oven-8.shadow.webp';
import paving from '../../assets/garden/paving.webp';
import pavingLook2 from '../../assets/garden/paving-look2.webp';
import pavingLook3 from '../../assets/garden/paving-look3.webp';
import pavingLook4 from '../../assets/garden/paving-look4.webp';
import pavingLook5 from '../../assets/garden/paving-look5.webp';
import payiz0 from '../../assets/garden/payiz-0.webp';
import payiz0Shadow from '../../assets/garden/payiz-0.shadow.webp';
import payiz1 from '../../assets/garden/payiz-1.webp';
import payiz1Shadow from '../../assets/garden/payiz-1.shadow.webp';
import payiz2 from '../../assets/garden/payiz-2.webp';
import payiz2Shadow from '../../assets/garden/payiz-2.shadow.webp';
import pir from '../../assets/garden/pir.webp';
import pirShadow from '../../assets/garden/pir.shadow.webp';
import planterCarved0 from '../../assets/garden/planter-carved-0.webp';
import planterCarved0Shadow from '../../assets/garden/planter-carved-0.shadow.webp';
import planterCarved1 from '../../assets/garden/planter-carved-1.webp';
import planterCarved1Shadow from '../../assets/garden/planter-carved-1.shadow.webp';
import planterCrate0 from '../../assets/garden/planter-crate-0.webp';
import planterCrate0Shadow from '../../assets/garden/planter-crate-0.shadow.webp';
import planterCrate1 from '../../assets/garden/planter-crate-1.webp';
import planterCrate1Shadow from '../../assets/garden/planter-crate-1.shadow.webp';
import planterPainted0 from '../../assets/garden/planter-painted-0.webp';
import planterPainted0Shadow from '../../assets/garden/planter-painted-0.shadow.webp';
import planterPainted1 from '../../assets/garden/planter-painted-1.webp';
import planterPainted1Shadow from '../../assets/garden/planter-painted-1.shadow.webp';
import plinth from '../../assets/garden/plinth.webp';
import poppies from '../../assets/garden/poppies.webp';
import poppiesLook2 from '../../assets/garden/poppies-look2.webp';
import poppiesLook2Shadow from '../../assets/garden/poppies-look2.shadow.webp';
import poppiesLook3 from '../../assets/garden/poppies-look3.webp';
import poppiesLook3Shadow from '../../assets/garden/poppies-look3.shadow.webp';
import poppiesLook4 from '../../assets/garden/poppies-look4.webp';
import poppiesLook4Shadow from '../../assets/garden/poppies-look4.shadow.webp';
import poppiesLook5 from '../../assets/garden/poppies-look5.webp';
import poppiesLook5Shadow from '../../assets/garden/poppies-look5.shadow.webp';
import poppiesShadow from '../../assets/garden/poppies.shadow.webp';
import pumpkin from '../../assets/garden/pumpkin.webp';
import pumpkinShadow from '../../assets/garden/pumpkin.shadow.webp';
import ringLook2 from '../../assets/garden/ring-look2.webp';
import ringLook3 from '../../assets/garden/ring-look3.webp';
import ringLook4 from '../../assets/garden/ring-look4.webp';
import ringLook5 from '../../assets/garden/ring-look5.webp';
import roses from '../../assets/garden/roses.webp';
import rosesLook2 from '../../assets/garden/roses-look2.webp';
import rosesLook2Shadow from '../../assets/garden/roses-look2.shadow.webp';
import rosesLook3 from '../../assets/garden/roses-look3.webp';
import rosesLook3Shadow from '../../assets/garden/roses-look3.shadow.webp';
import rosesLook4 from '../../assets/garden/roses-look4.webp';
import rosesLook4Shadow from '../../assets/garden/roses-look4.shadow.webp';
import rosesLook5 from '../../assets/garden/roses-look5.webp';
import rosesLook5Shadow from '../../assets/garden/roses-look5.shadow.webp';
import rosesShadow from '../../assets/garden/roses.shadow.webp';
import rug from '../../assets/garden/rug.webp';
import seedlings from '../../assets/garden/seedlings.webp';
import seedlingsShadow from '../../assets/garden/seedlings.shadow.webp';
import seeds from '../../assets/garden/seeds.webp';
import sev0 from '../../assets/garden/sev-0.webp';
import sev0Shadow from '../../assets/garden/sev-0.shadow.webp';
import sev1 from '../../assets/garden/sev-1.webp';
import sev1Shadow from '../../assets/garden/sev-1.shadow.webp';
import sev2 from '../../assets/garden/sev-2.webp';
import sev2Shadow from '../../assets/garden/sev-2.shadow.webp';
import sindoq from '../../assets/garden/sindoq.webp';
import sindoqShadow from '../../assets/garden/sindoq.shadow.webp';
import spindar0 from '../../assets/garden/spindar-0.webp';
import spindar0Shadow from '../../assets/garden/spindar-0.shadow.webp';
import spindar1 from '../../assets/garden/spindar-1.webp';
import spindar1Shadow from '../../assets/garden/spindar-1.shadow.webp';
import spindar2 from '../../assets/garden/spindar-2.webp';
import spindar2Shadow from '../../assets/garden/spindar-2.shadow.webp';
import sunStone from '../../assets/garden/sunStone.webp';
import sunStoneShadow from '../../assets/garden/sunStone.shadow.webp';
import sunflowers from '../../assets/garden/sunflowers.webp';
import sunflowersLook2 from '../../assets/garden/sunflowers-look2.webp';
import sunflowersLook2Shadow from '../../assets/garden/sunflowers-look2.shadow.webp';
import sunflowersLook3 from '../../assets/garden/sunflowers-look3.webp';
import sunflowersLook3Shadow from '../../assets/garden/sunflowers-look3.shadow.webp';
import sunflowersLook4 from '../../assets/garden/sunflowers-look4.webp';
import sunflowersLook4Shadow from '../../assets/garden/sunflowers-look4.shadow.webp';
import sunflowersLook5 from '../../assets/garden/sunflowers-look5.webp';
import sunflowersLook5Shadow from '../../assets/garden/sunflowers-look5.shadow.webp';
import sunflowersShadow from '../../assets/garden/sunflowers.shadow.webp';
import tevn from '../../assets/garden/tevn.webp';
import tevnShadow from '../../assets/garden/tevn.shadow.webp';
import tileBlueTiles from '../../assets/garden/tile-blueTiles.webp';
import tileBricks from '../../assets/garden/tile-bricks.webp';
import tileCobbles from '../../assets/garden/tile-cobbles.webp';
import tileDeck from '../../assets/garden/tile-deck.webp';
import tileFlagstones from '../../assets/garden/tile-flagstones.webp';
import tileGravel from '../../assets/garden/tile-gravel.webp';
import tileMosaic from '../../assets/garden/tile-mosaic.webp';
import tileSteppingStones from '../../assets/garden/tile-steppingStones.webp';
import tomatoes from '../../assets/garden/tomatoes.webp';
import tomatoesShadow from '../../assets/garden/tomatoes.shadow.webp';
import tu0 from '../../assets/garden/tu-0.webp';
import tu0Shadow from '../../assets/garden/tu-0.shadow.webp';
import tu1 from '../../assets/garden/tu-1.webp';
import tu1Shadow from '../../assets/garden/tu-1.shadow.webp';
import tu2 from '../../assets/garden/tu-2.webp';
import tu2Shadow from '../../assets/garden/tu-2.shadow.webp';
import tuFruit from '../../assets/garden/tu-fruit.webp';
import tuFruitShadow from '../../assets/garden/tu-fruit.shadow.webp';
import tulips from '../../assets/garden/tulips.webp';
import tulipsLook2 from '../../assets/garden/tulips-look2.webp';
import tulipsLook2Shadow from '../../assets/garden/tulips-look2.shadow.webp';
import tulipsLook3 from '../../assets/garden/tulips-look3.webp';
import tulipsLook3Shadow from '../../assets/garden/tulips-look3.shadow.webp';
import tulipsLook4 from '../../assets/garden/tulips-look4.webp';
import tulipsLook4Shadow from '../../assets/garden/tulips-look4.shadow.webp';
import tulipsLook5 from '../../assets/garden/tulips-look5.webp';
import tulipsLook5Shadow from '../../assets/garden/tulips-look5.shadow.webp';
import tulipsShadow from '../../assets/garden/tulips.shadow.webp';
import visitorButterflies from '../../assets/garden/visitor-butterflies.webp';
import visitorButterfliesShadow from '../../assets/garden/visitor-butterflies.shadow.webp';
import visitorCat from '../../assets/garden/visitor-cat.webp';
import visitorCatShadow from '../../assets/garden/visitor-cat.shadow.webp';
import visitorDuck from '../../assets/garden/visitor-duck.webp';
import visitorDuckShadow from '../../assets/garden/visitor-duck.shadow.webp';
import visitorFrog from '../../assets/garden/visitor-frog.webp';
import visitorFrogShadow from '../../assets/garden/visitor-frog.shadow.webp';
import visitorHare from '../../assets/garden/visitor-hare.webp';
import visitorHareShadow from '../../assets/garden/visitor-hare.shadow.webp';
import visitorHedgehog from '../../assets/garden/visitor-hedgehog.webp';
import visitorHedgehogShadow from '../../assets/garden/visitor-hedgehog.shadow.webp';
import visitorHen from '../../assets/garden/visitor-hen.webp';
import visitorHenShadow from '../../assets/garden/visitor-hen.shadow.webp';
import visitorHoopoe from '../../assets/garden/visitor-hoopoe.webp';
import visitorHoopoeShadow from '../../assets/garden/visitor-hoopoe.shadow.webp';
import visitorLadybird from '../../assets/garden/visitor-ladybird.webp';
import visitorLadybirdShadow from '../../assets/garden/visitor-ladybird.shadow.webp';
import visitorNightingale from '../../assets/garden/visitor-nightingale.webp';
import visitorNightingaleShadow from '../../assets/garden/visitor-nightingale.shadow.webp';
import visitorPartridge from '../../assets/garden/visitor-partridge.webp';
import visitorPartridgeShadow from '../../assets/garden/visitor-partridge.shadow.webp';
import visitorStork from '../../assets/garden/visitor-stork.webp';
import visitorStorkShadow from '../../assets/garden/visitor-stork.shadow.webp';
import visitorTortoise from '../../assets/garden/visitor-tortoise.webp';
import visitorTortoiseShadow from '../../assets/garden/visitor-tortoise.shadow.webp';
import visitorWoodpecker from '../../assets/garden/visitor-woodpecker.webp';
import visitorWoodpeckerShadow from '../../assets/garden/visitor-woodpecker.shadow.webp';
import wayLooks from '../../assets/garden/way-looks.webp';
import wayShare from '../../assets/garden/way-share.webp';
import well from '../../assets/garden/well.webp';
import wellLook2 from '../../assets/garden/well-look2.webp';
import wellLook2Shadow from '../../assets/garden/well-look2.shadow.webp';
import wellLook3 from '../../assets/garden/well-look3.webp';
import wellLook3Shadow from '../../assets/garden/well-look3.shadow.webp';
import wellLook4 from '../../assets/garden/well-look4.webp';
import wellLook4Shadow from '../../assets/garden/well-look4.shadow.webp';
import wellLook5 from '../../assets/garden/well-look5.webp';
import wellLook5Shadow from '../../assets/garden/well-look5.shadow.webp';
import wellLook6 from '../../assets/garden/well-look6.webp';
import wellLook6Shadow from '../../assets/garden/well-look6.shadow.webp';
import wellLook7 from '../../assets/garden/well-look7.webp';
import wellLook7Shadow from '../../assets/garden/well-look7.shadow.webp';
import wellLook8 from '../../assets/garden/well-look8.webp';
import wellLook8Shadow from '../../assets/garden/well-look8.shadow.webp';
import wellShadow from '../../assets/garden/well.shadow.webp';

export const GARDEN_PICTURE_FILES: Record<GardenPictureName, ImageSourcePropType> = {
  'album-butterflies': albumButterflies,
  'album-cat': albumCat,
  'album-duck': albumDuck,
  'album-frog': albumFrog,
  'album-hare': albumHare,
  'album-hedgehog': albumHedgehog,
  'album-hen': albumHen,
  'album-hoopoe': albumHoopoe,
  'album-ladybird': albumLadybird,
  'album-nightingale': albumNightingale,
  'album-partridge': albumPartridge,
  'album-stork': albumStork,
  'album-tortoise': albumTortoise,
  'album-woodpecker': albumWoodpecker,
  'anvil': anvil,
  'anvil.shadow': anvilShadow,
  'apple-0': apple0,
  'apple-0.shadow': apple0Shadow,
  'apple-1': apple1,
  'apple-1.shadow': apple1Shadow,
  'apple-2': apple2,
  'apple-2.shadow': apple2Shadow,
  'apple-fruit': appleFruit,
  'apple-fruit.shadow': appleFruitShadow,
  'appleCup': appleCup,
  'appleCup.shadow': appleCupShadow,
  'awardCup': awardCup,
  'awardCup.shadow': awardCupShadow,
  'bed': bed,
  'bed-look2': bedLook2,
  'bed-look3': bedLook3,
  'bed-look4': bedLook4,
  'bed-look5': bedLook5,
  'beehive': beehive,
  'beehive.shadow': beehiveShadow,
  'behiv-0': behiv0,
  'behiv-0.shadow': behiv0Shadow,
  'behiv-1': behiv1,
  'behiv-1.shadow': behiv1Shadow,
  'behiv-2': behiv2,
  'behiv-2.shadow': behiv2Shadow,
  'bench': bench,
  'bench.shadow': benchShadow,
  'beru-0': beru0,
  'beru-0.shadow': beru0Shadow,
  'beru-1': beru1,
  'beru-1.shadow': beru1Shadow,
  'beru-2': beru2,
  'beru-2.shadow': beru2Shadow,
  'bi-0': bi0,
  'bi-0.shadow': bi0Shadow,
  'bi-1': bi1,
  'bi-1.shadow': bi1Shadow,
  'bi-2': bi2,
  'bi-2.shadow': bi2Shadow,
  'birdhouse': birdhouse,
  'birdhouse.shadow': birdhouseShadow,
  'build-bread': buildBread,
  'build-dust': buildDust,
  'build-fire': buildFire,
  'build-flour': buildFlour,
  'build-kulice': buildKulice,
  'build-stone': buildStone,
  'cabbage': cabbage,
  'cabbage.shadow': cabbageShadow,
  'cart': cart,
  'cart-bundle': cartBundle,
  'cart-bundle-card': cartBundleCard,
  'cart-card': cartCard,
  'cart-front-card': cartFrontCard,
  'cart-side': cartSide,
  'cart-walk-1': cartWalk1,
  'cart-walk-2': cartWalk2,
  'cart-wheel': cartWheel,
  'cart.shadow': cartShadow,
  'clouds': clouds,
  'clouds-autumn': cloudsAutumn,
  'clouds-candy': cloudsCandy,
  'clouds-diamond': cloudsDiamond,
  'clouds-night': cloudsNight,
  'clouds-spring': cloudsSpring,
  'clouds-volcano': cloudsVolcano,
  'clouds-winter': cloudsWinter,
  'colan': colan,
  'colan.shadow': colanShadow,
  'critter-bee': critterBee,
  'critter-pigeon-down': critterPigeonDown,
  'critter-pigeon-up': critterPigeonUp,
  'critter-sparrow': critterSparrow,
  'critter-sparrow-down': critterSparrowDown,
  'critter-sparrow-up': critterSparrowUp,
  'crownImperials': crownImperials,
  'crownImperials-look2': crownImperialsLook2,
  'crownImperials-look2.shadow': crownImperialsLook2Shadow,
  'crownImperials-look3': crownImperialsLook3,
  'crownImperials-look3.shadow': crownImperialsLook3Shadow,
  'crownImperials-look4': crownImperialsLook4,
  'crownImperials-look4.shadow': crownImperialsLook4Shadow,
  'crownImperials-look5': crownImperialsLook5,
  'crownImperials-look5.shadow': crownImperialsLook5Shadow,
  'crownImperials.shadow': crownImperialsShadow,
  'dahol': dahol,
  'dahol.shadow': daholShadow,
  'daisies': daisies,
  'daisies-look2': daisiesLook2,
  'daisies-look2.shadow': daisiesLook2Shadow,
  'daisies-look3': daisiesLook3,
  'daisies-look3.shadow': daisiesLook3Shadow,
  'daisies-look4': daisiesLook4,
  'daisies-look4.shadow': daisiesLook4Shadow,
  'daisies-look5': daisiesLook5,
  'daisies-look5.shadow': daisiesLook5Shadow,
  'daisies.shadow': daisiesShadow,
  'destar': destar,
  'destar.shadow': destarShadow,
  'fireBowl': fireBowl,
  'fireBowl.shadow': fireBowlShadow,
  'flag': flag,
  'flag.shadow': flagShadow,
  'flowerBush': flowerBush,
  'flowerBush.shadow': flowerBushShadow,
  'good-apple': goodApple,
  'good-beehive': goodBeehive,
  'good-bread': goodBread,
  'good-cabbage': goodCabbage,
  'good-crownImperials': goodCrownImperials,
  'good-daisies': goodDaisies,
  'good-flour': goodFlour,
  'good-hinar': goodHinar,
  'good-irises': goodIrises,
  'good-kulice': goodKulice,
  'good-lavender': goodLavender,
  'good-narcissus': goodNarcissus,
  'good-poppies': goodPoppies,
  'good-pumpkin': goodPumpkin,
  'good-roses': goodRoses,
  'good-sunflowers': goodSunflowers,
  'good-tomatoes': goodTomatoes,
  'good-tu': goodTu,
  'good-tulips': goodTulips,
  'good-wheat': goodWheat,
  'hill-1': hill1,
  'hill-2': hill2,
  'hill-3': hill3,
  'hill-autumn-1': hillAutumn1,
  'hill-autumn-2': hillAutumn2,
  'hill-autumn-3': hillAutumn3,
  'hill-candy-1': hillCandy1,
  'hill-candy-2': hillCandy2,
  'hill-candy-3': hillCandy3,
  'hill-diamond-1': hillDiamond1,
  'hill-diamond-2': hillDiamond2,
  'hill-diamond-3': hillDiamond3,
  'hill-night-1': hillNight1,
  'hill-night-2': hillNight2,
  'hill-night-3': hillNight3,
  'hill-spring-1': hillSpring1,
  'hill-spring-2': hillSpring2,
  'hill-spring-3': hillSpring3,
  'hill-volcano-1': hillVolcano1,
  'hill-volcano-2': hillVolcano2,
  'hill-volcano-3': hillVolcano3,
  'hill-winter-1': hillWinter1,
  'hill-winter-2': hillWinter2,
  'hill-winter-3': hillWinter3,
  'hinar-0': hinar0,
  'hinar-0.shadow': hinar0Shadow,
  'hinar-1': hinar1,
  'hinar-1.shadow': hinar1Shadow,
  'hinar-2': hinar2,
  'hinar-2.shadow': hinar2Shadow,
  'hinar-fruit': hinarFruit,
  'hinar-fruit.shadow': hinarFruitShadow,
  'hut': hut,
  'hut.shadow': hutShadow,
  'irises': irises,
  'irises-look2': irisesLook2,
  'irises-look2.shadow': irisesLook2Shadow,
  'irises-look3': irisesLook3,
  'irises-look3.shadow': irisesLook3Shadow,
  'irises-look4': irisesLook4,
  'irises-look4.shadow': irisesLook4Shadow,
  'irises-look5': irisesLook5,
  'irises-look5.shadow': irisesLook5Shadow,
  'irises.shadow': irisesShadow,
  'kaj-0': kaj0,
  'kaj-0.shadow': kaj0Shadow,
  'kaj-1': kaj1,
  'kaj-1.shadow': kaj1Shadow,
  'kaj-2': kaj2,
  'kaj-2.shadow': kaj2Shadow,
  'kani': kani,
  'kani.shadow': kaniShadow,
  'kela': kela,
  'kela.shadow': kelaShadow,
  'kepir': kepir,
  'kepir.shadow': kepirShadow,
  'kevokxane': kevokxane,
  'kevokxane.shadow': kevokxaneShadow,
  'kilim': kilim,
  'kilim-card': kilimCard,
  'koz': koz,
  'koz.shadow': kozShadow,
  'lavender': lavender,
  'lavender-look2': lavenderLook2,
  'lavender-look2.shadow': lavenderLook2Shadow,
  'lavender-look3': lavenderLook3,
  'lavender-look3.shadow': lavenderLook3Shadow,
  'lavender-look4': lavenderLook4,
  'lavender-look4.shadow': lavenderLook4Shadow,
  'lavender-look5': lavenderLook5,
  'lavender-look5.shadow': lavenderLook5Shadow,
  'lavender.shadow': lavenderShadow,
  'mail-pigeon': mailPigeon,
  'mail-pigeon.shadow': mailPigeonShadow,
  'market': market,
  'market.shadow': marketShadow,
  'meadow': meadow,
  'meadow-look2': meadowLook2,
  'meadow-look3': meadowLook3,
  'meadow-look4': meadowLook4,
  'meadow-look5': meadowLook5,
  'mesk': mesk,
  'mesk.shadow': meskShadow,
  'mill-0': mill0,
  'mill-1': mill1,
  'mill-1.shadow': mill1Shadow,
  'mill-10': mill10,
  'mill-10.shadow': mill10Shadow,
  'mill-11': mill11,
  'mill-11.shadow': mill11Shadow,
  'mill-12': mill12,
  'mill-12.shadow': mill12Shadow,
  'mill-13': mill13,
  'mill-13.shadow': mill13Shadow,
  'mill-14': mill14,
  'mill-14.shadow': mill14Shadow,
  'mill-15': mill15,
  'mill-15.shadow': mill15Shadow,
  'mill-16': mill16,
  'mill-16.shadow': mill16Shadow,
  'mill-2': mill2,
  'mill-2.shadow': mill2Shadow,
  'mill-3': mill3,
  'mill-3.shadow': mill3Shadow,
  'mill-4': mill4,
  'mill-4.shadow': mill4Shadow,
  'mill-5': mill5,
  'mill-5.shadow': mill5Shadow,
  'mill-6': mill6,
  'mill-6.shadow': mill6Shadow,
  'mill-7': mill7,
  'mill-7.shadow': mill7Shadow,
  'mill-8': mill8,
  'mill-8.shadow': mill8Shadow,
  'mill-9': mill9,
  'mill-9.shadow': mill9Shadow,
  'miraz-0': miraz0,
  'miraz-0.shadow': miraz0Shadow,
  'miraz-1': miraz1,
  'miraz-1.shadow': miraz1Shadow,
  'miraz-2': miraz2,
  'miraz-2.shadow': miraz2Shadow,
  'narcissus': narcissus,
  'narcissus-look2': narcissusLook2,
  'narcissus-look2.shadow': narcissusLook2Shadow,
  'narcissus-look3': narcissusLook3,
  'narcissus-look3.shadow': narcissusLook3Shadow,
  'narcissus-look4': narcissusLook4,
  'narcissus-look4.shadow': narcissusLook4Shadow,
  'narcissus-look5': narcissusLook5,
  'narcissus-look5.shadow': narcissusLook5Shadow,
  'narcissus.shadow': narcissusShadow,
  'newroz-0': newroz0,
  'newroz-0.shadow': newroz0Shadow,
  'newroz-1': newroz1,
  'newroz-2': newroz2,
  'orchard': orchard,
  'orchard.shadow': orchardShadow,
  'oven-0': oven0,
  'oven-1': oven1,
  'oven-1.shadow': oven1Shadow,
  'oven-2': oven2,
  'oven-2.shadow': oven2Shadow,
  'oven-3': oven3,
  'oven-3.shadow': oven3Shadow,
  'oven-4': oven4,
  'oven-4.shadow': oven4Shadow,
  'oven-5': oven5,
  'oven-5.shadow': oven5Shadow,
  'oven-6': oven6,
  'oven-6.shadow': oven6Shadow,
  'oven-7': oven7,
  'oven-7.shadow': oven7Shadow,
  'oven-8': oven8,
  'oven-8.shadow': oven8Shadow,
  'paving': paving,
  'paving-look2': pavingLook2,
  'paving-look3': pavingLook3,
  'paving-look4': pavingLook4,
  'paving-look5': pavingLook5,
  'payiz-0': payiz0,
  'payiz-0.shadow': payiz0Shadow,
  'payiz-1': payiz1,
  'payiz-1.shadow': payiz1Shadow,
  'payiz-2': payiz2,
  'payiz-2.shadow': payiz2Shadow,
  'pir': pir,
  'pir.shadow': pirShadow,
  'planter-carved-0': planterCarved0,
  'planter-carved-0.shadow': planterCarved0Shadow,
  'planter-carved-1': planterCarved1,
  'planter-carved-1.shadow': planterCarved1Shadow,
  'planter-crate-0': planterCrate0,
  'planter-crate-0.shadow': planterCrate0Shadow,
  'planter-crate-1': planterCrate1,
  'planter-crate-1.shadow': planterCrate1Shadow,
  'planter-painted-0': planterPainted0,
  'planter-painted-0.shadow': planterPainted0Shadow,
  'planter-painted-1': planterPainted1,
  'planter-painted-1.shadow': planterPainted1Shadow,
  'plinth': plinth,
  'poppies': poppies,
  'poppies-look2': poppiesLook2,
  'poppies-look2.shadow': poppiesLook2Shadow,
  'poppies-look3': poppiesLook3,
  'poppies-look3.shadow': poppiesLook3Shadow,
  'poppies-look4': poppiesLook4,
  'poppies-look4.shadow': poppiesLook4Shadow,
  'poppies-look5': poppiesLook5,
  'poppies-look5.shadow': poppiesLook5Shadow,
  'poppies.shadow': poppiesShadow,
  'pumpkin': pumpkin,
  'pumpkin.shadow': pumpkinShadow,
  'ring-look2': ringLook2,
  'ring-look3': ringLook3,
  'ring-look4': ringLook4,
  'ring-look5': ringLook5,
  'roses': roses,
  'roses-look2': rosesLook2,
  'roses-look2.shadow': rosesLook2Shadow,
  'roses-look3': rosesLook3,
  'roses-look3.shadow': rosesLook3Shadow,
  'roses-look4': rosesLook4,
  'roses-look4.shadow': rosesLook4Shadow,
  'roses-look5': rosesLook5,
  'roses-look5.shadow': rosesLook5Shadow,
  'roses.shadow': rosesShadow,
  'rug': rug,
  'seedlings': seedlings,
  'seedlings.shadow': seedlingsShadow,
  'seeds': seeds,
  'sev-0': sev0,
  'sev-0.shadow': sev0Shadow,
  'sev-1': sev1,
  'sev-1.shadow': sev1Shadow,
  'sev-2': sev2,
  'sev-2.shadow': sev2Shadow,
  'sindoq': sindoq,
  'sindoq.shadow': sindoqShadow,
  'spindar-0': spindar0,
  'spindar-0.shadow': spindar0Shadow,
  'spindar-1': spindar1,
  'spindar-1.shadow': spindar1Shadow,
  'spindar-2': spindar2,
  'spindar-2.shadow': spindar2Shadow,
  'sunStone': sunStone,
  'sunStone.shadow': sunStoneShadow,
  'sunflowers': sunflowers,
  'sunflowers-look2': sunflowersLook2,
  'sunflowers-look2.shadow': sunflowersLook2Shadow,
  'sunflowers-look3': sunflowersLook3,
  'sunflowers-look3.shadow': sunflowersLook3Shadow,
  'sunflowers-look4': sunflowersLook4,
  'sunflowers-look4.shadow': sunflowersLook4Shadow,
  'sunflowers-look5': sunflowersLook5,
  'sunflowers-look5.shadow': sunflowersLook5Shadow,
  'sunflowers.shadow': sunflowersShadow,
  'tevn': tevn,
  'tevn.shadow': tevnShadow,
  'tile-blueTiles': tileBlueTiles,
  'tile-bricks': tileBricks,
  'tile-cobbles': tileCobbles,
  'tile-deck': tileDeck,
  'tile-flagstones': tileFlagstones,
  'tile-gravel': tileGravel,
  'tile-mosaic': tileMosaic,
  'tile-steppingStones': tileSteppingStones,
  'tomatoes': tomatoes,
  'tomatoes.shadow': tomatoesShadow,
  'tu-0': tu0,
  'tu-0.shadow': tu0Shadow,
  'tu-1': tu1,
  'tu-1.shadow': tu1Shadow,
  'tu-2': tu2,
  'tu-2.shadow': tu2Shadow,
  'tu-fruit': tuFruit,
  'tu-fruit.shadow': tuFruitShadow,
  'tulips': tulips,
  'tulips-look2': tulipsLook2,
  'tulips-look2.shadow': tulipsLook2Shadow,
  'tulips-look3': tulipsLook3,
  'tulips-look3.shadow': tulipsLook3Shadow,
  'tulips-look4': tulipsLook4,
  'tulips-look4.shadow': tulipsLook4Shadow,
  'tulips-look5': tulipsLook5,
  'tulips-look5.shadow': tulipsLook5Shadow,
  'tulips.shadow': tulipsShadow,
  'visitor-butterflies': visitorButterflies,
  'visitor-butterflies.shadow': visitorButterfliesShadow,
  'visitor-cat': visitorCat,
  'visitor-cat.shadow': visitorCatShadow,
  'visitor-duck': visitorDuck,
  'visitor-duck.shadow': visitorDuckShadow,
  'visitor-frog': visitorFrog,
  'visitor-frog.shadow': visitorFrogShadow,
  'visitor-hare': visitorHare,
  'visitor-hare.shadow': visitorHareShadow,
  'visitor-hedgehog': visitorHedgehog,
  'visitor-hedgehog.shadow': visitorHedgehogShadow,
  'visitor-hen': visitorHen,
  'visitor-hen.shadow': visitorHenShadow,
  'visitor-hoopoe': visitorHoopoe,
  'visitor-hoopoe.shadow': visitorHoopoeShadow,
  'visitor-ladybird': visitorLadybird,
  'visitor-ladybird.shadow': visitorLadybirdShadow,
  'visitor-nightingale': visitorNightingale,
  'visitor-nightingale.shadow': visitorNightingaleShadow,
  'visitor-partridge': visitorPartridge,
  'visitor-partridge.shadow': visitorPartridgeShadow,
  'visitor-stork': visitorStork,
  'visitor-stork.shadow': visitorStorkShadow,
  'visitor-tortoise': visitorTortoise,
  'visitor-tortoise.shadow': visitorTortoiseShadow,
  'visitor-woodpecker': visitorWoodpecker,
  'visitor-woodpecker.shadow': visitorWoodpeckerShadow,
  'way-looks': wayLooks,
  'way-share': wayShare,
  'well': well,
  'well-look2': wellLook2,
  'well-look2.shadow': wellLook2Shadow,
  'well-look3': wellLook3,
  'well-look3.shadow': wellLook3Shadow,
  'well-look4': wellLook4,
  'well-look4.shadow': wellLook4Shadow,
  'well-look5': wellLook5,
  'well-look5.shadow': wellLook5Shadow,
  'well-look6': wellLook6,
  'well-look6.shadow': wellLook6Shadow,
  'well-look7': wellLook7,
  'well-look7.shadow': wellLook7Shadow,
  'well-look8': wellLook8,
  'well-look8.shadow': wellLook8Shadow,
  'well.shadow': wellShadow,
};
