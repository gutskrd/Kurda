/** Written by scripts/generate-empty-scenes.mjs: the bundled picture of every part of a scene. */
import type { ImageSourcePropType } from 'react-native';
import type { EmptySceneName } from '@kurda/shared';
import duckPond from '../../assets/empty/duck-pond.webp';
import duckTailRipple from '../../assets/empty/duck-tailRipple.webp';
import duckFarPaddle from '../../assets/empty/duck-farPaddle.webp';
import duckTail from '../../assets/empty/duck-tail.webp';
import duckPaddle from '../../assets/empty/duck-paddle.webp';
import duckTailWater from '../../assets/empty/duck-tailWater.webp';
import duckTailRing from '../../assets/empty/duck-tailRing.webp';
import duckDuckRipple from '../../assets/empty/duck-duckRipple.webp';
import duckDuck from '../../assets/empty/duck-duck.webp';
import duckDuckLid from '../../assets/empty/duck-duckLid.webp';
import duckDuckWater from '../../assets/empty/duck-duckWater.webp';
import duckDuckRing from '../../assets/empty/duck-duckRing.webp';
import duckDrop1 from '../../assets/empty/duck-drop1.webp';
import duckDrop2 from '../../assets/empty/duck-drop2.webp';
import duckDrop3 from '../../assets/empty/duck-drop3.webp';
import catGround from '../../assets/empty/cat-ground.webp';
import catBody from '../../assets/empty/cat-body.webp';
import catHead from '../../assets/empty/cat-head.webp';
import catEyes from '../../assets/empty/cat-eyes.webp';
import catCrossed from '../../assets/empty/cat-crossed.webp';
import catLids from '../../assets/empty/cat-lids.webp';
import catPuff from '../../assets/empty/cat-puff.webp';
import catWings from '../../assets/empty/cat-wings.webp';
import tortoiseGround from '../../assets/empty/tortoise-ground.webp';
import tortoiseTuft1 from '../../assets/empty/tortoise-tuft1.webp';
import tortoiseTuft2 from '../../assets/empty/tortoise-tuft2.webp';
import tortoiseFarFront from '../../assets/empty/tortoise-farFront.webp';
import tortoiseFarBack from '../../assets/empty/tortoise-farBack.webp';
import tortoiseBelly from '../../assets/empty/tortoise-belly.webp';
import tortoiseFront from '../../assets/empty/tortoise-front.webp';
import tortoiseBack from '../../assets/empty/tortoise-back.webp';
import tortoiseHead from '../../assets/empty/tortoise-head.webp';
import tortoiseLid from '../../assets/empty/tortoise-lid.webp';
import tortoiseShell from '../../assets/empty/tortoise-shell.webp';
import tortoiseSnail from '../../assets/empty/tortoise-snail.webp';
import tortoiseScarf from '../../assets/empty/tortoise-scarf.webp';
import tortoiseEyes from '../../assets/empty/tortoise-eyes.webp';
import tortoiseWind1 from '../../assets/empty/tortoise-wind1.webp';
import tortoiseWind2 from '../../assets/empty/tortoise-wind2.webp';
import tortoiseWind3 from '../../assets/empty/tortoise-wind3.webp';
import storkGround from '../../assets/empty/stork-ground.webp';
import storkFarLeg from '../../assets/empty/stork-farLeg.webp';
import storkLeg from '../../assets/empty/stork-leg.webp';
import storkHanging from '../../assets/empty/stork-hanging.webp';
import storkPlug from '../../assets/empty/stork-plug.webp';
import storkTuft from '../../assets/empty/stork-tuft.webp';
import storkBody from '../../assets/empty/stork-body.webp';
import storkHead from '../../assets/empty/stork-head.webp';
import storkBreast from '../../assets/empty/stork-breast.webp';
import storkLid from '../../assets/empty/stork-lid.webp';
import henGround from '../../assets/empty/hen-ground.webp';
import henLegs from '../../assets/empty/hen-legs.webp';
import henHen from '../../assets/empty/hen-hen.webp';
import henNest from '../../assets/empty/hen-nest.webp';
import henHollow from '../../assets/empty/hen-hollow.webp';
import henChick from '../../assets/empty/hen-chick.webp';
import henChickLid from '../../assets/empty/hen-chickLid.webp';
import henCap from '../../assets/empty/hen-cap.webp';
import henEgg from '../../assets/empty/hen-egg.webp';
import henStraw from '../../assets/empty/hen-straw.webp';
import hedgehogGround from '../../assets/empty/hedgehog-ground.webp';
import hedgehogBody from '../../assets/empty/hedgehog-body.webp';
import hedgehogEyes from '../../assets/empty/hedgehog-eyes.webp';
import hedgehogLids from '../../assets/empty/hedgehog-lids.webp';
import hedgehogLeaf from '../../assets/empty/hedgehog-leaf.webp';
import hedgehogGust from '../../assets/empty/hedgehog-gust.webp';
import frogGround from '../../assets/empty/frog-ground.webp';
import frogStone from '../../assets/empty/frog-stone.webp';
import frogBody from '../../assets/empty/frog-body.webp';
import frogFarEye from '../../assets/empty/frog-farEye.webp';
import frogFarLid from '../../assets/empty/frog-farLid.webp';
import frogEye from '../../assets/empty/frog-eye.webp';
import frogLid from '../../assets/empty/frog-lid.webp';
import frogThroat from '../../assets/empty/frog-throat.webp';
import frogBubble from '../../assets/empty/frog-bubble.webp';
import frogDot1 from '../../assets/empty/frog-dot1.webp';
import frogDot2 from '../../assets/empty/frog-dot2.webp';
import frogDot3 from '../../assets/empty/frog-dot3.webp';
import hareGround from '../../assets/empty/hare-ground.webp';
import hareBody from '../../assets/empty/hare-body.webp';
import hareFarEar from '../../assets/empty/hare-farEar.webp';
import hareEar from '../../assets/empty/hare-ear.webp';
import hareHead from '../../assets/empty/hare-head.webp';
import hareEyes from '../../assets/empty/hare-eyes.webp';
import hareLids from '../../assets/empty/hare-lids.webp';
import hareTea from '../../assets/empty/hare-tea.webp';
import hareWisp1 from '../../assets/empty/hare-wisp1.webp';
import hareWisp2 from '../../assets/empty/hare-wisp2.webp';
import hareWisp3 from '../../assets/empty/hare-wisp3.webp';
import ladybirdNail from '../../assets/empty/ladybird-nail.webp';
import ladybirdFrame from '../../assets/empty/ladybird-frame.webp';
import ladybirdLegs from '../../assets/empty/ladybird-legs.webp';
import ladybirdBody from '../../assets/empty/ladybird-body.webp';
import woodpeckerGround from '../../assets/empty/woodpecker-ground.webp';
import woodpeckerTail from '../../assets/empty/woodpecker-tail.webp';
import woodpeckerPerch from '../../assets/empty/woodpecker-perch.webp';
import woodpeckerBird from '../../assets/empty/woodpecker-bird.webp';
import woodpeckerHead from '../../assets/empty/woodpecker-head.webp';
import woodpeckerBox from '../../assets/empty/woodpecker-box.webp';
import woodpeckerFlap from '../../assets/empty/woodpecker-flap.webp';
import woodpeckerWings from '../../assets/empty/woodpecker-wings.webp';
import goneGround from '../../assets/empty/gone-ground.webp';
import goneHead from '../../assets/empty/gone-head.webp';
import goneLid from '../../assets/empty/gone-lid.webp';
import goneWrongHead from '../../assets/empty/gone-wrongHead.webp';
import goneWrongLid from '../../assets/empty/gone-wrongLid.webp';
import goneShell from '../../assets/empty/gone-shell.webp';
import hoopoeGround from '../../assets/empty/hoopoe-ground.webp';
import hoopoeFarPages from '../../assets/empty/hoopoe-farPages.webp';
import hoopoeWorm from '../../assets/empty/hoopoe-worm.webp';
import hoopoeNearPages from '../../assets/empty/hoopoe-nearPages.webp';
import hoopoeFarFoot from '../../assets/empty/hoopoe-farFoot.webp';
import hoopoeFoot from '../../assets/empty/hoopoe-foot.webp';
import hoopoeCrest3 from '../../assets/empty/hoopoe-crest3.webp';
import hoopoeCrest2 from '../../assets/empty/hoopoe-crest2.webp';
import hoopoeCrest1 from '../../assets/empty/hoopoe-crest1.webp';
import hoopoeCrest0 from '../../assets/empty/hoopoe-crest0.webp';
import hoopoeBody from '../../assets/empty/hoopoe-body.webp';
import hoopoeEyes from '../../assets/empty/hoopoe-eyes.webp';
import hoopoeLids from '../../assets/empty/hoopoe-lids.webp';
import typistGround from '../../assets/empty/typist-ground.webp';
import typistPaper from '../../assets/empty/typist-paper.webp';
import typistUpper from '../../assets/empty/typist-upper.webp';
import typistLower from '../../assets/empty/typist-lower.webp';
import typistMark1 from '../../assets/empty/typist-mark1.webp';
import typistMark2 from '../../assets/empty/typist-mark2.webp';
import typistMark3 from '../../assets/empty/typist-mark3.webp';
import typistMark4 from '../../assets/empty/typist-mark4.webp';
import typistCarriage from '../../assets/empty/typist-carriage.webp';
import typistMachine from '../../assets/empty/typist-machine.webp';
import typistChick from '../../assets/empty/typist-chick.webp';
import typistChickLid from '../../assets/empty/typist-chickLid.webp';
import snailGround from '../../assets/empty/snail-ground.webp';
import snailTuft1 from '../../assets/empty/snail-tuft1.webp';
import snailTuft2 from '../../assets/empty/snail-tuft2.webp';
import snailPicture from '../../assets/empty/snail-picture.webp';
import snailSnail from '../../assets/empty/snail-snail.webp';
import snailCord from '../../assets/empty/snail-cord.webp';
import snailEyes from '../../assets/empty/snail-eyes.webp';
import snailLids from '../../assets/empty/snail-lids.webp';

