// The garden's postcards bundled with the app, by name; scripts/generate-garden-cards.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
import type { GardenPostcard } from '@kurda/shared';
import oven from '../../assets/garden-cards/oven.webp';
import partridge from '../../assets/garden-cards/partridge.webp';
import narcissus from '../../assets/garden-cards/narcissus.webp';
import wool from '../../assets/garden-cards/wool.webp';
import newroz from '../../assets/garden-cards/newroz.webp';
import storks from '../../assets/garden-cards/storks.webp';
import rhubarb from '../../assets/garden-cards/rhubarb.webp';
import bridge from '../../assets/garden-cards/bridge.webp';
import swallow from '../../assets/garden-cards/swallow.webp';
import fish from '../../assets/garden-cards/fish.webp';
import tent from '../../assets/garden-cards/tent.webp';
import fireflies from '../../assets/garden-cards/fireflies.webp';
import wheat from '../../assets/garden-cards/wheat.webp';
import pastures from '../../assets/garden-cards/pastures.webp';
import melons from '../../assets/garden-cards/melons.webp';
import beeEater from '../../assets/garden-cards/beeEater.webp';
import grapes from '../../assets/garden-cards/grapes.webp';
import citadel from '../../assets/garden-cards/citadel.webp';
import pomegranates from '../../assets/garden-cards/pomegranates.webp';
import squirrel from '../../assets/garden-cards/squirrel.webp';
import cranes from '../../assets/garden-cards/cranes.webp';
import olives from '../../assets/garden-cards/olives.webp';
import village from '../../assets/garden-cards/village.webp';
import longestNight from '../../assets/garden-cards/longestNight.webp';

export const GARDEN_CARD_FILES: Record<GardenPostcard, ImageSourcePropType> = {
  oven,
  partridge,
  narcissus,
  wool,
  newroz,
  storks,
  rhubarb,
  bridge,
  swallow,
  fish,
  tent,
  fireflies,
  wheat,
  pastures,
  melons,
  beeEater,
  grapes,
  citadel,
  pomegranates,
  squirrel,
  cranes,
  olives,
  village,
  longestNight,
};
