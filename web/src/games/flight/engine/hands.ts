/**
 * The opening scene: two hands in red sleeves reach in from the lower left and let the pigeon go; it beats up off the
 * fingers, the hands fade into open sky and clouds, and it flies into a cloud that clears onto the flight. Everything is
 * a function of the scene's time, so it can be skipped to any point.
 */
import { puffSprite } from './clouds';
import { PIGEON_PUPIL, paintOpenWing, sideWingPose, type Tones } from './pigeon';
import { mix, mixHex, rng, sheet, smooth, type Pen } from './paint';

/** Where a skip jumps to, when the first word is cued, and when the scene has cleared. */
export const FILM_SKIP = 2.75;
export const FILM_CUE = 3.3;
export const FILM_END = 3.9;

type HandPartName = 'sleeveUp' | 'sleeveLo' | 'lower' | 'upper';
interface HandArt {
  base: number[][];
  shade: number[][];
  light?: number[][];
  lines?: Array<[number, number[]]>;
}

/*
 * The hands and sleeves, in a 720 by 888 frame: each part is a silhouette with one shade and one light shape laid
 * inside it, and the fine lines of the fingers and palm. The upper hand shows its back, thumb up.
 */
const HAND_ART: Record<HandPartName, HandArt> = {
  sleeveUp: {
    base: [
      [
        95, 660, 84, 660, 57, 686, 46, 694, 34, 700, 32, 703, 32, 713, 28, 717, 25, 714, 9, 728, -1, 732, -40, 732, -40, 927, 39, 927, 39, 888, 86,
        843, 125, 803, 125, 792, 127, 791, 127, 784, 131, 779, 131, 774, 129, 773, 129, 766, 122, 770, 115, 780, 110, 780, 103, 751, 101, 749, 101,
        746, 99, 745, 97, 736, 95, 735, 93, 712, 91, 711, 91, 704, 89, 701, 89, 672, 95, 664
      ],
    ],
    shade: [
      [
        129, 772, 122, 772, 115, 780, 110, 780, 106, 769, 103, 754, 99, 751, 96, 752, 87, 770, 80, 775, 75, 783, 69, 786, 65, 792, 60, 795, 49, 813,
        42, 815, 41, 824, 35, 833, 33, 842, 30, 847, 26, 849, 23, 848, 21, 845, 20, 835, 13, 834, 6, 837, 3, 836, 0, 828, -40, 827, -40, 927, 39, 927,
        39, 888, 122, 807, 125, 801, 125, 792, 127, 789, 127, 784, 130, 779
      ],
    ],
  },
  sleeveLo: {
    base: [
      [
        125, 801, 36, 888, 36, 927, 47, 927, 47, 886, 56, 877, 69, 869, 76, 861, 81, 859, 86, 853, 91, 851, 111, 831, 111, 828, 117, 823, 117, 818,
        121, 815, 121, 810, 123, 809, 123, 804, 125, 803
      ],
      [
        281, 730, 272, 732, 261, 740, 244, 748, 242, 750, 242, 753, 240, 754, 240, 757, 238, 758, 238, 761, 235, 764, 230, 766, 225, 772, 212, 780,
        195, 798, 190, 800, 181, 810, 176, 812, 161, 826, 158, 826, 151, 834, 144, 838, 143, 841, 132, 848, 123, 858, 118, 860, 113, 866, 108, 868,
        101, 876, 96, 878, 88, 886, 88, 927, 291, 927, 291, 886, 299, 879, 299, 876, 303, 873, 303, 870, 305, 869, 305, 866, 309, 861, 309, 856, 311,
        855, 313, 848, 317, 845, 317, 842, 319, 841, 319, 836, 321, 834, 318, 830, 310, 838, 310, 841, 304, 845, 299, 841, 299, 838, 297, 837, 297,
        832, 295, 831, 295, 828, 291, 823, 291, 818, 289, 817, 289, 812, 287, 811, 287, 806, 285, 805, 285, 800, 283, 799, 283, 790, 281, 789, 281,
        782, 279, 781, 279, 770, 277, 769, 277, 764, 275, 763, 275, 754, 273, 753, 273, 744, 276, 740, 279, 739, 279, 736, 283, 733
      ],
    ],
    shade: [
      [
        43, 884, 40, 885, 36, 890, 36, 927, 47, 927, 47, 887
      ],
      [
        116, 816, 110, 816, 61, 864, 61, 870, 64, 871, 69, 869, 76, 861, 81, 859, 86, 853, 91, 851, 109, 833, 111, 828, 115, 825, 117, 821
      ],
      [
        275, 736, 269, 736, 243, 750, 238, 761, 220, 775, 192, 802, 166, 824, 151, 834, 137, 846, 132, 848, 123, 858, 118, 860, 113, 866, 108, 868,
        101, 876, 96, 878, 90, 884, 88, 888, 88, 927, 291, 927, 291, 886, 297, 881, 299, 876, 301, 875, 309, 859, 313, 846, 309, 843, 305, 845, 300,
        843, 291, 823, 283, 799, 281, 784, 279, 781, 279, 774, 273, 753, 273, 744, 276, 740
      ],
    ],
  },
  lower: {
    base: [
      [
        274, 744, 274, 753, 280, 774, 280, 781, 282, 783, 284, 799, 290, 817, 294, 824, 296, 833, 303, 846, 318, 829, 321, 829, 319, 827, 319, 824,
        341, 802, 341, 800, 344, 797, 346, 797, 356, 787, 371, 787, 373, 789, 386, 789, 388, 791, 409, 791, 412, 793, 429, 793, 432, 795, 447, 795,
        450, 797, 456, 795, 461, 795, 464, 797, 473, 797, 476, 799, 487, 801, 509, 813, 513, 813, 530, 821, 535, 821, 565, 831, 572, 835, 577, 835,
        580, 837, 590, 837, 593, 834, 593, 831, 583, 819, 576, 814, 552, 806, 528, 794, 515, 785, 498, 778, 493, 773, 493, 764, 498, 761, 531, 761,
        534, 763, 557, 763, 560, 765, 589, 765, 592, 767, 627, 767, 641, 762, 645, 756, 643, 751, 633, 746, 624, 746, 621, 744, 594, 744, 591, 742,
        573, 742, 570, 740, 548, 740, 545, 738, 532, 738, 529, 736, 516, 736, 513, 734, 504, 734, 499, 731, 499, 724, 504, 719, 535, 719, 538, 717,
        557, 717, 560, 719, 621, 719, 624, 721, 630, 719, 655, 719, 663, 716, 665, 712, 665, 707, 659, 701, 645, 696, 620, 696, 617, 694, 598, 694,
        595, 692, 518, 692, 515, 690, 508, 690, 503, 687, 503, 680, 506, 678, 511, 681, 516, 679, 523, 679, 532, 675, 537, 675, 548, 671, 557, 671,
        560, 669, 567, 669, 570, 667, 589, 665, 610, 657, 615, 657, 624, 653, 628, 653, 633, 648, 633, 645, 628, 638, 623, 636, 590, 636, 587, 638,
        580, 638, 577, 640, 570, 640, 567, 642, 558, 642, 555, 644, 546, 644, 543, 646, 522, 646, 519, 648, 482, 648, 475, 644, 430, 644, 427, 642,
        412, 642, 410, 640, 408, 641, 405, 639, 406, 633, 380, 645, 323, 667, 304, 677, 307, 678, 309, 682, 308, 687, 304, 693, 304, 697, 302, 699,
        302, 707, 300, 709, 300, 712, 294, 719, 290, 727, 283, 732, 281, 737
      ],
    ],
    shade: [
      [
        635, 758, 630, 755, 593, 757, 588, 760, 588, 764, 593, 767, 626, 767, 632, 765, 635, 762
      ],
      [
        411, 663, 408, 664, 405, 668, 402, 682, 397, 691, 395, 709, 391, 716, 391, 721, 399, 724, 405, 722, 412, 714, 419, 690, 418, 671, 416, 666
      ],
      [
        274, 744, 274, 753, 280, 774, 280, 781, 282, 783, 284, 799, 290, 817, 294, 824, 296, 833, 299, 839, 304, 842, 307, 841, 319, 828, 319, 824,
        341, 802, 341, 800, 344, 797, 346, 797, 356, 787, 371, 787, 375, 789, 409, 791, 413, 793, 429, 793, 433, 795, 447, 795, 451, 797, 456, 795,
        467, 797, 471, 795, 485, 801, 491, 798, 492, 787, 487, 784, 475, 791, 465, 786, 448, 786, 410, 775, 403, 769, 398, 752, 392, 745, 390, 740,
        384, 734, 383, 726, 356, 720, 345, 727, 335, 722, 329, 716, 329, 706, 324, 700, 325, 683, 341, 669, 341, 665, 336, 662, 323, 667, 309, 675,
        308, 687, 302, 699, 302, 707, 300, 709, 300, 712, 294, 719, 290, 727, 283, 732, 281, 737
      ],
      [
        631, 641, 628, 638, 622, 636, 612, 637, 599, 650, 585, 656, 583, 658, 583, 662, 588, 665, 629, 652, 632, 649
      ],
    ],
    lines: [
      [2.7, [414, 642, 417, 644, 428, 644]],
      [2.1, [627, 653, 619, 653, 619, 654, 611, 655, 611, 656, 605, 656, 603, 658, 591, 659, 588, 662, 579, 662, 577, 664, 567, 665]],
      [3.2, [499, 667, 500, 673, 501, 673, 500, 696]],
      [1.4, [633, 719, 621, 719, 620, 718, 598, 719]],
      [3.2, [642, 761, 632, 761, 622, 763, 606, 763, 605, 762, 583, 763, 581, 761, 571, 760, 569, 762, 558, 762, 536, 758, 515, 758]],
      [3.2, [484, 796, 483, 795, 488, 789, 492, 781]],
      [3.2, [476, 797, 482, 796]],
      [2.4, [433, 790, 436, 792, 442, 792]],
      [2.1, [468, 793, 451, 792]],
      [2.4, [537, 820, 543, 821]],
    ],
  },
  upper: {
    base: [
      [
        477, 521, 474, 518, 468, 518, 465, 520, 449, 520, 439, 524, 418, 528, 411, 532, 407, 532, 393, 538, 388, 538, 381, 542, 378, 542, 361, 550,
        343, 556, 338, 556, 335, 558, 326, 558, 321, 561, 312, 558, 312, 547, 330, 539, 334, 535, 345, 530, 345, 526, 348, 523, 371, 510, 378, 503,
        390, 495, 400, 491, 419, 476, 419, 472, 421, 470, 419, 467, 419, 463, 416, 460, 404, 460, 393, 464, 381, 472, 370, 477, 365, 482, 351, 488,
        347, 492, 325, 506, 304, 515, 293, 524, 285, 526, 257, 540, 246, 542, 239, 546, 234, 546, 223, 550, 208, 550, 205, 548, 196, 548, 189, 543,
        189, 533, 187, 531, 187, 514, 193, 508, 197, 500, 197, 492, 199, 490, 199, 465, 195, 457, 190, 452, 187, 454, 183, 454, 178, 461, 176, 473,
        170, 485, 164, 493, 164, 497, 160, 503, 160, 509, 156, 515, 156, 519, 152, 527, 152, 533, 144, 547, 144, 551, 140, 559, 140, 571, 136, 579,
        136, 589, 134, 591, 134, 607, 132, 609, 132, 621, 128, 627, 128, 631, 122, 639, 122, 641, 103, 660, 100, 661, 95, 658, 91, 659, 95, 663, 95,
        665, 90, 671, 90, 702, 94, 714, 96, 735, 98, 737, 98, 740, 104, 753, 111, 781, 113, 782, 129, 764, 131, 756, 137, 752, 142, 745, 146, 743,
        162, 727, 172, 721, 202, 709, 207, 709, 210, 707, 219, 707, 228, 703, 243, 701, 250, 697, 255, 697, 267, 693, 288, 683, 292, 683, 294, 680,
        302, 677, 309, 678, 323, 670, 405, 637, 405, 634, 412, 629, 436, 619, 441, 614, 441, 609, 437, 606, 430, 606, 427, 604, 427, 602, 432, 597,
        444, 591, 458, 587, 463, 582, 463, 575, 458, 570, 449, 570, 446, 572, 437, 573, 434, 572, 431, 569, 429, 557, 447, 551, 460, 541, 471, 536,
        477, 528
      ],
    ],
    shade: [
      [
        95, 679, 90, 682, 90, 702, 94, 714, 96, 735, 98, 737, 98, 740, 104, 753, 108, 773, 114, 777, 117, 776, 129, 764, 131, 756, 137, 752, 142, 745,
        146, 743, 167, 723, 179, 719, 181, 717, 181, 713, 176, 710, 162, 718, 144, 725, 136, 731, 128, 731, 122, 725, 110, 705, 100, 682
      ],
      [
        462, 574, 456, 570, 448, 571, 438, 580, 418, 588, 406, 597, 399, 600, 394, 605, 387, 605, 339, 621, 326, 633, 326, 639, 330, 643, 330, 647,
        327, 650, 315, 653, 310, 656, 300, 670, 300, 674, 303, 677, 307, 678, 323, 670, 370, 652, 372, 650, 372, 646, 370, 644, 366, 643, 361, 645,
        354, 645, 348, 641, 348, 637, 351, 634, 360, 630, 377, 627, 392, 621, 394, 619, 394, 612, 397, 609, 400, 608, 407, 612, 419, 615, 426, 620,
        431, 619, 438, 613, 438, 609, 436, 607, 428, 605, 427, 602, 432, 597, 444, 591, 458, 587, 463, 582
      ],
      [
        475, 527, 471, 523, 463, 522, 434, 530, 415, 540, 408, 546, 393, 552, 385, 561, 385, 566, 389, 570, 394, 571, 409, 565, 412, 567, 411, 570,
        414, 573, 421, 573, 429, 566, 430, 556, 449, 550, 460, 541, 471, 536, 475, 532
      ],
    ],
    light: [
      [
        359, 490, 354, 487, 351, 488, 346, 493, 344, 493, 340, 497, 338, 497, 325, 506, 308, 513, 298, 519, 295, 522, 295, 526, 297, 528, 304, 529,
        321, 522, 337, 511, 348, 501, 356, 497, 359, 494
      ],
      [
        321, 563, 314, 559, 301, 568, 293, 571, 277, 571, 274, 568, 274, 562, 279, 557, 288, 553, 291, 550, 291, 546, 282, 540, 282, 534, 277, 531,
        257, 540, 223, 550, 208, 550, 192, 546, 189, 543, 189, 533, 187, 531, 187, 514, 193, 508, 197, 500, 197, 492, 199, 490, 199, 476, 194, 473,
        191, 474, 179, 487, 169, 501, 162, 522, 147, 549, 143, 564, 139, 597, 131, 628, 121, 644, 102, 663, 101, 672, 105, 677, 115, 700, 120, 703,
        131, 703, 146, 700, 166, 694, 179, 686, 198, 679, 225, 678, 239, 675, 248, 671, 264, 653, 282, 641, 304, 621, 306, 613, 301, 608, 301, 602,
        314, 591, 314, 585, 309, 580, 309, 576, 313, 571, 321, 567
      ],
    ],
    lines: [
      [2.3, [572, 350, 561, 339, 556, 338, 555, 341, 548, 343, 548, 349, 552, 352]],
      [3, [176, 470, 177, 473, 182, 473, 187, 460]],
      [1.9, [402, 479, 407, 482, 415, 479, 415, 477, 419, 475]],
      [2.2, [354, 529, 360, 528, 360, 529, 364, 529, 367, 531, 371, 530, 375, 531]],
      [3.2, [466, 536, 459, 537, 457, 531]],
      [1.6, [341, 532, 328, 538, 328, 543]],
      [3.2, [284, 564, 296, 562, 304, 556, 310, 549]],
      [2.2, [426, 558, 421, 561, 411, 563]],
      [2.1, [444, 591, 443, 584]],
      [2.5, [308, 604, 322, 602, 329, 598, 331, 595, 333, 595, 333, 593, 335, 593]],
      [2.7, [406, 613, 411, 609, 417, 607, 429, 598, 433, 597]],
      [2.2, [328, 636, 400, 616]],
      [1.4, [365, 654, 368, 654, 377, 650]],
      [2.0, [330, 668, 336, 664, 359, 656]],
      [1.9, [92, 668, 95, 665, 95, 661, 92, 659, 87, 659]],
      [2.7, [309, 678, 325, 671]],
      [1.5, [19, 721, 22, 721, 22, 719, 28, 710]],
    ],
  },
};