export const EMPTY_FILES: Readonly<Record<EmptySceneName, Readonly<Record<string, ImageSourcePropType>>>> = {
  duck: {
    pond: duckPond,
    tailRipple: duckTailRipple,
    farPaddle: duckFarPaddle,
    tail: duckTail,
    paddle: duckPaddle,
    tailWater: duckTailWater,
    tailRing: duckTailRing,
    duckRipple: duckDuckRipple,
    duck: duckDuck,
    duckLid: duckDuckLid,
    duckWater: duckDuckWater,
    duckRing: duckDuckRing,
    drop1: duckDrop1,
    drop2: duckDrop2,
    drop3: duckDrop3,
  },
  cat: {
    ground: catGround,
    body: catBody,
    head: catHead,
    eyes: catEyes,
    crossed: catCrossed,
    lids: catLids,
    puff: catPuff,
    wings: catWings,
  },
  tortoise: {
    ground: tortoiseGround,
    tuft1: tortoiseTuft1,
    tuft2: tortoiseTuft2,
    farFront: tortoiseFarFront,
    farBack: tortoiseFarBack,
    belly: tortoiseBelly,
    front: tortoiseFront,
    back: tortoiseBack,
    head: tortoiseHead,
    lid: tortoiseLid,
    shell: tortoiseShell,
    snail: tortoiseSnail,
    scarf: tortoiseScarf,
    eyes: tortoiseEyes,
    wind1: tortoiseWind1,
    wind2: tortoiseWind2,
    wind3: tortoiseWind3,
  },
  stork: {
    ground: storkGround,
    farLeg: storkFarLeg,
    leg: storkLeg,
    hanging: storkHanging,
    plug: storkPlug,
    tuft: storkTuft,
    body: storkBody,
    head: storkHead,
    breast: storkBreast,
    lid: storkLid,
  },
  hen: {
    ground: henGround,
    legs: henLegs,
    hen: henHen,
    nest: henNest,
    hollow: henHollow,
    chick: henChick,
    chickLid: henChickLid,
    cap: henCap,
    egg: henEgg,
    straw: henStraw,
  },
  hedgehog: {
    ground: hedgehogGround,
    body: hedgehogBody,
    eyes: hedgehogEyes,
    lids: hedgehogLids,
    leaf: hedgehogLeaf,
    gust: hedgehogGust,
  },
  frog: {
    ground: frogGround,
    stone: frogStone,
    body: frogBody,
    farEye: frogFarEye,
    farLid: frogFarLid,
    eye: frogEye,
    lid: frogLid,
    throat: frogThroat,
    bubble: frogBubble,
    dot1: frogDot1,
    dot2: frogDot2,
    dot3: frogDot3,
  },
  hare: {
    ground: hareGround,
    body: hareBody,
    farEar: hareFarEar,
    ear: hareEar,
    head: hareHead,
    eyes: hareEyes,
    lids: hareLids,
    tea: hareTea,
    wisp1: hareWisp1,
    wisp2: hareWisp2,
    wisp3: hareWisp3,
  },
  ladybird: {
    nail: ladybirdNail,
    frame: ladybirdFrame,
    legs: ladybirdLegs,
    body: ladybirdBody,
  },
  woodpecker: {
    ground: woodpeckerGround,
    tail: woodpeckerTail,
    perch: woodpeckerPerch,
    bird: woodpeckerBird,
    head: woodpeckerHead,
    box: woodpeckerBox,
    flap: woodpeckerFlap,
    wings: woodpeckerWings,
  },
  gone: {
    ground: goneGround,
    head: goneHead,
    lid: goneLid,
    wrongHead: goneWrongHead,
    wrongLid: goneWrongLid,
    shell: goneShell,
  },
  hoopoe: {
    ground: hoopoeGround,
    farPages: hoopoeFarPages,
    worm: hoopoeWorm,
    nearPages: hoopoeNearPages,
    farFoot: hoopoeFarFoot,
    foot: hoopoeFoot,
    crest3: hoopoeCrest3,
    crest2: hoopoeCrest2,
    crest1: hoopoeCrest1,
    crest0: hoopoeCrest0,
    body: hoopoeBody,
    eyes: hoopoeEyes,
    lids: hoopoeLids,
  },
  typist: {
    ground: typistGround,
    paper: typistPaper,
    upper: typistUpper,
    lower: typistLower,
    mark1: typistMark1,
    mark2: typistMark2,
    mark3: typistMark3,
    mark4: typistMark4,
    carriage: typistCarriage,
    machine: typistMachine,
    chick: typistChick,
    chickLid: typistChickLid,
  },
  snail: {
    ground: snailGround,
    tuft1: snailTuft1,
    tuft2: snailTuft2,
    picture: snailPicture,
    snail: snailSnail,
    cord: snailCord,
    eyes: snailEyes,
    lids: snailLids,
  },
};
