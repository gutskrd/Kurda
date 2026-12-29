// The stickers bundled with the app, by name; scripts/generate-stickers.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
import type { StickerKind } from '@kurda/shared';
import logo from '../../assets/stickers/logo.webp';
import hamo from '../../assets/stickers/hamo.webp';
import xezo from '../../assets/stickers/xezo.webp';
import three from '../../assets/stickers/three.webp';
import threeCut from '../../assets/stickers/threeCut.webp';
import peek from '../../assets/stickers/peek.webp';
import peekHamo from '../../assets/stickers/peekHamo.webp';
import peekXezo from '../../assets/stickers/peekXezo.webp';
import logoNewroz from '../../assets/stickers/logoNewroz.webp';
import logoYelda from '../../assets/stickers/logoYelda.webp';
import logoZiman from '../../assets/stickers/logoZiman.webp';
import logoAla from '../../assets/stickers/logoAla.webp';
import logoBehar from '../../assets/stickers/logoBehar.webp';
import logoBerf from '../../assets/stickers/logoBerf.webp';
import logoXew from '../../assets/stickers/logoXew.webp';
import logoSev from '../../assets/stickers/logoSev.webp';
import board from '../../assets/stickers/board.webp';
import wordPast from '../../assets/stickers/wordPast.webp';
import wordSmile from '../../assets/stickers/wordSmile.webp';
import wordJin from '../../assets/stickers/wordJin.webp';
import wordJinSorani from '../../assets/stickers/wordJinSorani.webp';
import wordSun from '../../assets/stickers/wordSun.webp';
import wordDear from '../../assets/stickers/wordDear.webp';
import ticketMemories from '../../assets/stickers/ticketMemories.webp';
import ticketRemember from '../../assets/stickers/ticketRemember.webp';
import dictFriend from '../../assets/stickers/dictFriend.webp';
import dictLove from '../../assets/stickers/dictLove.webp';
import wordWorld from '../../assets/stickers/wordWorld.webp';
import wordStars from '../../assets/stickers/wordStars.webp';
import wordHands from '../../assets/stickers/wordHands.webp';
import wordBloom from '../../assets/stickers/wordBloom.webp';
import wordMe from '../../assets/stickers/wordMe.webp';
import wordHuman from '../../assets/stickers/wordHuman.webp';
import wordDream from '../../assets/stickers/wordDream.webp';
import wordMiss from '../../assets/stickers/wordMiss.webp';
import wordFriends from '../../assets/stickers/wordFriends.webp';
import labelLove from '../../assets/stickers/labelLove.webp';
import postcard from '../../assets/stickers/postcard.webp';
import wordFine from '../../assets/stickers/wordFine.webp';
import wordCheers from '../../assets/stickers/wordCheers.webp';
import wordThanksSorani from '../../assets/stickers/wordThanksSorani.webp';
import wordLoveSorani from '../../assets/stickers/wordLoveSorani.webp';
import wordLove from '../../assets/stickers/wordLove.webp';
import cardboard from '../../assets/stickers/cardboard.webp';
import labelMorning from '../../assets/stickers/labelMorning.webp';
import labelThanks from '../../assets/stickers/labelThanks.webp';
import wordKurdi from '../../assets/stickers/wordKurdi.webp';
import hevalo from '../../assets/stickers/hevalo.webp';
import streak from '../../assets/stickers/streak.webp';
import zer from '../../assets/stickers/zer.webp';
import gift from '../../assets/stickers/gift.webp';
import chest from '../../assets/stickers/chest.webp';
import pigeon from '../../assets/stickers/pigeon.webp';
import book from '../../assets/stickers/book.webp';
import trophy from '../../assets/stickers/trophy.webp';
import tea from '../../assets/stickers/tea.webp';
import saz from '../../assets/stickers/saz.webp';
import narcissus from '../../assets/stickers/narcissus.webp';
import pomegranate from '../../assets/stickers/pomegranate.webp';
import mountains from '../../assets/stickers/mountains.webp';
import newroz from '../../assets/stickers/newroz.webp';
import kilim from '../../assets/stickers/kilim.webp';
import rose from '../../assets/stickers/rose.webp';
import heart from '../../assets/stickers/heart.webp';
import star from '../../assets/stickers/star.webp';
import moon from '../../assets/stickers/moon.webp';
import rainbow from '../../assets/stickers/rainbow.webp';
import cloud from '../../assets/stickers/cloud.webp';
import sparkle from '../../assets/stickers/sparkle.webp';
import goose from '../../assets/stickers/goose.webp';
import friends from '../../assets/stickers/friends.webp';
import penguins from '../../assets/stickers/penguins.webp';
import fawns from '../../assets/stickers/fawns.webp';
import bee from '../../assets/stickers/bee.webp';
import birds from '../../assets/stickers/birds.webp';
import paws from '../../assets/stickers/paws.webp';
import daisyPrint from '../../assets/stickers/daisyPrint.webp';
import lily from '../../assets/stickers/lily.webp';
import tulips from '../../assets/stickers/tulips.webp';
import bouquetNews from '../../assets/stickers/bouquetNews.webp';
import bouquetPainted from '../../assets/stickers/bouquetPainted.webp';
import bouquetDaisies from '../../assets/stickers/bouquetDaisies.webp';
import breathNews from '../../assets/stickers/breathNews.webp';
import ribbon from '../../assets/stickers/ribbon.webp';
import stampFlower from '../../assets/stickers/stampFlower.webp';
import stampBlock from '../../assets/stickers/stampBlock.webp';
import stampHeart from '../../assets/stickers/stampHeart.webp';
import collage from '../../assets/stickers/collage.webp';
import fernPage from '../../assets/stickers/fernPage.webp';
import sealCard from '../../assets/stickers/sealCard.webp';
import lineFlowers from '../../assets/stickers/lineFlowers.webp';
import laceBow from '../../assets/stickers/laceBow.webp';
import laceMat from '../../assets/stickers/laceMat.webp';
import gardenBirds from '../../assets/stickers/gardenBirds.webp';
import ladybirds from '../../assets/stickers/ladybirds.webp';
import sleepingFawn from '../../assets/stickers/sleepingFawn.webp';
import blossoms from '../../assets/stickers/blossoms.webp';
import moth from '../../assets/stickers/moth.webp';
import noteLined from '../../assets/stickers/noteLined.webp';
import noteGrid from '../../assets/stickers/noteGrid.webp';
import strip from '../../assets/stickers/strip.webp';
import news from '../../assets/stickers/news.webp';
import taped from '../../assets/stickers/taped.webp';
import tape from '../../assets/stickers/tape.webp';
import kilimTape from '../../assets/stickers/kilimTape.webp';
import stamp from '../../assets/stickers/stamp.webp';
import arrowRight from '../../assets/stickers/arrowRight.webp';
import arrowDown from '../../assets/stickers/arrowDown.webp';
import arrowTurn from '../../assets/stickers/arrowTurn.webp';
import crayonHearts from '../../assets/stickers/crayonHearts.webp';
import pixelHeart from '../../assets/stickers/pixelHeart.webp';
import starScraps from '../../assets/stickers/starScraps.webp';
import paperSun from '../../assets/stickers/paperSun.webp';
import paperStar from '../../assets/stickers/paperStar.webp';
import smile from '../../assets/stickers/smile.webp';
import sky from '../../assets/stickers/sky.webp';
import daisyScrap from '../../assets/stickers/daisyScrap.webp';

