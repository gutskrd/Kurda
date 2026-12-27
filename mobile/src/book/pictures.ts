import { assetUrl } from '../api/env';

/** The painted postcard each chapter opens with. */
const PICTURES = [
  'pira-delal',
  'quling',
  'peze-zozanan',
  'zebesen-amede',
  'merga-nergizan',
  'keleha-hewlere',
  'newroza-akre',
  'baxe-hinaran',
  'seva-gusterkan',
  'kone-res',
  'zeytunen-efrine',
  'hewraman',
] as const;

export function chapterPicture(chapter: number): string | null {
  const name = PICTURES[chapter - 1];
  return name ? assetUrl(`/cosmetics/backgrounds/card-${name}.webp`) : null;
}
