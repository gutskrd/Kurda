/**
 * Android keeps photos in the graphics card's own memory, and drawing a view that shows one into a picture stops the app
 * there, so its pages slide, and Skia is not loaded for them.
 */
export { PAGES_TURN, TurningSheet, pictureOf } from './TurningSheet.web';