export const STICKER_FILES = {
  logo,
  hamo,
  xezo,
  three,
  threeCut,
  peek,
  peekHamo,
  peekXezo,
  logoNewroz,
  logoYelda,
  logoZiman,
  logoAla,
  logoBehar,
  logoBerf,
  logoXew,
  logoSev,
  board,
  wordPast,
  wordSmile,
  wordJin,
  wordJinSorani,
  wordSun,
  wordDear,
  ticketMemories,
  ticketRemember,
  dictFriend,
  dictLove,
  wordWorld,
  wordStars,
  wordHands,
  wordBloom,
  wordMe,
  wordHuman,
  wordDream,
  wordMiss,
  wordFriends,
  labelLove,
  postcard,
  wordFine,
  wordCheers,
  wordThanksSorani,
  wordLoveSorani,
  wordLove,
  cardboard,
  labelMorning,
  labelThanks,
  wordKurdi,
  hevalo,
  streak,
  zer,
  gift,
  chest,
  pigeon,
  book,
  trophy,
  tea,
  saz,
  narcissus,
  pomegranate,
  mountains,
  newroz,
  kilim,
  rose,
  heart,
  star,
  moon,
  rainbow,
  cloud,
  sparkle,
  goose,
  friends,
  penguins,
  fawns,
  bee,
  birds,
  paws,
  daisyPrint,
  lily,
  tulips,
  bouquetNews,
  bouquetPainted,
  bouquetDaisies,
  breathNews,
  ribbon,
  stampFlower,
  stampBlock,
  stampHeart,
  collage,
  fernPage,
  sealCard,
  lineFlowers,
  laceBow,
  laceMat,
  gardenBirds,
  ladybirds,
  sleepingFawn,
  blossoms,
  moth,
  noteLined,
  noteGrid,
  strip,
  news,
  taped,
  tape,
  kilimTape,
  stamp,
  arrowRight,
  arrowDown,
  arrowTurn,
  crayonHearts,
  pixelHeart,
  starScraps,
  paperSun,
  paperStar,
  smile,
  sky,
  daisyScrap,
} satisfies Record<StickerKind, ImageSourcePropType>;
