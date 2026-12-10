// The garden's painted pictures bundled with the app, by name; scripts/generate-garden-art.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
import type { GardenPictureName } from '@kurda/shared';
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
import cabbage from '../../assets/garden/cabbage.webp';
import cabbageShadow from '../../assets/garden/cabbage.shadow.webp';
import clouds from '../../assets/garden/clouds.webp';
import crownImperials from '../../assets/garden/crownImperials.webp';
import crownImperialsShadow from '../../assets/garden/crownImperials.shadow.webp';
import daisies from '../../assets/garden/daisies.webp';
import daisiesShadow from '../../assets/garden/daisies.shadow.webp';
import flag from '../../assets/garden/flag.webp';
import flagShadow from '../../assets/garden/flag.shadow.webp';
import flowerBush from '../../assets/garden/flowerBush.webp';
import flowerBushShadow from '../../assets/garden/flowerBush.shadow.webp';
import hill1 from '../../assets/garden/hill-1.webp';
import hill2 from '../../assets/garden/hill-2.webp';
import hill3 from '../../assets/garden/hill-3.webp';
import hinar0 from '../../assets/garden/hinar-0.webp';
import hinar0Shadow from '../../assets/garden/hinar-0.shadow.webp';
import hinar1 from '../../assets/garden/hinar-1.webp';
import hinar1Shadow from '../../assets/garden/hinar-1.shadow.webp';
import hinar2 from '../../assets/garden/hinar-2.webp';
import hinar2Shadow from '../../assets/garden/hinar-2.shadow.webp';
import hinarFruit from '../../assets/garden/hinar-fruit.webp';
import hinarFruitShadow from '../../assets/garden/hinar-fruit.shadow.webp';
import irises from '../../assets/garden/irises.webp';
import irisesShadow from '../../assets/garden/irises.shadow.webp';
import kaj0 from '../../assets/garden/kaj-0.webp';
import kaj0Shadow from '../../assets/garden/kaj-0.shadow.webp';
import kaj1 from '../../assets/garden/kaj-1.webp';
import kaj1Shadow from '../../assets/garden/kaj-1.shadow.webp';
import kaj2 from '../../assets/garden/kaj-2.webp';
import kaj2Shadow from '../../assets/garden/kaj-2.shadow.webp';
import kilim from '../../assets/garden/kilim.webp';
import lavender from '../../assets/garden/lavender.webp';
import lavenderShadow from '../../assets/garden/lavender.shadow.webp';
import miraz0 from '../../assets/garden/miraz-0.webp';
import miraz0Shadow from '../../assets/garden/miraz-0.shadow.webp';
import miraz1 from '../../assets/garden/miraz-1.webp';
import miraz1Shadow from '../../assets/garden/miraz-1.shadow.webp';
import miraz2 from '../../assets/garden/miraz-2.webp';
import miraz2Shadow from '../../assets/garden/miraz-2.shadow.webp';
import narcissus from '../../assets/garden/narcissus.webp';
import narcissusShadow from '../../assets/garden/narcissus.shadow.webp';
import payiz0 from '../../assets/garden/payiz-0.webp';
import payiz0Shadow from '../../assets/garden/payiz-0.shadow.webp';
import payiz1 from '../../assets/garden/payiz-1.webp';
import payiz1Shadow from '../../assets/garden/payiz-1.shadow.webp';
import payiz2 from '../../assets/garden/payiz-2.webp';
import payiz2Shadow from '../../assets/garden/payiz-2.shadow.webp';
import poppies from '../../assets/garden/poppies.webp';
import poppiesShadow from '../../assets/garden/poppies.shadow.webp';
import pumpkin from '../../assets/garden/pumpkin.webp';
import pumpkinShadow from '../../assets/garden/pumpkin.shadow.webp';
import roses from '../../assets/garden/roses.webp';
import rosesShadow from '../../assets/garden/roses.shadow.webp';
import seedlings from '../../assets/garden/seedlings.webp';
import seedlingsShadow from '../../assets/garden/seedlings.shadow.webp';
import seeds from '../../assets/garden/seeds.webp';
import sev0 from '../../assets/garden/sev-0.webp';
import sev0Shadow from '../../assets/garden/sev-0.shadow.webp';
import sev1 from '../../assets/garden/sev-1.webp';
import sev1Shadow from '../../assets/garden/sev-1.shadow.webp';
import sev2 from '../../assets/garden/sev-2.webp';
import sev2Shadow from '../../assets/garden/sev-2.shadow.webp';
import spindar0 from '../../assets/garden/spindar-0.webp';
import spindar0Shadow from '../../assets/garden/spindar-0.shadow.webp';
import spindar1 from '../../assets/garden/spindar-1.webp';
import spindar1Shadow from '../../assets/garden/spindar-1.shadow.webp';
import spindar2 from '../../assets/garden/spindar-2.webp';
import spindar2Shadow from '../../assets/garden/spindar-2.shadow.webp';
import sunStone from '../../assets/garden/sunStone.webp';
import sunStoneShadow from '../../assets/garden/sunStone.shadow.webp';
import sunflowers from '../../assets/garden/sunflowers.webp';
import sunflowersShadow from '../../assets/garden/sunflowers.shadow.webp';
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
import tulipsShadow from '../../assets/garden/tulips.shadow.webp';
import well from '../../assets/garden/well.webp';
import wellShadow from '../../assets/garden/well.shadow.webp';

