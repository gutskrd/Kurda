// The badges still to win as ready pictures; mobile/scripts/generate-locked-badges.ts writes this file.
import type { ImageSourcePropType } from 'react-native';
import ders from '../../assets/locked-badges/ders.webp';
import peyvenMin from '../../assets/locked-badges/peyven-min.webp';
import bekemasi from '../../assets/locked-badges/bekemasi.webp';
import dubare from '../../assets/locked-badges/dubare.webp';
import cirokbej from '../../assets/locked-badges/cirokbej.webp';
import rewi from '../../assets/locked-badges/rewi.webp';
import ferheng from '../../assets/locked-badges/ferheng.webp';
import zengil from '../../assets/locked-badges/zengil.webp';
import penus from '../../assets/locked-badges/penus.webp';
import belur from '../../assets/locked-badges/belur.webp';
import gencine from '../../assets/locked-badges/gencine.webp';
import agir from '../../assets/locked-badges/agir.webp';
import hefte from '../../assets/locked-badges/hefte.webp';
import roj from '../../assets/locked-badges/roj.webp';
import vegera from '../../assets/locked-badges/vegera.webp';
import pela from '../../assets/locked-badges/pela.webp';
import cay from '../../assets/locked-badges/cay.webp';
import gulaHefte from '../../assets/locked-badges/gula-hefte.webp';
import heyvaCardehe from '../../assets/locked-badges/heyva-cardehe.webp';
import peyvzan from '../../assets/locked-badges/peyvzan.webp';
import helbestvan from '../../assets/locked-badges/helbestvan.webp';
import bilez from '../../assets/locked-badges/bilez.webp';
import rastnivis from '../../assets/locked-badges/rastnivis.webp';
import guhdar from '../../assets/locked-badges/guhdar.webp';
import hemereng from '../../assets/locked-badges/hemereng.webp';
import dilpak from '../../assets/locked-badges/dilpak.webp';
import mamik from '../../assets/locked-badges/mamik.webp';
import bilbil from '../../assets/locked-badges/bilbil.webp';
import elmas from '../../assets/locked-badges/elmas.webp';
import rankDest from '../../assets/locked-badges/rank-dest.webp';
import rankGir from '../../assets/locked-badges/rank-gir.webp';
import rankZozan from '../../assets/locked-badges/rank-zozan.webp';
import rankCiya from '../../assets/locked-badges/rank-ciya.webp';
import rankLutke from '../../assets/locked-badges/rank-lutke.webp';
import rankSterk from '../../assets/locked-badges/rank-sterk.webp';
import hilkiser from '../../assets/locked-badges/hilkiser.webp';
import cihgirti from '../../assets/locked-badges/cihgirti.webp';
import heval from '../../assets/locked-badges/heval.webp';
import diyari from '../../assets/locked-badges/diyari.webp';
import mevandar from '../../assets/locked-badges/mevandar.webp';
import name from '../../assets/locked-badges/name.webp';
import dilgerm from '../../assets/locked-badges/dilgerm.webp';
import newroz from '../../assets/locked-badges/newroz.webp';
import rojaZiman from '../../assets/locked-badges/roja-ziman.webp';
import zimaneDayike from '../../assets/locked-badges/zimane-dayike.webp';
import sersal from '../../assets/locked-badges/sersal.webp';
import yelda from '../../assets/locked-badges/yelda.webp';
import zivistan from '../../assets/locked-badges/zivistan.webp';
import bihar from '../../assets/locked-badges/bihar.webp';
import havin from '../../assets/locked-badges/havin.webp';
import payiz from '../../assets/locked-badges/payiz.webp';
import mehane from '../../assets/locked-badges/mehane.webp';
import tireRast from '../../assets/locked-badges/tire-rast.webp';
import jiNuVe from '../../assets/locked-badges/ji-nu-ve.webp';
import keweCiye from '../../assets/locked-badges/kewe-ciye.webp';
import desteZerin from '../../assets/locked-badges/deste-zerin.webp';
import mevaneAgir from '../../assets/locked-badges/mevane-agir.webp';
import kaniyaZanine from '../../assets/locked-badges/kaniya-zanine.webp';
import pisikaWane from '../../assets/locked-badges/pisika-wane.webp';
import perperok from '../../assets/locked-badges/perperok.webp';
import sterkaSiqiti from '../../assets/locked-badges/sterka-siqiti.webp';
import mirari from '../../assets/locked-badges/mirari.webp';
import secret from '../../assets/locked-badges/secret.webp';

/** Each badge as it stands before it is won, by its key. */
export const LOCKED_BADGES: Readonly<Partial<Record<string, ImageSourcePropType>>> = {
  ders,
  'peyven-min': peyvenMin,
  bekemasi,
  dubare,
  cirokbej,
  rewi,
  ferheng,
  zengil,
  penus,
  belur,
  gencine,
  agir,
  hefte,
  roj,
  vegera,
  pela,
  cay,
  'gula-hefte': gulaHefte,
  'heyva-cardehe': heyvaCardehe,
  peyvzan,
  helbestvan,
  bilez,
  rastnivis,
  guhdar,
  hemereng,
  dilpak,
  mamik,
  bilbil,
  elmas,
  'rank-dest': rankDest,
  'rank-gir': rankGir,
  'rank-zozan': rankZozan,
  'rank-ciya': rankCiya,
  'rank-lutke': rankLutke,
  'rank-sterk': rankSterk,
  hilkiser,
  cihgirti,
  heval,
  diyari,
  mevandar,
  name,
  dilgerm,
  newroz,
  'roja-ziman': rojaZiman,
  'zimane-dayike': zimaneDayike,
  sersal,
  yelda,
  zivistan,
  bihar,
  havin,
  payiz,
  mehane,
  'tire-rast': tireRast,
  'ji-nu-ve': jiNuVe,
  'kewe-ciye': keweCiye,
  'deste-zerin': desteZerin,
  'mevane-agir': mevaneAgir,
  'kaniya-zanine': kaniyaZanine,
  'pisika-wane': pisikaWane,
  perperok,
  'sterka-siqiti': sterkaSiqiti,
  mirari,
};
/** A secret badge before it is found. */
export const SECRET_BADGE: ImageSourcePropType = secret;