const HAND_COL = { skin: '#e3c79f', shade: '#d3b18a', light: '#f1dfb7', line: '#9c6c48', rim: 'rgba(255, 250, 236, 0.85)', sleeve: '#d15c45', sleeveShade: '#9c341e' };
/** The perch: the pigeon stands between the hands, its toes on the upper hand's middle finger, in the frame's units. */
const PERCH = [356, 546] as const;

/** A smooth outline through a list of x, y pairs, closed unless it is one of the fine lines. */
function shapePath(pts: readonly number[], closed = true): Path2D {
  const n = pts.length / 2;
  const P = (i: number): [number, number] => [pts[(i % n) * 2]!, pts[(i % n) * 2 + 1]!];
  const path = new Path2D();
  if (!closed) {
    path.moveTo(...P(0));
    for (let i = 1; i < n - 1; i++) {
      const a = P(i);
      const b = P(i + 1);
      path.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    path.lineTo(...P(n - 1));
    return path;
  }
  const mid = (i: number): [number, number] => {
    const a = P(i);
    const b = P(i + 1);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  path.moveTo(...mid(n - 1));
  for (let i = 0; i < n; i++) {
    const a = P(i);
    const b = mid(i);
    path.quadraticCurveTo(a[0], a[1], b[0], b[1]);
  }
  path.closePath();
  return path;
}

const merge = (list: readonly number[][] | undefined): Path2D => {
  const all = new Path2D();
  for (const pts of list ?? []) all.addPath(shapePath(pts));
  return all;
};

interface HandPart {
  base: Path2D;
  shade: Path2D;
  light: Path2D | null;
  lines: Array<[number, Path2D]>;
}
let handParts: Record<HandPartName, HandPart> | null = null;
const handBufs: { k: number; back: HTMLCanvasElement | null; front: HTMLCanvasElement | null } = { k: 0, back: null, front: null };

/** One part: a pale rim where it meets the sky, the silhouette, then its shade, light and lines kept inside it. */
function paintPart(h: Pen, P: HandPart, skin: boolean): void {
  h.lineJoin = 'round';
  h.lineCap = 'round';
  h.strokeStyle = HAND_COL.rim;
  h.lineWidth = 3.2;
  h.stroke(P.base);
  h.fillStyle = skin ? HAND_COL.skin : HAND_COL.sleeve;
  h.fill(P.base);
  h.save();
  h.clip(P.base);
  h.fillStyle = skin ? HAND_COL.shade : HAND_COL.sleeveShade;
  h.fill(P.shade);
  if (P.light) {
    h.fillStyle = HAND_COL.light;
    h.fill(P.light);
  }
  h.strokeStyle = HAND_COL.line;
  h.globalAlpha = 0.8;
  for (const [w, path] of P.lines) {
    h.lineWidth = w * 0.75;
    h.stroke(path);
  }
  h.globalAlpha = 1;
  h.restore();
}

/** The hands hold still, so they are painted once into two layers at the current size, and the pigeon goes between them. */
function handLayers(k: number, dpr: number): typeof handBufs {
  if (handBufs.k === k) return handBufs;
  if (!handParts) {
    const parts = {} as Record<HandPartName, HandPart>;
    for (const name of Object.keys(HAND_ART) as HandPartName[]) {
      const part = HAND_ART[name];
      parts[name] = { base: merge(part.base), shade: merge(part.shade), light: part.light ? merge(part.light) : null, lines: (part.lines ?? []).map(([w, pts]) => [w, shapePath(pts, false)]) };
    }
    handParts = parts;
  }
  const P = handParts;
  const s = dpr * k;
  const make = (paint: (h: Pen) => void): HTMLCanvasElement | null => {
    const { canvas, pen: h } = sheet(760 * s, 520 * s);
    if (!h) return null;
    h.setTransform(s, 0, 0, s, 40 * s, -420 * s);
    paint(h);
    return canvas;
  };
  handBufs.k = k;
  handBufs.back = make((h) => {
    paintPart(h, P.lower, true);
    paintPart(h, P.sleeveLo, false);
  });
  handBufs.front = make((h) => {
    paintPart(h, P.upper, true);
    paintPart(h, P.sleeveUp, false);
  });
  return handBufs;
}

/**
 * The pigeon from the side, facing right, in its own colours. `stroke` runs from -1 (wings high) to 1 (wings low); a
 * `standing` pigeon leaves its legs to be drawn over the finger it grips; `span` lengthens the wings. The far wing leans
 * a little forward of the near one, so the two read as a V while they are raised.
 */
function sideDove(g: Pen, p: Tones, stroke: number, standing: boolean, span = 1): void {
  const under = mixHex(p.back, '#ffffff', p.white ? 0 : 0.22);
  const wing = (back: boolean): void => {
    // seen from the side a beating wing is long when high or low and short as it passes the body
    const s = -Math.sin(stroke * 1.15) * (back ? 0.9 : 1);
    g.save();
    g.translate(back ? 10 : 6, back ? -17 : -13);
    g.rotate(0.12 + stroke * 0.12 + (back ? 0.3 : 0));
    g.scale(span, span);
    g.scale(1, Math.sign(s || 1) * Math.max(0.12, Math.abs(s)));
    // the same feathered wing as in flight, its span pointing up and its trailing edge back toward the tail
    paintOpenWing(g, (x, y) => [-y, -x], sideWingPose(Math.abs(s), back ? 0.5 : 0), p, null);
    g.restore();
  };
  wing(true);
  // tail, with its dark end band
  g.fillStyle = p.tail;
  g.beginPath();
  g.moveTo(-38, -6);
  g.lineTo(-68, -9);
  g.quadraticCurveTo(-72, -1, -68, 7);
  g.lineTo(-38, 5);
  g.closePath();
  g.fill();
  if (p.band) {
    g.save();
    g.clip();
    g.fillStyle = p.band;
    g.fillRect(-72, -12, 7, 24);
    g.restore();
  }
  // in flight the feet tuck up under the belly
  if (!standing) {
    g.fillStyle = '#e3868c';
    g.beginPath();
    g.ellipse(-8, 13.5, 4.5, 2.2, -0.2, 0, Math.PI * 2);
    g.fill();
  }
  // one outline over the back, nape, crown and beak and down the breast, so the neck runs into the body without a seam
  const body = new Path2D();
  body.moveTo(-42, -4);
  body.bezierCurveTo(-26, -12, -6, -19, 10, -19);
  body.bezierCurveTo(20, -20, 24, -29, 30, -35);
  body.bezierCurveTo(34, -40, 44, -39, 47, -31);
  body.lineTo(48.5, -26);
  body.bezierCurveTo(48, -21, 44, -18, 40, -16);
  body.bezierCurveTo(37, -12, 36, -8, 34, -2);
  body.bezierCurveTo(30, 8, 12, 16, -12, 15);
  body.bezierCurveTo(-28, 13, -38, 8, -44, 3);
  body.closePath();
  g.fillStyle = p.back;
  g.fill(body);
  g.save();
  g.clip(body);
  g.fillStyle = under;
  g.beginPath();
  g.ellipse(2, 12, 34, 11, -0.12, 0, Math.PI * 2);
  g.fill();
  // the darker head colour flows down the neck to a soft curve across the breast
  g.fillStyle = p.head;
  g.beginPath();
  g.moveTo(14, -50);
  g.lineTo(70, -50);
  g.lineTo(70, 0);
  g.bezierCurveTo(44, 2, 34, -6, 28, -13);
  g.bezierCurveTo(23, -18, 19, -20, 14, -21);
  g.closePath();
  g.fill();
  g.restore();
  g.fillStyle = p.beak;
  g.beginPath();
  g.moveTo(47.5, -29);
  g.quadraticCurveTo(53, -27.5, 56.5, -24.8);
  g.quadraticCurveTo(52, -24, 47.5, -23.6);
  g.closePath();
  g.fill();
  g.fillStyle = p.cere;
  g.beginPath();
  g.ellipse(48.6, -28.4, 2.6, 1.5, 0.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = p.ring;
  g.beginPath();
  g.arc(41, -29.5, 2.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = PIGEON_PUPIL;
  g.beginPath();
  g.arc(41.4, -29.5, 1.25, 0, Math.PI * 2);
  g.fill();
  wing(false);
}

/** Short legs, mostly lost in the belly feathers, with red claws curled under: they grip the finger, and hang the same way as it lifts off. */
function sideFeet(g: Pen): void {
  g.strokeStyle = '#b83a52';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const dx of [-5, 3]) {
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(dx, 11);
    g.lineTo(dx + 0.6, 17);
    g.stroke();
    g.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const x = dx + 0.6;
      const y = 17;
      g.beginPath();
      g.moveTo(x - 0.6 + i * 1.1, y);
      g.quadraticCurveTo(x + 3.6 + i * 0.7, y - 0.6, x + 3 + i * 0.6, y + 3.4 - i * 0.3);
      g.stroke();
    }
  }
}

/** Long soft clouds: a few brushed streaks, cool underneath and white on top. */
interface Wisp {
  w: number;
  strokes: Array<[number, number, number]>;
}
function wisp(seed: number, w: number): Wisp {
  const r = rng(seed);
  const strokes: Array<[number, number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const u = i / 7;
    strokes.push([(u - 0.5) * w * 0.8 + (r() - 0.5) * w * 0.1, -Math.sin(u * Math.PI) * w * 0.06 + (r() - 0.5) * w * 0.04, w * (0.15 + 0.12 * r()) * (1 - Math.abs(u - 0.45) * 0.7)]);
  }
  return { w, strokes };
}
function paintWisp(g: Pen, c: Wisp, x: number, y: number): void {
  const under = puffSprite('#cfd3ea', true);
  const top = puffSprite('#ffffff', false);
  const a = g.globalAlpha;
  for (const [sx, sy, r] of c.strokes) {
    g.globalAlpha = a * 0.85;
    g.drawImage(under, x + sx - r * 1.5, y + sy - r * 0.32, r * 3, r * 0.95);
  }
  for (const [sx, sy, r] of c.strokes) {
    g.globalAlpha = a;
    g.drawImage(top, x + sx - r * 1.4, y + sy - r * 0.62, r * 2.8, r * 0.95);
  }
  g.globalAlpha = a;
}

/** Seed, width, across, down and depth: the deeper ones drift slower as the view rises with the pigeon. */
const FILM_CLOUDS = (
  [
    [11, 340, 0.12, 0.12, 0.3],
    [12, 300, 0.95, 0.32, 0.5],
    [13, 380, 0.2, 0.56, 0.8],
    [14, 300, 0.9, 0.8, 0.6],
    [15, 340, 0.05, 0.95, 0.9],
    [16, 260, 0.75, -0.04, 0.4],
  ] as const
).map(([seed, w, x, y, depth]) => ({ cloud: wisp(seed, w), x, y, depth }));

/** The whole scene at time t, on a pen scaled to the stage's logical W by H, with paper grain over it. */
export function drawFilm(g: Pen, t: number, p: Tones, W: number, H: number, grain: CanvasPattern | null, dpr: number): void {
  // a pale aqua sky in the upper right deepening to blue in the lower left, with light falling from the right
  const sky = g.createLinearGradient(W, 0, 0, H);
  sky.addColorStop(0, '#b8f1ee');
  sky.addColorStop(0.45, '#5ccacb');
  sky.addColorStop(1, '#4a86a9');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(W * 0.95, -60);
  g.rotate(0.42);
  for (let i = 0; i < 4; i++) {
    const x = -i * 110 - ((t * 10) % 110);
    const w = 40 + (i % 2) * 34;
    const shaft = g.createLinearGradient(x, 0, x + w, 0);
    shaft.addColorStop(0, 'rgba(255,255,255,0)');
    shaft.addColorStop(0.5, 'rgba(255,255,255,0.16)');
    shaft.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = shaft;
    g.fillRect(x, -100, w, H * 2);
  }
  g.restore();
  // the clouds come in as the hands go, drifting down and away as the view climbs after the pigeon
  const clouds = smooth((t - 1.3) / 0.9);
  const rise = Math.max(0, t - 1.2);
  const drawClouds = (front: boolean): void => {
    if (clouds <= 0) return;
    for (const c of FILM_CLOUDS) {
      if (c.depth > 0.65 !== front) continue;
      const y = c.y * H + rise * 120 * c.depth;
      const x = c.x * W - rise * 26 * c.depth;
      g.globalAlpha = clouds * (front ? 0.95 : 0.75);
      paintWisp(g, c.cloud, x, ((y + 200) % (H + 400)) - 200);
    }
    g.globalAlpha = 1;
  };
  drawClouds(false);
  // the hands: bottom-aligned at the frame's proportions, a small toss as they let go, then they sink and fade
  const k = W / 620;
  const ox = W - 10 - 665 * k;
  const toss = Math.sin(Math.PI * smooth((t - 0.4) / 0.5)) * 10;
  const sink = 70 * smooth((t - 1) / 1.6);
  const oy = H - 888 * k - toss + sink;
  const hands = 1 - smooth((t - 1.35) / 0.8);
  const L = handLayers(k, dpr);
  const hx = ox - 40 * k;
  const hy = oy + 420 * k;
  const bw = 760 * k;
  const bh = 520 * k;
  const part = smooth((t - 0.6) / 1.4);
  if (hands > 0 && L.back) {
    g.globalAlpha = hands;
    g.drawImage(L.back, hx + 8 * part, hy + 8 * part, bw, bh);
    g.globalAlpha = 1;
  }
  // the pigeon: beating on the finger, its wings high between raised and level, then up and away to the upper right,
  // sweeping right down, a little nearer as the view catches it
  const lift = smooth((t - 0.55) / 1.3);
  const legsOut = t < 1.6;
  const standing = t < 0.62;
  const wave = Math.sin(t * (t < 0.6 ? 8.5 : 15) - 1.2);
  const beat = mix(-0.4 + 0.6 * wave, wave, smooth((t - 0.5) / 0.3));
  const fx = ox + PERCH[0] * k;
  const fy = oy + PERCH[1] * k;
  const size = k * 3.4 * (1 + 0.1 * smooth((t - 2) / 1.2));
  const px = mix(fx, W * 0.6, lift) + Math.sin(t * 2) * 5 * lift;
  const py = mix(fy, H * 0.42, lift) - 26 * smooth((t - 2.2) / 0.8) + (standing ? beat * 2 : 0);
  // the pigeon goes between the hands: the upper hand's thumb and fingers pass in front of its tail, belly and legs
  g.save();
  g.translate(px, py);
  g.rotate(-0.3 - 0.12 * lift + beat * 0.03);
  g.scale(size, size);
  g.translate(0, -21);
  if (legsOut) sideFeet(g);
  sideDove(g, p, beat, legsOut, 1.5);
  g.restore();
  if (hands > 0 && L.front) {
    g.globalAlpha = hands;
    g.drawImage(L.front, hx - 22 * part, hy + 18 * part, bw, bh);
    g.globalAlpha = 1;
  }
  // a loose feather shaken off at take-off drifts away to the left
  if (t > 0.65) {
    const u = t - 0.65;
    g.save();
    g.globalAlpha = 1 - smooth((t - 2) / 0.6);
    g.translate(fx - 150 * k - u * 60 + Math.sin(u * 3) * 10, fy - 150 * k + u * 40 + sink);
    g.rotate(-0.3 + Math.sin(u * 2.4) * 0.5);
    g.fillStyle = mixHex(p.wing, '#ffffff', 0.5);
    g.beginPath();
    g.ellipse(0, 0, 22 * k, 7 * k, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  drawClouds(true);
  // the cloud it flies into fills the view, then clears onto the flight
  const white = smooth((t - FILM_SKIP) / 0.5);
  if (white > 0) {
    const wall = g.createRadialGradient(px, py, 10, px, py, Math.max(W, H) * (0.3 + white));
    wall.addColorStop(0, 'rgba(255,255,255,1)');
    wall.addColorStop(0.7, `rgba(250,252,255,${white})`);
    wall.addColorStop(1, `rgba(240,246,250,${white})`);
    g.globalAlpha = Math.min(1, white * 1.4);
    g.fillStyle = wall;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  }
  if (grain) {
    g.globalAlpha = 0.05;
    g.fillStyle = grain;
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  }
}