export const GARDEN_PICTURE_FILES: Record<GardenPictureName, ImageSourcePropType> = {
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
  'cabbage': cabbage,
  'cabbage.shadow': cabbageShadow,
  'clouds': clouds,
  'crownImperials': crownImperials,
  'crownImperials.shadow': crownImperialsShadow,
  'daisies': daisies,
  'daisies.shadow': daisiesShadow,
  'flag': flag,
  'flag.shadow': flagShadow,
  'flowerBush': flowerBush,
  'flowerBush.shadow': flowerBushShadow,
  'hill-1': hill1,
  'hill-2': hill2,
  'hill-3': hill3,
  'hinar-0': hinar0,
  'hinar-0.shadow': hinar0Shadow,
  'hinar-1': hinar1,
  'hinar-1.shadow': hinar1Shadow,
  'hinar-2': hinar2,
  'hinar-2.shadow': hinar2Shadow,
  'hinar-fruit': hinarFruit,
  'hinar-fruit.shadow': hinarFruitShadow,
  'irises': irises,
  'irises.shadow': irisesShadow,
  'kaj-0': kaj0,
  'kaj-0.shadow': kaj0Shadow,
  'kaj-1': kaj1,
  'kaj-1.shadow': kaj1Shadow,
  'kaj-2': kaj2,
  'kaj-2.shadow': kaj2Shadow,
  'kilim': kilim,
  'lavender': lavender,
  'lavender.shadow': lavenderShadow,
  'miraz-0': miraz0,
  'miraz-0.shadow': miraz0Shadow,
  'miraz-1': miraz1,
  'miraz-1.shadow': miraz1Shadow,
  'miraz-2': miraz2,
  'miraz-2.shadow': miraz2Shadow,
  'narcissus': narcissus,
  'narcissus.shadow': narcissusShadow,
  'payiz-0': payiz0,
  'payiz-0.shadow': payiz0Shadow,
  'payiz-1': payiz1,
  'payiz-1.shadow': payiz1Shadow,
  'payiz-2': payiz2,
  'payiz-2.shadow': payiz2Shadow,
  'poppies': poppies,
  'poppies.shadow': poppiesShadow,
  'pumpkin': pumpkin,
  'pumpkin.shadow': pumpkinShadow,
  'roses': roses,
  'roses.shadow': rosesShadow,
  'seedlings': seedlings,
  'seedlings.shadow': seedlingsShadow,
  'seeds': seeds,
  'sev-0': sev0,
  'sev-0.shadow': sev0Shadow,
  'sev-1': sev1,
  'sev-1.shadow': sev1Shadow,
  'sev-2': sev2,
  'sev-2.shadow': sev2Shadow,
  'spindar-0': spindar0,
  'spindar-0.shadow': spindar0Shadow,
  'spindar-1': spindar1,
  'spindar-1.shadow': spindar1Shadow,
  'spindar-2': spindar2,
  'spindar-2.shadow': spindar2Shadow,
  'sunStone': sunStone,
  'sunStone.shadow': sunStoneShadow,
  'sunflowers': sunflowers,
  'sunflowers.shadow': sunflowersShadow,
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
  'tulips.shadow': tulipsShadow,
  'well': well,
  'well.shadow': wellShadow,
};
